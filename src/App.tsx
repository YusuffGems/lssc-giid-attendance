import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CheckSquare,
  Cloud,
  CloudOff,
  MapPin,
  Plus,
  RefreshCw,
  Settings,
  UserCheck,
  Users
} from 'lucide-react';
import {
  AttendanceMap,
  AttendanceStatus,
  BatchId,
  BatchLockMap,
  BatchRecord,
  Candidate,
  CenterRecord,
  OrganizationSettings
} from './types/attendance';
import { DEFAULT_BATCHES, DEFAULT_SETTINGS, SEED_CANDIDATES } from './data/seedData';
import {
  DEFAULT_CENTER,
  loadCentersFromCloud,
  loadRegisterFromCloud,
  saveAttendanceEntry,
  saveBatchLockEntry,
  saveCentersToCloud,
  saveRegisterToCloud,
  subscribeToCenters,
  subscribeToRegister
} from './services/attendanceRepo';
import { makeKey } from './utils/stats';
import { getMonthWorkingDays, MONTH_NAMES, toIsoDate } from './utils/dates';
import { calculateDistanceMeters, getCurrentGpsPosition } from './utils/geo';
import { InstallAppButton } from './components/InstallAppButton';
import { AppFooter } from './components/AppFooter';
import { TodayAttendancePage } from './pages/TodayAttendancePage';
import { ReportsPage } from './pages/ReportsPage';
import { CandidatesPage } from './pages/CandidatesPage';
import { SettingsPage } from './pages/SettingsPage';

type TabId = 'today' | 'reports' | 'candidates' | 'settings';
type SyncState = 'syncing' | 'synced' | 'offline';

export type ClearAttendanceRange = { fromDate: string; toDate: string } | 'all';

interface RegisterCachePayload {
  settings: OrganizationSettings;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
  updatedAt: string;
}

function getLockStorageKey(centerId: string) {
  return `lssc_giid_locks_${centerId}_v2`;
}

function readStoredLocks(centerId: string): BatchLockMap {
  try {
    const raw = localStorage.getItem(getLockStorageKey(centerId));
    return raw ? (JSON.parse(raw) as BatchLockMap) : {};
  } catch {
    return {};
  }
}

function writeStoredLocks(centerId: string, locks: BatchLockMap): void {
  try {
    localStorage.setItem(getLockStorageKey(centerId), JSON.stringify(locks));
  } catch {
    // ignore storage quota errors
  }
}

function getRegisterCacheKey(centerId: string) {
  return `lssc_giid_register_${centerId}_v2`;
}

function readCachedRegister(centerId: string): RegisterCachePayload | null {
  try {
    const raw = localStorage.getItem(getRegisterCacheKey(centerId));
    return raw ? (JSON.parse(raw) as RegisterCachePayload) : null;
  } catch {
    return null;
  }
}

function writeCachedRegister(centerId: string, payload: RegisterCachePayload): void {
  try {
    localStorage.setItem(getRegisterCacheKey(centerId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function getInitialCenterId(): string {
  try {
    return localStorage.getItem('lssc_active_center_id') || DEFAULT_CENTER.id;
  } catch {
    return DEFAULT_CENTER.id;
  }
}

export const App: React.FC = () => {
  const now = new Date();
  const [tab, setTab] = useState<TabId>('today');

  const [centers, setCenters] = useState<CenterRecord[]>([DEFAULT_CENTER]);
  const [selectedCenterId, setSelectedCenterId] = useState<string>(getInitialCenterId);
  const activeCenter = centers.find((c) => c.id === selectedCenterId) ?? DEFAULT_CENTER;

  const initialCache = readCachedRegister(selectedCenterId);
  const [settings, setSettings] = useState<OrganizationSettings>(
    initialCache?.settings ?? DEFAULT_SETTINGS
  );
  const [batches, setBatches] = useState<BatchRecord[]>(
    initialCache?.batches && initialCache.batches.length > 0
      ? initialCache.batches
      : DEFAULT_BATCHES
  );
  const [candidates, setCandidates] = useState<Candidate[]>(
    initialCache?.candidates && initialCache.candidates.length > 0
      ? initialCache.candidates
      : SEED_CANDIDATES
  );
  const [attendance, setAttendance] = useState<AttendanceMap>(
    initialCache?.attendance ?? {}
  );
  const [batchLocks, setBatchLocks] = useState<BatchLockMap>(() => ({
    ...(initialCache?.batchLocks ?? {}),
    ...readStoredLocks(selectedCenterId)
  }));
  const [syncState, setSyncState] = useState<SyncState>('syncing');
  const [selectedBatch, setSelectedBatch] = useState<BatchId>(
    initialCache?.batches?.[0]?.id ?? 'Morning'
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [gpsError, setGpsError] = useState<string>('');

  const hasInitialLoadRef = useRef(false);
  const skipNextMetaSaveRef = useRef(false);

  const latestStateRef = useRef({
    settings,
    batches,
    candidates,
    attendance,
    batchLocks
  });
  latestStateRef.current = { settings, batches, candidates, attendance, batchLocks };

  useEffect(() => {
    try {
      localStorage.setItem('lssc_active_center_id', selectedCenterId);
    } catch {
      // ignore
    }
    setGpsError('');
  }, [selectedCenterId]);

  const syncCenterNow = useCallback(async () => {
    setSyncState('syncing');
    setGpsError('');
    const centersRes = await loadCentersFromCloud();
    setCenters(centersRes.centers);

    const resolvedCenterId = centersRes.centers.some((c) => c.id === selectedCenterId)
      ? selectedCenterId
      : centersRes.centers[0]?.id ?? DEFAULT_CENTER.id;

    if (resolvedCenterId !== selectedCenterId) {
      setSelectedCenterId(resolvedCenterId);
    }

    const currentCenter =
      centersRes.centers.find((c) => c.id === resolvedCenterId) ?? DEFAULT_CENTER;

    const cached = readCachedRegister(resolvedCenterId);
    const current = latestStateRef.current;
    const regRes = await loadRegisterFromCloud(resolvedCenterId, currentCenter.name);

    const nextSettings: OrganizationSettings = {
      ...regRes.settings,
      trainerName: currentCenter.inchargeName || regRes.settings.trainerName
    };
    const nextBatches = regRes.batches.length > 0 ? regRes.batches : current.batches;
    const nextCandidates =
      regRes.candidates.length > 0 || regRes.synced ? regRes.candidates : current.candidates;

    // Merge local offline records into cloud when manual Sync runs so Chrome pushes its earlier locks
    const nextAttendance: AttendanceMap = regRes.synced
      ? { ...(cached?.attendance ?? {}), ...current.attendance, ...regRes.attendance }
      : { ...(cached?.attendance ?? {}), ...current.attendance, ...regRes.attendance };

    const nextLocks: BatchLockMap = regRes.synced
      ? { ...(cached?.batchLocks ?? {}), ...current.batchLocks, ...regRes.batchLocks }
      : { ...(cached?.batchLocks ?? {}), ...current.batchLocks, ...regRes.batchLocks };

    skipNextMetaSaveRef.current = true;
    setSettings(nextSettings);
    setBatches(nextBatches);
    setCandidates(nextCandidates);
    setAttendance(nextAttendance);
    setBatchLocks(nextLocks);
    writeStoredLocks(resolvedCenterId, nextLocks);
    writeCachedRegister(resolvedCenterId, {
      settings: nextSettings,
      batches: nextBatches,
      candidates: nextCandidates,
      attendance: nextAttendance,
      batchLocks: nextLocks,
      updatedAt: new Date().toISOString()
    });

    if (
      regRes.synced &&
      (Object.keys(nextAttendance).length > 0 || Object.keys(nextLocks).length > 0)
    ) {
      await saveRegisterToCloud(resolvedCenterId, {
        settings: nextSettings,
        batches: nextBatches,
        candidates: nextCandidates,
        attendance: nextAttendance,
        batchLocks: nextLocks
      });
    }

    setSyncState(centersRes.synced && regRes.synced ? 'synced' : 'offline');
  }, [selectedCenterId]);

  useEffect(() => {
    let active = true;
    setSyncState('syncing');

    loadCentersFromCloud().then((res) => {
      if (!active) return;
      setCenters(res.centers);
      setSyncState(res.synced ? 'synced' : 'offline');
      setSelectedCenterId((prev) =>
        res.centers.some((c) => c.id === prev) ? prev : res.centers[0].id
      );
    });

    const unsubscribe = subscribeToCenters((list, synced) => {
      if (!active) return;
      setCenters(list);
      setSyncState(synced ? 'synced' : 'offline');
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    hasInitialLoadRef.current = false;
    skipNextMetaSaveRef.current = true;
    setSyncState('syncing');

    const cached = readCachedRegister(selectedCenterId);
    const storedLocks = readStoredLocks(selectedCenterId);
    if (cached) {
      if (cached.settings) setSettings(cached.settings);
      if (cached.batches?.length) setBatches(cached.batches);
      if (cached.candidates?.length) setCandidates(cached.candidates);
      if (cached.attendance) setAttendance(cached.attendance);
      setBatchLocks({ ...(cached.batchLocks ?? {}), ...storedLocks });
    } else {
      setBatchLocks(storedLocks);
    }

    const applySnapshot = (
      res: Awaited<ReturnType<typeof loadRegisterFromCloud>>
    ) => {
      if (!active) return;
      skipNextMetaSaveRef.current = true;

      const current = latestStateRef.current;
      const latestCache = readCachedRegister(selectedCenterId);
      const nextSettings: OrganizationSettings = {
        ...res.settings,
        trainerName: activeCenter.inchargeName || res.settings.trainerName
      };
      const nextBatches = res.batches.length > 0 ? res.batches : current.batches;
      const nextCandidates =
        res.candidates.length > 0 || res.synced ? res.candidates : current.candidates;

      const nextAttendance: AttendanceMap = res.synced
        ? { ...res.attendance }
        : {
            ...(latestCache?.attendance ?? {}),
            ...current.attendance,
            ...res.attendance
          };

      const nextLocks: BatchLockMap = res.synced
        ? { ...res.batchLocks }
        : {
            ...(latestCache?.batchLocks ?? {}),
            ...current.batchLocks,
            ...res.batchLocks
          };

      setSettings(nextSettings);
      setBatches(nextBatches);
      setCandidates(nextCandidates);
      setAttendance(nextAttendance);
      setBatchLocks(nextLocks);
      writeStoredLocks(selectedCenterId, nextLocks);
      writeCachedRegister(selectedCenterId, {
        settings: nextSettings,
        batches: nextBatches,
        candidates: nextCandidates,
        attendance: nextAttendance,
        batchLocks: nextLocks,
        updatedAt: new Date().toISOString()
      });

      setSyncState(res.synced ? 'synced' : 'offline');
      hasInitialLoadRef.current = true;
      setSelectedBatch((prev) =>
        nextBatches.length > 0 && !nextBatches.some((b) => b.id === prev)
          ? nextBatches[0].id
          : prev
      );
    };

    loadRegisterFromCloud(selectedCenterId, activeCenter.name).then(applySnapshot);

    const unsubscribe = subscribeToRegister(
      selectedCenterId,
      activeCenter.name,
      applySnapshot,
      () => {
        if (active) setSyncState('offline');
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [selectedCenterId, activeCenter.name, activeCenter.inchargeName]);

  useEffect(() => {
    if (!hasInitialLoadRef.current) return;
    if (skipNextMetaSaveRef.current) {
      skipNextMetaSaveRef.current = false;
      return;
    }

    const current = latestStateRef.current;
    writeCachedRegister(selectedCenterId, {
      settings,
      batches,
      candidates,
      attendance: current.attendance,
      batchLocks: current.batchLocks,
      updatedAt: new Date().toISOString()
    });
    setSyncState('syncing');
    saveRegisterToCloud(selectedCenterId, {
      settings,
      batches,
      candidates,
      attendance: current.attendance,
      batchLocks: current.batchLocks
    }).then((ok) => setSyncState(ok ? 'synced' : 'offline'));
  }, [selectedCenterId, settings, batches, candidates]);

  const verifyWithinCenterRadius = async (): Promise<boolean> => {
    setGpsError('');
    if (activeCenter.latitude === undefined || activeCenter.longitude === undefined) {
      return true;
    }

    try {
      const pos = await getCurrentGpsPosition();
      const distance = calculateDistanceMeters(
        pos.latitude,
        pos.longitude,
        activeCenter.latitude,
        activeCenter.longitude
      );
      const maxRadius = activeCenter.geofenceRadiusMeters ?? 100;

      if (distance > maxRadius) {
        setGpsError(
          `You are ${Math.round(distance)}m away from ${activeCenter.name}. Attendance can only be marked within ${maxRadius}m of the center.`
        );
        return false;
      }
      return true;
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : 'Unable to verify GPS location.');
      return false;
    }
  };

  const handleAddCenter = () => {
    const name = window.prompt('Enter Center Name (e.g., GIID Trichy):');
    if (!name) return;
    const cleanName = name.trim();
    const id = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    if (!id) return;
    if (centers.some((c) => c.id === id)) {
      setSelectedCenterId(id);
      return;
    }

    const location = (window.prompt('Enter City / Location (e.g., Trichy):', '') ?? '').trim();
    const address =
      (window.prompt('Enter Full Center Address:', location) ?? '').trim() || location;
    const inchargeName =
      (window.prompt('Enter Center Incharge Name:', '') ?? '').trim() || 'Not Assigned';

    const newCenter: CenterRecord = {
      id,
      name: cleanName,
      location: location || 'Tamil Nadu',
      address: address || 'Tamil Nadu',
      inchargeName,
      geofenceRadiusMeters: 100,
      createdAt: toIsoDate(new Date())
    };

    const nextCenters = [...centers, newCenter];
    setCenters(nextCenters);
    setSelectedCenterId(id);
    saveCentersToCloud(nextCenters).then((ok) => setSyncState(ok ? 'synced' : 'offline'));
  };

  const handleAddCenterFromSettings = (data: Omit<CenterRecord, 'id' | 'createdAt'>) => {
    const id = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    if (!id || centers.some((c) => c.id === id)) return;

    const newCenter: CenterRecord = {
      ...data,
      id,
      geofenceRadiusMeters: data.geofenceRadiusMeters ?? 100,
      createdAt: toIsoDate(new Date())
    };
    const nextCenters = [...centers, newCenter];
    setCenters(nextCenters);
    setSelectedCenterId(id);
    saveCentersToCloud(nextCenters).then((ok) => setSyncState(ok ? 'synced' : 'offline'));
  };

  const handleUpdateCenter = (updated: CenterRecord) => {
    const nextCenters = centers.map((c) => (c.id === updated.id ? updated : c));
    setCenters(nextCenters);
    saveCentersToCloud(nextCenters).then((ok) => setSyncState(ok ? 'synced' : 'offline'));
  };

  const handleSetDraftStatus = async (
    candidateId: string,
    isoDate: string,
    status: AttendanceStatus
  ) => {
    const todayIso = toIsoDate(new Date());
    if (isoDate !== todayIso || !status) return;
    if (batchLocks[`${selectedBatch}|${isoDate}`]) return;
    if (!(await verifyWithinCenterRadius())) return;

    const key = makeKey(candidateId, isoDate);
    const current = latestStateRef.current;
    const nextAttendance = { ...current.attendance, [key]: status };

    setAttendance(nextAttendance);
    writeCachedRegister(selectedCenterId, {
      settings: current.settings,
      batches: current.batches,
      candidates: current.candidates,
      attendance: nextAttendance,
      batchLocks: current.batchLocks,
      updatedAt: new Date().toISOString()
    });
    setSyncState('syncing');
    const okEntry = await saveAttendanceEntry(selectedCenterId, key, status);
    const okFull = await saveRegisterToCloud(selectedCenterId, {
      settings: current.settings,
      batches: current.batches,
      candidates: current.candidates,
      attendance: nextAttendance,
      batchLocks: current.batchLocks
    });
    setSyncState(okEntry || okFull ? 'synced' : 'offline');
  };

  const handleMarkAllPresentToday = async (isoDate: string) => {
    const todayIso = toIsoDate(new Date());
    if (isoDate !== todayIso) return;
    if (batchLocks[`${selectedBatch}|${isoDate}`]) return;
    if (!(await verifyWithinCenterRadius())) return;

    const current = latestStateRef.current;
    const batchIds = current.candidates
      .filter((c) => c.batch === selectedBatch)
      .map((c) => c.id);
    const nextAttendance = { ...current.attendance };

    batchIds.forEach((id) => {
      const key = makeKey(id, isoDate);
      nextAttendance[key] = 'P';
      void saveAttendanceEntry(selectedCenterId, key, 'P');
    });

    setAttendance(nextAttendance);
    writeCachedRegister(selectedCenterId, {
      settings: current.settings,
      batches: current.batches,
      candidates: current.candidates,
      attendance: nextAttendance,
      batchLocks: current.batchLocks,
      updatedAt: new Date().toISOString()
    });
    setSyncState('syncing');
    const ok = await saveRegisterToCloud(selectedCenterId, {
      settings: current.settings,
      batches: current.batches,
      candidates: current.candidates,
      attendance: nextAttendance,
      batchLocks: current.batchLocks
    });
    setSyncState(ok ? 'synced' : 'offline');
  };

  const handleSubmitAndLockBatch = async (
    batch: BatchId,
    isoDate: string,
    counts: { present: number; absent: number; leave: number }
  ) => {
    const lockKey = `${batch}|${isoDate}`;
    if (batchLocks[lockKey]) return;
    if (!(await verifyWithinCenterRadius())) return;

    const current = latestStateRef.current;
    const lockValue = { lockedAt: new Date().toISOString(), ...counts };
    const nextLocks = { ...current.batchLocks, [lockKey]: lockValue };

    setBatchLocks(nextLocks);
    writeStoredLocks(selectedCenterId, nextLocks);
    writeCachedRegister(selectedCenterId, {
      settings: current.settings,
      batches: current.batches,
      candidates: current.candidates,
      attendance: current.attendance,
      batchLocks: nextLocks,
      updatedAt: new Date().toISOString()
    });
    setSyncState('syncing');
    const okEntry = await saveBatchLockEntry(selectedCenterId, lockKey, lockValue);
    const okFull = await saveRegisterToCloud(selectedCenterId, {
      settings: current.settings,
      batches: current.batches,
      candidates: current.candidates,
      attendance: current.attendance,
      batchLocks: nextLocks
    });

    if (!okEntry && !okFull) {
      setSyncState('offline');
      setGpsError(
        'Saved locally only — Firestore sync failed. Check Console (F12) and click Retry Sync.'
      );
      return;
    }
    setSyncState('synced');
  };

  const handleAddBatch = (name: string, label: string) => {
    const id = name.trim();
    if (!id || batches.some((b) => b.id.toLowerCase() === id.toLowerCase())) return;
    setBatches((prev) => [...prev, { id, name, label }]);
    setSelectedBatch(id);
  };

  const handleUpdateBatch = (id: string, name: string, label: string) => {
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, name, label } : b)));
  };

  const handleDeleteBatch = (id: string) => {
    if (batches.length <= 1) return;
    const remaining = batches.filter((b) => b.id !== id);
    setBatches(remaining);
    if (selectedBatch === id) setSelectedBatch(remaining[0].id);
  };

  const handleAddCandidate = (name: string, batch: BatchId, notes: string) => {
    const id = `${batch.slice(0, 1).toLowerCase()}-${Date.now()}`;
    const nextSno = candidates.filter((c) => c.batch === batch).length + 1;
    setCandidates((prev) => [
      ...prev,
      { id, sno: nextSno, name, batch, enrolledDate: toIsoDate(new Date()), notes }
    ]);
  };

  const handleUpdateCandidate = (id: string, name: string, batch: BatchId, notes: string) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, name, batch, notes } : c)));
  };

  const handleRemoveCandidate = (id: string) => {
    setCandidates((prev) => prev.filter((c) => c.id !== id));
  };

  const handleClearAttendance = (range?: ClearAttendanceRange) => {
    let nextAttendance: AttendanceMap = {};
    let nextLocks: BatchLockMap = {};

    if (!range || range === 'all') {
      nextAttendance = {};
      nextLocks = {};
    } else {
      const { fromDate, toDate } = range;
      const shouldKeep = (key: string) => {
        const [, dateStr] = key.split('|');
        if (!dateStr) return true;
        if (fromDate && toDate) return dateStr < fromDate || dateStr > toDate;
        if (fromDate) return dateStr < fromDate;
        if (toDate) return dateStr > toDate;
        return true;
      };

      Object.entries(attendance).forEach(([key, val]) => {
        if (shouldKeep(key)) nextAttendance[key] = val;
      });
      Object.entries(batchLocks).forEach(([key, val]) => {
        if (shouldKeep(key)) nextLocks[key] = val;
      });
    }

    setAttendance(nextAttendance);
    setBatchLocks(nextLocks);
    writeStoredLocks(selectedCenterId, nextLocks);
    writeCachedRegister(selectedCenterId, {
      settings,
      batches,
      candidates,
      attendance: nextAttendance,
      batchLocks: nextLocks,
      updatedAt: new Date().toISOString()
    });
    saveRegisterToCloud(selectedCenterId, {
      settings,
      batches,
      candidates,
      attendance: nextAttendance,
      batchLocks: nextLocks
    }).then((ok) => setSyncState(ok ? 'synced' : 'offline'));
  };

  const currentYear = new Date().getFullYear();
  const workingDayCount = getMonthWorkingDays(currentYear, selectedMonth).length;

  const navItems: Array<{ id: TabId; label: string; short: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Today Attendance', short: 'Today', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports & Charts', short: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'candidates', label: 'Batches & Trainees', short: 'Manage', icon: <Users className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', short: 'Settings', icon: <Settings className="w-5 h-5" /> }
  ];

  const syncButtonNode = (
    <button
      type="button"
      onClick={() => void syncCenterNow()}
      title="Sync Now"
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors ${
        syncState === 'synced'
          ? 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100'
          : syncState === 'syncing'
            ? 'bg-sky-50 text-sky-700 border-sky-200'
            : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
      }`}
    >
      {syncState === 'synced' ? (
        <Cloud className="w-3.5 h-3.5" />
      ) : syncState === 'syncing' ? (
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <CloudOff className="w-3.5 h-3.5" />
      )}
      <span>
        {syncState === 'synced'
          ? 'Synced'
          : syncState === 'syncing'
            ? 'Syncing...'
            : 'Retry Sync'}
      </span>
    </button>
  );

  return (
    <div className="min-h-screen flex bg-slate-100">
      <aside className="no-print hidden lg:flex flex-col w-64 shrink-0 bg-slatebrand-900 text-slate-100 p-4 gap-4 sticky top-0 h-screen">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
          {settings.logoDataUrl ? (
            <img
              src={settings.logoDataUrl}
              alt="Logo"
              className="w-11 h-11 object-contain rounded-xl bg-white p-0.5 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-teal-600 text-white font-black text-sm flex items-center justify-center shrink-0">
              LSSC
            </div>
          )}
          <div className="min-w-0">
            <p className="font-bold text-sm truncate">LSSC – GIID</p>
            <p className="text-[11px] text-slate-400 truncate">Live Attendance</p>
          </div>
        </div>

        <div className="space-y-2 pb-3 border-b border-slate-800">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Active Center
          </label>
          <select
            value={selectedCenterId}
            onChange={(e) => setSelectedCenterId(e.target.value)}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 text-white text-xs px-2.5 py-2 focus:outline-none focus:border-teal-500"
          >
            {centers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="rounded-lg bg-slate-800/70 p-2 space-y-1 text-[11px] text-slate-300">
            <div className="flex items-start gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
              <span className="truncate">Incharge: {activeCenter.inchargeName}</span>
            </div>
            <div className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span className="leading-snug">{activeCenter.address || activeCenter.location}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddCenter}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 hover:bg-teal-600 text-slate-200 hover:text-white text-xs font-semibold py-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Center</span>
          </button>
        </div>

        <nav className="flex-1 space-y-1.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="pt-3 border-t border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              {syncState === 'synced' ? (
                <Cloud className="w-4 h-4 text-teal-400" />
              ) : syncState === 'syncing' ? (
                <RefreshCw className="w-4 h-4 text-sky-400 animate-spin" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-400" />
              )}
              <span>
                {syncState === 'synced'
                  ? 'Firebase Synced'
                  : syncState === 'syncing'
                    ? 'Syncing...'
                    : 'Local Cache Mode'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void syncCenterNow()}
              className="text-[11px] font-semibold text-teal-300 hover:text-white underline"
            >
              Sync
            </button>
          </div>
          <InstallAppButton />
          <p className="text-[11px] text-slate-400 leading-snug">
            Incharge: {activeCenter.inchargeName}
            <br />
            {settings.contactPhone}
          </p>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-6">
        <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden shrink-0">
              {settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt="Logo"
                  className="w-9 h-9 object-contain rounded-lg border border-slate-200 p-0.5"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-teal-700 text-white font-black text-xs flex items-center justify-center">
                  LSSC
                </div>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {activeCenter.name} &middot; {activeCenter.location}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Incharge: {activeCenter.inchargeName} &middot; {MONTH_NAMES[selectedMonth]} {currentYear}{' '}
                &middot; {workingDayCount} working days
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <div className="flex lg:hidden items-center gap-1.5">
              <select
                value={selectedCenterId}
                onChange={(e) => setSelectedCenterId(e.target.value)}
                className="rounded-lg bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold px-2 py-1.5 max-w-[130px]"
              >
                {centers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddCenter}
                title="Add New Center"
                className="p-1.5 rounded-lg bg-teal-600 text-white"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {syncButtonNode}
            <div className="lg:hidden shrink-0">
              <InstallAppButton compact />
            </div>
          </div>
        </header>

        <main className="p-3 sm:p-5 max-w-[1440px] w-full mx-auto flex-1">
          {gpsError && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {gpsError}
            </div>
          )}

          {tab === 'today' && (
            <TodayAttendancePage
              batches={batches}
              selectedBatch={selectedBatch}
              setSelectedBatch={setSelectedBatch}
              candidates={candidates}
              attendance={attendance}
              batchLocks={batchLocks}
              onSetDraftStatus={handleSetDraftStatus}
              onMarkAllPresentToday={handleMarkAllPresentToday}
              onSubmitAndLockBatch={handleSubmitAndLockBatch}
            />
          )}
          {tab === 'reports' && (
            <ReportsPage
              year={currentYear}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              centers={centers}
              activeCenterId={selectedCenterId}
              batches={batches}
              candidates={candidates}
              attendance={attendance}
              batchLocks={batchLocks}
              settings={settings}
            />
          )}
          {tab === 'candidates' && (
            <CandidatesPage
              batches={batches}
              candidates={candidates}
              onAddBatch={handleAddBatch}
              onUpdateBatch={handleUpdateBatch}
              onDeleteBatch={handleDeleteBatch}
              onAddCandidate={handleAddCandidate}
              onUpdateCandidate={handleUpdateCandidate}
              onRemoveCandidate={handleRemoveCandidate}
            />
          )}
          {tab === 'settings' && (
            <SettingsPage
              settings={settings}
              centers={centers}
              batches={batches}
              candidates={candidates}
              attendance={attendance}
              batchLocks={batchLocks}
              onChange={setSettings}
              onAddCenter={handleAddCenterFromSettings}
              onUpdateCenter={handleUpdateCenter}
              onClearAttendance={handleClearAttendance}
            />
          )}
          <AppFooter />
        </main>
      </div>

      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-slatebrand-900 border-t border-slate-800 grid grid-cols-4">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-semibold ${
              tab === item.id ? 'text-amber-400' : 'text-slate-300'
            }`}
          >
            {item.icon}
            <span>{item.short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
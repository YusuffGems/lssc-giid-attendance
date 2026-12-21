import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, CheckSquare, Cloud, CloudOff, Settings, Users } from 'lucide-react';
import {
  AttendanceMap,
  AttendanceStatus,
  BatchId,
  BatchLockMap,
  BatchRecord,
  Candidate,
  OrganizationSettings
} from './types/attendance';
import { DEFAULT_BATCHES, DEFAULT_SETTINGS, SEED_CANDIDATES } from './data/seedData';
import {
  loadRegisterFromCloud,
  saveAttendanceEntry,
  saveBatchLockEntry,
  saveRegisterToCloud,
  subscribeToRegister
} from './services/attendanceRepo';
import { makeKey } from './utils/stats';
import { getMonthWorkingDays, MONTH_NAMES, toIsoDate } from './utils/dates';
import { InstallAppButton } from './components/InstallAppButton';
import { AppFooter } from './components/AppFooter';
import { TodayAttendancePage } from './pages/TodayAttendancePage';
import { ReportsPage } from './pages/ReportsPage';
import { CandidatesPage } from './pages/CandidatesPage';
import { SettingsPage } from './pages/SettingsPage';

type TabId = 'today' | 'reports' | 'candidates' | 'settings';

export type ClearAttendanceRange = { fromDate: string; toDate: string } | 'all';

export const App: React.FC = () => {
  const now = new Date();
  const [tab, setTab] = useState<TabId>('today');
  const [settings, setSettings] = useState<OrganizationSettings>(DEFAULT_SETTINGS);
  const [batches, setBatches] = useState<BatchRecord[]>(DEFAULT_BATCHES);
  const [candidates, setCandidates] = useState<Candidate[]>(SEED_CANDIDATES);
  const [attendance, setAttendance] = useState<AttendanceMap>({});
  const [batchLocks, setBatchLocks] = useState<BatchLockMap>({});
  const [cloudSynced, setCloudSynced] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<BatchId>('Morning');
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());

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
    let active = true;

    const applySnapshot = (
      res: Awaited<ReturnType<typeof loadRegisterFromCloud>>
    ) => {
      if (!active) return;
      skipNextMetaSaveRef.current = true;
      setSettings(res.settings);
      setBatches(res.batches);
      setCandidates(res.candidates);
      setAttendance((prev) => ({ ...prev, ...res.attendance }));
      setBatchLocks((prev) => ({ ...prev, ...res.batchLocks }));
      setCloudSynced(res.synced);
      hasInitialLoadRef.current = true;
      setSelectedBatch((prev) =>
        res.batches.length > 0 && !res.batches.some((b) => b.id === prev)
          ? res.batches[0].id
          : prev
      );
    };

    loadRegisterFromCloud().then(applySnapshot);

    const unsubscribe = subscribeToRegister(applySnapshot, () => {
      if (active) setCloudSynced(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Sync structural/settings edits (batches, candidates, org settings) after initial load
  useEffect(() => {
    if (!hasInitialLoadRef.current) return;
    if (skipNextMetaSaveRef.current) {
      skipNextMetaSaveRef.current = false;
      return;
    }

    const current = latestStateRef.current;
    saveRegisterToCloud({
      settings,
      batches,
      candidates,
      attendance: current.attendance,
      batchLocks: current.batchLocks
    }).then((ok) => setCloudSynced(ok));
  }, [settings, batches, candidates]);

  const handleSetDraftStatus = (
    candidateId: string,
    isoDate: string,
    status: AttendanceStatus
  ) => {
    const todayIso = toIsoDate(new Date());
    if (isoDate !== todayIso || !status) return;
    if (batchLocks[`${selectedBatch}|${isoDate}`]) return;

    const key = makeKey(candidateId, isoDate);
    setAttendance((prev) => ({ ...prev, [key]: status }));
    saveAttendanceEntry(key, status).then((ok) => setCloudSynced(ok));
  };

  const handleMarkAllPresentToday = (isoDate: string) => {
    const todayIso = toIsoDate(new Date());
    if (isoDate !== todayIso) return;
    if (batchLocks[`${selectedBatch}|${isoDate}`]) return;

    const batchIds = candidates.filter((c) => c.batch === selectedBatch).map((c) => c.id);
    setAttendance((prev) => {
      const next = { ...prev };
      batchIds.forEach((id) => {
        const key = makeKey(id, isoDate);
        next[key] = 'P';
        void saveAttendanceEntry(key, 'P');
      });
      return next;
    });
  };

  const handleSubmitAndLockBatch = (
    batch: BatchId,
    isoDate: string,
    counts: { present: number; absent: number; leave: number }
  ) => {
    const lockKey = `${batch}|${isoDate}`;
    if (batchLocks[lockKey]) return;

    const lockValue = { lockedAt: new Date().toISOString(), ...counts };
    setBatchLocks((prev) => {
      if (prev[lockKey]) return prev;
      return { ...prev, [lockKey]: lockValue };
    });
    saveBatchLockEntry(lockKey, lockValue).then((ok) => setCloudSynced(ok));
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
    saveRegisterToCloud({
      settings,
      batches,
      candidates,
      attendance: nextAttendance,
      batchLocks: nextLocks
    }).then((ok) => setCloudSynced(ok));
  };

  const currentYear = new Date().getFullYear();
  const workingDayCount = getMonthWorkingDays(currentYear, selectedMonth).length;

  const navItems: Array<{ id: TabId; label: string; short: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Today Attendance', short: 'Today', icon: <CheckSquare className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports & Charts', short: 'Reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'candidates', label: 'Batches & Trainees', short: 'Manage', icon: <Users className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', short: 'Settings', icon: <Settings className="w-5 h-5" /> }
  ];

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

        <div className="pt-3 border-t border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            {cloudSynced ? (
              <Cloud className="w-4 h-4 text-teal-400" />
            ) : (
              <CloudOff className="w-4 h-4 text-amber-400" />
            )}
            <span>{cloudSynced ? 'Firebase Synced' : 'Local Cache Mode'}</span>
          </div>
          <InstallAppButton />
          <p className="text-[11px] text-slate-400 leading-snug">
            Trainer: {settings.trainerName}
            <br />
            {settings.contactPhone}
          </p>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-6">
        <header className="bg-white border-b border-slate-200 px-4 py-3 sticky top-0 z-20 flex items-center justify-between gap-3">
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
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{settings.orgName}</h1>
              <p className="text-[11px] text-slate-500 truncate">
                {MONTH_NAMES[selectedMonth]} {currentYear} &middot; {workingDayCount} working days &middot;{' '}
                {settings.courseName}
              </p>
            </div>
          </div>
          <div className="lg:hidden shrink-0">
            <InstallAppButton compact />
          </div>
        </header>

        <main className="p-3 sm:p-5 max-w-[1440px] w-full mx-auto flex-1">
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
              batches={batches}
              candidates={candidates}
              attendance={attendance}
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
              batches={batches}
              candidates={candidates}
              attendance={attendance}
              batchLocks={batchLocks}
              onChange={setSettings}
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
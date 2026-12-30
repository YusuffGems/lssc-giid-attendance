import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Layers,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  User,
  Users,
  X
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
} from '../types/attendance';
import {
  CenterReportBundle,
  loadAllCentersRegistersFromCloud
} from '../services/attendanceRepo';
import { makeKey } from '../utils/stats';
import { getMonthWorkingDays, MONTH_NAMES, toIsoDate } from '../utils/dates';

interface ReportsPageProps {
  year: number;
  selectedMonth: number;
  setSelectedMonth: (month: number) => void;
  centers?: CenterRecord[];
  activeCenterId?: string;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
  settings: OrganizationSettings;
}

type StatusFilter = 'ALL' | 'MARKED' | 'P' | 'A' | 'L' | 'UNMARKED';
type LockFilter = 'ALL' | 'LOCKED' | 'UNLOCKED';
type CenterMode = 'ACTIVE' | 'ALL' | 'CUSTOM';
type CandidateMode = 'ALL' | 'INDIVIDUAL';

interface FlatReportRow {
  centerId: string;
  centerName: string;
  centerLocation: string;
  centerAddress: string;
  inchargeName: string;
  candidateId: string;
  candidateName: string;
  batchId: BatchId;
  isoDate: string;
  status: AttendanceStatus | 'UNMARKED';
  locked: boolean;
}

const PAGE_SIZE = 10;
const BUNDLE_CACHE_TTL_MS = 30_000;
const BUNDLE_STORAGE_PREFIX = 'lssc_giid_report_bundle_v2_';

const memoryBundleCache = new Map<string, { fetchedAt: number; bundle: CenterReportBundle }>();

function readCachedBundle(centerId: string, allowExpired = false): CenterReportBundle | null {
  const mem = memoryBundleCache.get(centerId);
  if (mem && (allowExpired || Date.now() - mem.fetchedAt < BUNDLE_CACHE_TTL_MS)) {
    return mem.bundle;
  }
  try {
    const raw = localStorage.getItem(`${BUNDLE_STORAGE_PREFIX}${centerId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { fetchedAt: number; bundle: CenterReportBundle };
    if (!parsed?.bundle) return null;
    if (!allowExpired && Date.now() - parsed.fetchedAt >= BUNDLE_CACHE_TTL_MS) return null;
    memoryBundleCache.set(centerId, parsed);
    return parsed.bundle;
  } catch {
    return null;
  }
}

function writeCachedBundle(centerId: string, bundle: CenterReportBundle): void {
  const entry = { fetchedAt: Date.now(), bundle };
  memoryBundleCache.set(centerId, entry);
  try {
    localStorage.setItem(`${BUNDLE_STORAGE_PREFIX}${centerId}`, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

function formatDateDmy(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  if (!y || !m || !d) return isoDate;
  return `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${y}`;
}

function formatDateBanner(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dmy = formatDateDmy(isoDate);
  if (!y || !m || !d) return dmy;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    timeZone: 'UTC'
  });
  return `${weekday}, ${dmy}`;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  year,
  selectedMonth,
  setSelectedMonth,
  centers = [],
  activeCenterId = 'giid-tambaram',
  batches,
  candidates,
  attendance,
  batchLocks,
  settings
}) => {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [centerMode, setCenterMode] = useState<CenterMode>('ACTIVE');
  const [selectedCenterIds, setSelectedCenterIds] = useState<string[]>([activeCenterId]);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);

  const [candidateMode, setCandidateMode] = useState<CandidateMode>('ALL');
  const [individualCandidateId, setIndividualCandidateId] = useState<string>('');
  const [individualSearch, setIndividualSearch] = useState<string>('');

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [lockFilter, setLockFilter] = useState<LockFilter>('ALL');
  const [fromDate, setFromDate] = useState<string>(todayIso);
  const [toDate, setToDate] = useState<string>(todayIso);
  const [customRangeActive, setCustomRangeActive] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [bundles, setBundles] = useState<CenterReportBundle[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const lastFetchedAtRef = useRef<number>(0);

  useEffect(() => {
    if (centerMode === 'ACTIVE') {
      setSelectedCenterIds([activeCenterId]);
    }
  }, [activeCenterId, centerMode]);

  useEffect(() => {
    if (centerMode === 'ACTIVE' || centers.length === 0) return;

    const targetIds =
      centerMode === 'ALL'
        ? centers.map((c) => c.id)
        : selectedCenterIds.filter((id) => id !== activeCenterId);

    const seeded = targetIds
      .map((id) => readCachedBundle(id, true))
      .filter((b): b is CenterReportBundle => Boolean(b));

    if (seeded.length > 0) {
      setBundles((prev) => {
        const map = new Map<string, CenterReportBundle>();
        prev.forEach((item) => map.set(item.center.id, item));
        seeded.forEach((item) => map.set(item.center.id, item));
        return Array.from(map.values());
      });
    }
  }, [centerMode, selectedCenterIds, centers, activeCenterId]);

  useEffect(() => {
    if (centerMode === 'ACTIVE' || centers.length === 0) return;

    const targetIds =
      centerMode === 'ALL'
        ? centers.map((c) => c.id)
        : selectedCenterIds.filter((id) => id !== activeCenterId);

    if (targetIds.length === 0) return;

    const forceRefresh = refreshTick > 0;
    const allFresh =
      !forceRefresh &&
      Date.now() - lastFetchedAtRef.current < BUNDLE_CACHE_TTL_MS &&
      targetIds.every((id) => Boolean(readCachedBundle(id, false)));

    if (allFresh) return;

    let active = true;
    const hasAnyCached = targetIds.some((id) => Boolean(readCachedBundle(id, true)));
    if (!hasAnyCached) setLoadingAll(true);

    const centersToFetch = centers.filter((c) => targetIds.includes(c.id));
    loadAllCentersRegistersFromCloud(centersToFetch)
      .then((res) => {
        if (!active) return;
        lastFetchedAtRef.current = Date.now();
        res.forEach((item) => writeCachedBundle(item.center.id, item));
        setBundles((prev) => {
          const map = new Map<string, CenterReportBundle>();
          prev.forEach((item) => map.set(item.center.id, item));
          res.forEach((item) => map.set(item.center.id, item));
          return Array.from(map.values());
        });
      })
      .finally(() => {
        if (active) setLoadingAll(false);
      });

    return () => {
      active = false;
    };
  }, [centerMode, selectedCenterIds, centers, activeCenterId, refreshTick, attendance, batchLocks]);

  const monthDates = useMemo(() => {
    const days = getMonthWorkingDays(year, selectedMonth) as Array<Date | string>;
    return days.map((d) => (typeof d === 'string' ? d : toIsoDate(d)));
  }, [year, selectedMonth]);

  const activeCenterObj: CenterRecord = useMemo(
    () =>
      centers.find((c) => c.id === activeCenterId) ?? {
        id: activeCenterId,
        name: settings.orgName,
        location: 'Tamil Nadu',
        address: 'Tamil Nadu',
        inchargeName: settings.trainerName,
        createdAt: ''
      },
    [centers, activeCenterId, settings.orgName, settings.trainerName]
  );

  const sourceBundles: CenterReportBundle[] = useMemo(() => {
    const currentBundle: CenterReportBundle = {
      center: activeCenterObj,
      data: {
        settings,
        batches,
        candidates,
        attendance,
        batchLocks,
        synced: true
      }
    };

    if (centerMode === 'ACTIVE') {
      return [currentBundle];
    }

    const wantedIds =
      centerMode === 'ALL'
        ? new Set(centers.map((c) => c.id))
        : new Set(selectedCenterIds);

    const result: CenterReportBundle[] = [];
    wantedIds.forEach((id) => {
      if (id === activeCenterId) {
        result.push(currentBundle);
      } else {
        const cached = bundles.find((b) => b.center.id === id) ?? readCachedBundle(id, true);
        if (cached) result.push(cached);
      }
    });

    return result.length > 0 ? result : [currentBundle];
  }, [
    centerMode,
    centers,
    selectedCenterIds,
    activeCenterId,
    activeCenterObj,
    settings,
    batches,
    candidates,
    attendance,
    batchLocks,
    bundles
  ]);

  const availableBatches = useMemo(() => {
    const map = new Map<string, string>();
    sourceBundles.forEach((b) => {
      b.data.batches.forEach((batch) => map.set(batch.id, batch.label || batch.name));
    });
    return Array.from(map.entries());
  }, [sourceBundles]);

  const effectiveBatchSet = useMemo<Set<string> | null>(
    () => (selectedBatchIds.length > 0 ? new Set(selectedBatchIds) : null),
    [selectedBatchIds]
  );

  const batchFilteredCandidates = useMemo(() => {
    const map = new Map<string, { id: string; name: string; batch: string; centerName: string }>();
    sourceBundles.forEach(({ center, data }) => {
      data.candidates.forEach((c) => {
        if (effectiveBatchSet && !effectiveBatchSet.has(c.batch)) return;
        if (!map.has(c.id)) {
          map.set(c.id, { id: c.id, name: c.name, batch: c.batch, centerName: center.name });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [sourceBundles, effectiveBatchSet]);

  const filteredIndividualCandidates = useMemo(() => {
    const q = individualSearch.trim().toLowerCase();
    if (!q) return batchFilteredCandidates;
    return batchFilteredCandidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.batch.toLowerCase().includes(q) ||
        c.centerName.toLowerCase().includes(q)
    );
  }, [batchFilteredCandidates, individualSearch]);

  useEffect(() => {
    if (
      individualCandidateId &&
      !batchFilteredCandidates.some((c) => c.id === individualCandidateId)
    ) {
      setIndividualCandidateId('');
    }
  }, [batchFilteredCandidates, individualCandidateId]);

  const selectedIndividualCandidate = useMemo(
    () =>
      candidateMode === 'INDIVIDUAL'
        ? batchFilteredCandidates.find((c) => c.id === individualCandidateId) ?? null
        : null,
    [candidateMode, batchFilteredCandidates, individualCandidateId]
  );

  const batchLabelText = useMemo(() => {
    if (selectedIndividualCandidate) return selectedIndividualCandidate.batch;
    if (!effectiveBatchSet) return 'All Batches';
    return Array.from(effectiveBatchSet)
      .map((id) => availableBatches.find(([bId]) => bId === id)?.[1] || id)
      .join(', ');
  }, [selectedIndividualCandidate, effectiveBatchSet, availableBatches]);

  const reportScopeLabel = useMemo(() => {
    if (selectedIndividualCandidate) {
      return `Individual: ${selectedIndividualCandidate.name}`;
    }
    return 'All Candidates';
  }, [selectedIndividualCandidate]);

  const toggleBatchItem = (batchId: string) => {
    setCurrentPage(1);
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]
    );
  };

  const switchCandidateMode = (mode: CandidateMode) => {
    setCandidateMode(mode);
    setCurrentPage(1);
    if (mode === 'ALL') {
      setIndividualCandidateId('');
      setIndividualSearch('');
    }
  };

  const rows: FlatReportRow[] = useMemo(() => {
    const searchTerms = deferredSearch
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const out: FlatReportRow[] = [];

    sourceBundles.forEach(({ center, data }) => {
      const attendanceDates = Object.keys(data.attendance)
        .map((k) => k.split('|')[1])
        .filter((d): d is string => Boolean(d));

      const effectiveFrom = customRangeActive ? fromDate : todayIso;
      const effectiveTo = customRangeActive ? toDate : todayIso;

      const allCandidateDates = Array.from(new Set([...monthDates, ...attendanceDates]));
      const datesToScan =
        effectiveFrom || effectiveTo
          ? allCandidateDates.filter((d) => {
              if (effectiveFrom && d < effectiveFrom) return false;
              if (effectiveTo && d > effectiveTo) return false;
              return true;
            })
          : [todayIso];

      data.candidates.forEach((cand) => {
        if (candidateMode === 'INDIVIDUAL') {
          if (!selectedIndividualCandidate) return;
          const sameId = cand.id === selectedIndividualCandidate.id;
          const sameName =
            cand.name.trim().toLowerCase() ===
            selectedIndividualCandidate.name.trim().toLowerCase();
          if (!sameId && !sameName) return;
        } else if (effectiveBatchSet && !effectiveBatchSet.has(cand.batch)) {
          return;
        }

        datesToScan.forEach((isoDate) => {
          const raw = data.attendance[makeKey(cand.id, isoDate)];
          const status: AttendanceStatus | 'UNMARKED' = raw || 'UNMARKED';
          const locked = Boolean(data.batchLocks[`${cand.batch}|${isoDate}`]);

          if (statusFilter === 'MARKED' && status === 'UNMARKED') return;
          if (
            statusFilter !== 'ALL' &&
            statusFilter !== 'MARKED' &&
            status !== statusFilter
          ) {
            return;
          }
          if (lockFilter === 'LOCKED' && !locked) return;
          if (lockFilter === 'UNLOCKED' && locked) return;

          if (searchTerms.length > 0) {
            const candName = cand.name.toLowerCase();
            const candId = cand.id.toLowerCase();
            const candBatch = cand.batch.toLowerCase();
            const cName = center.name.toLowerCase();
            const st = status.toLowerCase();
            const matchesAny = searchTerms.some(
              (term) =>
                candName.includes(term) ||
                candId.includes(term) ||
                candBatch.includes(term) ||
                cName.includes(term) ||
                st.includes(term)
            );
            if (!matchesAny) return;
          }

          out.push({
            centerId: center.id,
            centerName: center.name,
            centerLocation: center.location,
            centerAddress: center.address || center.location,
            inchargeName: center.inchargeName || data.settings.trainerName,
            candidateId: cand.id,
            candidateName: cand.name,
            batchId: cand.batch,
            isoDate,
            status,
            locked
          });
        });
      });
    });

    return out.sort((a, b) =>
      a.isoDate === b.isoDate
        ? a.centerName.localeCompare(b.centerName) || a.candidateName.localeCompare(b.candidateName)
        : b.isoDate.localeCompare(a.isoDate)
    );
  }, [
    sourceBundles,
    customRangeActive,
    fromDate,
    toDate,
    todayIso,
    monthDates,
    candidateMode,
    selectedIndividualCandidate,
    effectiveBatchSet,
    deferredSearch,
    statusFilter,
    lockFilter
  ]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const paginatedRows = rows.slice(startIndex, startIndex + PAGE_SIZE);

  const summary = useMemo(() => {
    let p = 0;
    let a = 0;
    let l = 0;
    let u = 0;
    let lockedCount = 0;

    rows.forEach((r) => {
      if (r.status === 'P') p += 1;
      else if (r.status === 'A') a += 1;
      else if (r.status === 'L') l += 1;
      else u += 1;
      if (r.locked) lockedCount += 1;
    });

    const markedTotal = p + a + l;
    const pct = markedTotal > 0 ? Math.round((p / markedTotal) * 100) : 0;

    return { total: rows.length, p, a, l, u, lockedCount, pct };
  }, [rows]);

  const dateStatsMap = useMemo(() => {
    const map = new Map<string, { total: number; p: number; a: number; l: number }>();
    rows.forEach((r) => {
      const cur = map.get(r.isoDate) ?? { total: 0, p: 0, a: 0, l: 0 };
      cur.total += 1;
      if (r.status === 'P') cur.p += 1;
      else if (r.status === 'A') cur.a += 1;
      else if (r.status === 'L') cur.l += 1;
      map.set(r.isoDate, cur);
    });
    return map;
  }, [rows]);

  const headerCentersSummary = useMemo(
    () =>
      sourceBundles
        .map(
          (b) =>
            `${b.center.name} (Incharge: ${b.center.inchargeName || b.data.settings.trainerName} | ${
              b.center.address || b.center.location
            })`
        )
        .join('  •  '),
    [sourceBundles]
  );

  const toggleCustomCenter = (id: string) => {
    setCenterMode('CUSTOM');
    setCurrentPage(1);
    setSelectedCenterIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      return next.length > 0 ? next : [activeCenterId];
    });
  };

  const resetToToday = () => {
    setCenterMode('ACTIVE');
    setSelectedCenterIds([activeCenterId]);
    setSelectedBatchIds([]);
    setCandidateMode('ALL');
    setIndividualCandidateId('');
    setIndividualSearch('');
    setStatusFilter('ALL');
    setLockFilter('ALL');
    setCustomRangeActive(false);
    setFromDate(todayIso);
    setToDate(todayIso);
    setSearchQuery('');
    setCurrentPage(1);
  };

  const activeRangeLabel = customRangeActive
    ? `${fromDate ? formatDateDmy(fromDate) : 'Start'} → ${toDate ? formatDateDmy(toDate) : 'End'}`
    : `Today (${formatDateDmy(todayIso)})`;

  const handleExportCsv = () => {
    const metaLines = selectedIndividualCandidate
      ? [
          `"Candidate","${selectedIndividualCandidate.name.replace(/"/g, '""')}"`,
          `"Batch","${selectedIndividualCandidate.batch.replace(/"/g, '""')}"`,
          `"Date Range","${activeRangeLabel}"`,
          `"Summary","Total: ${summary.total} | P: ${summary.p} | A: ${summary.a} | L: ${summary.l} | Attendance: ${summary.pct}%"`
        ]
      : [];

    const headers = ['SL.NO', 'Date', 'Center', 'Batch', 'Candidate', 'Status', 'Locked'];
    const lines = [
      ...metaLines,
      headers.join(','),
      ...rows.map((r, idx) =>
        [
          idx + 1,
          formatDateDmy(r.isoDate),
          r.centerName,
          r.batchId,
          r.candidateName,
          r.status,
          r.locked ? 'YES' : 'NO'
        ]
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(',')
      )
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const prefix = selectedIndividualCandidate
      ? `attendance-${selectedIndividualCandidate.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      : 'attendance-all-candidates';
    link.download = `${prefix}-${customRangeActive ? `${fromDate}-to-${toDate}` : todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleShareReport = async () => {
    const title = `Attendance Report — ${reportScopeLabel}`;
    const text = [
      title,
      `Date: ${activeRangeLabel}`,
      `Centers: ${headerCentersSummary}`,
      `Batches: ${batchLabelText}`,
      `Total: ${summary.total} | P: ${summary.p} | A: ${summary.a} | L: ${summary.l} | Attendance: ${summary.pct}% | Locked: ${summary.lockedCount}`
    ].join('\n');

    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // user cancelled share dialog
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      window.alert('Report summary copied for WhatsApp / email sharing.');
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
  };

  let lastScreenDate = '';
  let lastPrintDate = '';

  return (
    <div className="space-y-4">
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-3">
        <div className="flex items-center gap-3">
          {settings.logoDataUrl ? (
            <img
              src={settings.logoDataUrl}
              alt={`${settings.orgName} logo`}
              className="w-12 h-12 object-contain rounded-lg border border-slate-200 p-0.5 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-teal-700 text-white font-black text-xs flex items-center justify-center shrink-0">
              LSSC
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-slate-900">
              {settings.orgName} — {reportScopeLabel}
            </h1>
            <p className="text-xs text-slate-700 mt-0.5">
              Date: {activeRangeLabel} &middot; Batches: {batchLabelText} &middot; P: {summary.p} | A:{' '}
              {summary.a} | L: {summary.l} | Attendance: {summary.pct}%
            </p>
            <p className="text-xs text-slate-700 mt-0.5">{headerCentersSummary}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BarChart3 className="w-5 h-5 text-teal-600 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 truncate">
              {reportScopeLabel}
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Centers: <span className="font-semibold text-slate-800">{headerCentersSummary}</span>{' '}
              &middot; Batches:{' '}
              <span className="font-semibold text-slate-800">{batchLabelText}</span> &middot; Date:{' '}
              <span className="font-semibold text-slate-800">{activeRangeLabel}</span> &middot; Auto-Sync
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {centerMode !== 'ACTIVE' && (
            <button
              type="button"
              onClick={() => {
                lastFetchedAtRef.current = 0;
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-2 text-xs font-semibold"
              title="Force reload from Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAll ? 'animate-spin' : ''}`} />
              Sync Cloud
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            {selectedIndividualCandidate ? 'Export Candidate CSV' : 'Export CSV'}
          </button>

          <button
            type="button"
            onClick={handleShareReport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-3 py-2 text-xs font-semibold"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-2 text-xs font-semibold"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
        </div>
      </div>

      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Filter className="w-3.5 h-3.5 text-teal-600" />
            Filters
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCustomRangeActive(false);
                setFromDate(todayIso);
                setToDate(todayIso);
                setCurrentPage(1);
              }}
              className="rounded-lg bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-1 text-xs font-semibold"
            >
              Same Day ({formatDateDmy(todayIso)})
            </button>
            <button
              type="button"
              onClick={resetToToday}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCenterMode('ACTIVE');
                setSelectedCenterIds([activeCenterId]);
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                centerMode === 'ACTIVE'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              Active Center ({activeCenterObj.name})
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterMode('ALL');
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                centerMode === 'ALL'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              All Centers
            </button>

            <button
              type="button"
              onClick={() => {
                setCenterMode('CUSTOM');
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                centerMode === 'CUSTOM'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              Custom Centers ({selectedCenterIds.length})
            </button>
          </div>

          {centers.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {centers.map((c) => {
                const checked =
                  centerMode === 'ALL' ||
                  (centerMode === 'ACTIVE' && c.id === activeCenterId) ||
                  (centerMode === 'CUSTOM' && selectedCenterIds.includes(c.id));
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCustomCenter(c.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                      checked
                        ? 'bg-teal-50 text-teal-900 border-teal-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 text-teal-700" />}
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {availableBatches.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 mr-1">
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                Batches:
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedBatchIds([]);
                  setCurrentPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                  selectedBatchIds.length === 0
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                All Batches
              </button>
              {availableBatches.map(([batchId, label]) => {
                const active = selectedBatchIds.includes(batchId);
                return (
                  <button
                    key={batchId}
                    type="button"
                    onClick={() => toggleBatchItem(batchId)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 text-teal-300" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => switchCandidateMode('ALL')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                candidateMode === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              All Candidates ({batchFilteredCandidates.length})
            </button>

            <button
              type="button"
              onClick={() => switchCandidateMode('INDIVIDUAL')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                candidateMode === 'INDIVIDUAL'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Individual Candidate
            </button>
          </div>

          {candidateMode === 'INDIVIDUAL' && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-teal-700" />
                  <span className="text-xs font-extrabold text-teal-950">
                    Individual Candidate Selector
                  </span>
                  {selectedIndividualCandidate && (
                    <span className="rounded-full bg-teal-700 text-white px-2.5 py-0.5 text-[11px] font-bold">
                      {selectedIndividualCandidate.name} · {selectedIndividualCandidate.batch}
                    </span>
                  )}
                </div>
                {selectedIndividualCandidate && (
                  <button
                    type="button"
                    onClick={() => setIndividualCandidateId('')}
                    className="text-xs font-semibold text-teal-800 hover:underline"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={individualSearch}
                  onChange={(e) => setIndividualSearch(e.target.value)}
                  placeholder="Search candidate by name or batch..."
                  className="w-full rounded-xl border border-teal-300 bg-white pl-9 pr-8 py-2 text-xs font-medium outline-none focus:border-teal-600"
                />
                {individualSearch && (
                  <button
                    type="button"
                    onClick={() => setIndividualSearch('')}
                    aria-label="Clear candidate search"
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {filteredIndividualCandidates.length === 0 ? (
                  <p className="text-xs text-slate-500 py-1">No matching candidate.</p>
                ) : (
                  filteredIndividualCandidates.map((c) => {
                    const active = c.id === individualCandidateId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setIndividualCandidateId(c.id);
                          setCurrentPage(1);
                        }}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                            : 'bg-white text-slate-800 border-teal-200 hover:bg-teal-100/70'
                        }`}
                      >
                        {c.name}{' '}
                        <span className={active ? 'text-teal-100' : 'text-slate-500'}>
                          ({c.batch})
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5 pt-2 border-t border-slate-100">
          <input
            type="date"
            value={customRangeActive ? fromDate : todayIso}
            onChange={(e) => {
              setCustomRangeActive(true);
              setFromDate(e.target.value);
              if (!toDate) setToDate(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="From Date"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />

          <input
            type="date"
            value={customRangeActive ? toDate : todayIso}
            onChange={(e) => {
              setCustomRangeActive(true);
              setToDate(e.target.value);
              if (!fromDate) setFromDate(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="To Date"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />

          <select
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx}>
                {m} {year}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Statuses</option>
            <option value="MARKED">Marked Only (P/A/L)</option>
            <option value="P">Present (P)</option>
            <option value="A">Absent (A)</option>
            <option value="L">Leave (L)</option>
            <option value="UNMARKED">Unmarked</option>
          </select>

          <select
            value={lockFilter}
            onChange={(e) => {
              setLockFilter(e.target.value as LockFilter);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Lock States</option>
            <option value="LOCKED">Locked Only</option>
            <option value="UNLOCKED">Unlocked Only</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-500">Rows</p>
          <p className="text-lg font-extrabold text-slate-900">{summary.total}</p>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-3">
          <p className="text-[11px] text-emerald-700">Present (P)</p>
          <p className="text-lg font-extrabold text-emerald-700">{summary.p}</p>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-3">
          <p className="text-[11px] text-rose-700">Absent (A)</p>
          <p className="text-lg font-extrabold text-rose-700">{summary.a}</p>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 p-3">
          <p className="text-[11px] text-amber-700">Leave (L)</p>
          <p className="text-lg font-extrabold text-amber-700">{summary.l}</p>
        </div>
        <div className="bg-white rounded-xl border border-teal-200 p-3">
          <p className="text-[11px] text-teal-700">Attendance %</p>
          <p className="text-lg font-extrabold text-teal-700">{summary.pct}%</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-600">Locked Entries</p>
          <p className="text-lg font-extrabold text-slate-900">{summary.lockedCount}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="no-print px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[240px] max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Type any letter to search candidate, batch, or center..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-8 py-2 text-xs font-medium outline-none focus:border-teal-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 font-medium">
            {rows.length === 0
              ? '0 rows found'
              : `Showing ${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, rows.length)} of ${rows.length}`}
          </p>
        </div>

        {loadingAll ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading selected centers from Firestore...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-3 py-2.5 w-14">SL.NO</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Center</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-3 py-2.5">Candidate</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Lock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      {candidateMode === 'INDIVIDUAL' && !individualCandidateId
                        ? 'Select a candidate above to view their report.'
                        : 'No records match the selected filters or search.'}
                    </td>
                  </tr>
                ) : (
                  <>
                    {paginatedRows.map((r, idx) => {
                      const showDateBanner = r.isoDate !== lastScreenDate;
                      lastScreenDate = r.isoDate;
                      const stats = dateStatsMap.get(r.isoDate);

                      return (
                        <React.Fragment key={`screen-${r.centerId}-${r.candidateId}-${r.isoDate}-${idx}`}>
                          {showDateBanner && (
                            <tr className="print:hidden bg-teal-50 border-y border-teal-200">
                              <td colSpan={7} className="px-3 py-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-2 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-extrabold text-white">
                                    {formatDateBanner(r.isoDate)}
                                  </span>
                                  {stats && (
                                    <span className="text-[11px] font-bold text-teal-900">
                                      Rows: {stats.total} · P: {stats.p} · A: {stats.a} · L: {stats.l}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                          <tr className="print:hidden hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono font-semibold text-slate-500">
                              {startIndex + idx + 1}
                            </td>
                            <td className="px-3 py-2">
                              <span className="inline-flex rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                                {formatDateDmy(r.isoDate)}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{r.centerName}</td>
                            <td className="px-3 py-2 text-slate-700">{r.batchId}</td>
                            <td className="px-3 py-2 font-medium text-slate-900">{r.candidateName}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full font-bold ${
                                  r.status === 'P'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : r.status === 'A'
                                      ? 'bg-rose-100 text-rose-800'
                                      : r.status === 'L'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              {r.locked ? (
                                <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                                  <Lock className="w-3.5 h-3.5" /> Locked
                                </span>
                              ) : (
                                <span className="text-slate-400">Open</span>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}

                    {rows.map((r, idx) => {
                      const showDateBanner = r.isoDate !== lastPrintDate;
                      lastPrintDate = r.isoDate;
                      const stats = dateStatsMap.get(r.isoDate);

                      return (
                        <React.Fragment key={`print-${r.centerId}-${r.candidateId}-${r.isoDate}-${idx}`}>
                          {showDateBanner && (
                            <tr className="hidden print:table-row print-date-header">
                              <td colSpan={7} className="px-3 py-1.5 text-xs">
                                {formatDateBanner(r.isoDate)}
                                {stats
                                  ? `  —  Total: ${stats.total} | P: ${stats.p} | A: ${stats.a} | L: ${stats.l}`
                                  : ''}
                              </td>
                            </tr>
                          )}
                          <tr
                            className={`hidden print:table-row ${
                              r.status === 'L'
                                ? 'print-leave-row bg-red-100 text-red-950 font-semibold'
                                : ''
                            }`}
                          >
                            <td className="px-3 py-1.5 font-mono text-slate-600">{idx + 1}</td>
                            <td className="px-3 py-1.5 font-mono font-bold text-slate-900">
                              {formatDateDmy(r.isoDate)}
                            </td>
                            <td className="px-3 py-1.5 font-semibold text-slate-900">{r.centerName}</td>
                            <td className="px-3 py-1.5 text-slate-700">{r.batchId}</td>
                            <td className="px-3 py-1.5 font-medium text-slate-900">{r.candidateName}</td>
                            <td className="px-3 py-1.5 font-bold">{r.status}</td>
                            <td className="px-3 py-1.5">{r.locked ? 'Locked' : 'Open'}</td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </>
                )}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > PAGE_SIZE && (
          <div className="no-print px-4 py-3 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Page {safePage} of {totalPages}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
                Prev
              </button>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Print-only Signature Sheet */}
      <div className="hidden print:block mt-8 pt-4 border-t border-slate-300 print-signature-sheet">
        <div className="grid grid-cols-2 gap-12 text-xs text-slate-800">
          <div className="pt-12 border-b border-slate-700 pb-2">
            <p className="font-bold">Center Incharge Signature</p>
            <p className="text-slate-600">
              {activeCenterObj.inchargeName || 'Moghanna Priya'}
            </p>
          </div>
          <div className="pt-12 border-b border-slate-700 pb-2">
            <p className="font-bold">Head of Institute Signature</p>
            <p className="text-slate-600">Seal &amp; Date</p>
          </div>
        </div>
      </div>
    </div>
  );
};
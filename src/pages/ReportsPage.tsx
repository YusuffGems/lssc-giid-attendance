import React, { useEffect, useMemo, useRef, useState } from 'react';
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
type CandidateMode = 'ALL' | 'INDIVIDUAL' | 'MULTI';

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
  const [batchSearch, setBatchSearch] = useState<string>('');

  // Candidate Report Mode: ALL | INDIVIDUAL | MULTI
  const [candidateMode, setCandidateMode] = useState<CandidateMode>('ALL');
  const [individualCandidateId, setIndividualCandidateId] = useState<string>('');
  const [multiCandidateIds, setMultiCandidateIds] = useState<string[]>([]);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [lockFilter, setLockFilter] = useState<LockFilter>('ALL');
  const [fromDate, setFromDate] = useState<string>(todayIso);
  const [toDate, setToDate] = useState<string>(todayIso);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [bundles, setBundles] = useState<CenterReportBundle[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);
  const fetchedKeyRef = useRef<string>('');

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

    if (targetIds.length === 0) return;

    const cacheKey = `${centerMode}:${targetIds.slice().sort().join(',')}`;
    if (fetchedKeyRef.current === cacheKey && bundles.length > 0) return;

    let active = true;
    setLoadingAll(true);

    const centersToFetch = centers.filter((c) => targetIds.includes(c.id));
    loadAllCentersRegistersFromCloud(centersToFetch)
      .then((res) => {
        if (!active) return;
        fetchedKeyRef.current = cacheKey;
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
  }, [centerMode, selectedCenterIds, centers, activeCenterId, bundles.length]);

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
        const cached = bundles.find((b) => b.center.id === id);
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

  const filteredBatchPills = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return availableBatches;
    return availableBatches.filter(
      ([id, label]) => id.toLowerCase().includes(q) || label.toLowerCase().includes(q)
    );
  }, [availableBatches, batchSearch]);

  const effectiveBatchSet = useMemo<Set<string> | null>(
    () => (selectedBatchIds.length > 0 ? new Set(selectedBatchIds) : null),
    [selectedBatchIds]
  );

  // Deduplicated candidates filtered by selected batch(es)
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

  // Keep selections valid when batch/center changes
  useEffect(() => {
    if (individualCandidateId && !batchFilteredCandidates.some((c) => c.id === individualCandidateId)) {
      setIndividualCandidateId('');
    }
    setMultiCandidateIds((prev) =>
      prev.filter((id) => batchFilteredCandidates.some((c) => c.id === id))
    );
  }, [batchFilteredCandidates, individualCandidateId]);

  const selectedIndividualCandidate = useMemo(
    () =>
      candidateMode === 'INDIVIDUAL'
        ? batchFilteredCandidates.find((c) => c.id === individualCandidateId) ?? null
        : null,
    [candidateMode, batchFilteredCandidates, individualCandidateId]
  );

  const selectedMultiCandidates = useMemo(
    () =>
      candidateMode === 'MULTI'
        ? batchFilteredCandidates.filter((c) => multiCandidateIds.includes(c.id))
        : [],
    [candidateMode, batchFilteredCandidates, multiCandidateIds]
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
    if (candidateMode === 'MULTI' && selectedMultiCandidates.length > 0) {
      return `Selected (${selectedMultiCandidates.length}): ${selectedMultiCandidates
        .map((c) => c.name)
        .join(', ')}`;
    }
    return 'All Candidates';
  }, [selectedIndividualCandidate, candidateMode, selectedMultiCandidates]);

  const toggleBatchItem = (batchId: string) => {
    setCurrentPage(1);
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]
    );
  };

  const toggleMultiCandidate = (candId: string) => {
    setCurrentPage(1);
    setMultiCandidateIds((prev) =>
      prev.includes(candId) ? prev.filter((id) => id !== candId) : [...prev, candId]
    );
  };

  const switchCandidateMode = (mode: CandidateMode) => {
    setCandidateMode(mode);
    setCurrentPage(1);
    if (mode === 'ALL') {
      setIndividualCandidateId('');
      setMultiCandidateIds([]);
      setStatusFilter('ALL');
    } else if (mode === 'INDIVIDUAL') {
      setMultiCandidateIds([]);
      setStatusFilter('MARKED');
      if (fromDate === todayIso && toDate === todayIso) {
        setFromDate('');
        setToDate('');
      }
    } else if (mode === 'MULTI') {
      setIndividualCandidateId('');
      setStatusFilter('MARKED');
      if (fromDate === todayIso && toDate === todayIso) {
        setFromDate('');
        setToDate('');
      }
    }
  };

  const rows: FlatReportRow[] = useMemo(() => {
    const searchTerms = searchQuery
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const out: FlatReportRow[] = [];

    sourceBundles.forEach(({ center, data }) => {
      const attendanceDates = Object.keys(data.attendance)
        .map((k) => k.split('|')[1])
        .filter((d): d is string => Boolean(d));

      const allCandidateDates = Array.from(new Set([...monthDates, ...attendanceDates]));

      const hasDateRange = Boolean(fromDate || toDate);
      const datesToScan = hasDateRange
        ? allCandidateDates.filter((d) => {
            if (fromDate && d < fromDate) return false;
            if (toDate && d > toDate) return false;
            return true;
          })
        : allCandidateDates.filter((d) => {
            const [y, m] = d.split('-').map(Number);
            return y === year && m === selectedMonth + 1;
          });

      data.candidates.forEach((cand) => {
        if (candidateMode === 'INDIVIDUAL') {
          if (!selectedIndividualCandidate) return;
          const sameId = cand.id === selectedIndividualCandidate.id;
          const sameName =
            cand.name.trim().toLowerCase() ===
            selectedIndividualCandidate.name.trim().toLowerCase();
          if (!sameId && !sameName) return;
        } else if (candidateMode === 'MULTI') {
          if (multiCandidateIds.length === 0) return;
          if (!multiCandidateIds.includes(cand.id)) return;
        } else if (effectiveBatchSet && !effectiveBatchSet.has(cand.batch)) {
          return;
        }

        if (searchTerms.length > 0) {
          const candName = cand.name.toLowerCase();
          const candId = cand.id.toLowerCase();
          const candBatch = cand.batch.toLowerCase();
          const cName = center.name.toLowerCase();
          const matchesAny = searchTerms.some(
            (term) =>
              candName.includes(term) ||
              candId.includes(term) ||
              candBatch.includes(term) ||
              cName.includes(term)
          );
          if (!matchesAny) return;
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
    fromDate,
    toDate,
    monthDates,
    year,
    selectedMonth,
    candidateMode,
    selectedIndividualCandidate,
    multiCandidateIds,
    effectiveBatchSet,
    searchQuery,
    statusFilter,
    lockFilter
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    centerMode,
    selectedCenterIds,
    selectedBatchIds,
    candidateMode,
    individualCandidateId,
    multiCandidateIds,
    statusFilter,
    lockFilter,
    fromDate,
    toDate,
    selectedMonth,
    searchQuery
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
    setBatchSearch('');
    setCandidateMode('ALL');
    setIndividualCandidateId('');
    setMultiCandidateIds([]);
    setStatusFilter('ALL');
    setLockFilter('ALL');
    setFromDate(todayIso);
    setToDate(todayIso);
    setSearchQuery('');
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    const metaLines = [
      `"Report Scope","${reportScopeLabel.replace(/"/g, '""')}"`,
      `"Batches","${batchLabelText.replace(/"/g, '""')}"`,
      `"Date Range","${fromDate || 'All'} to ${toDate || 'All'}"`,
      `"Summary","Total: ${summary.total} | P: ${summary.p} | A: ${summary.a} | L: ${summary.l} | Attendance: ${summary.pct}%"`
    ];

    const headers = ['SL.NO', 'Date', 'Center', 'Batch', 'Candidate', 'Status', 'Locked'];
    const lines = [
      ...metaLines,
      headers.join(','),
      ...rows.map((r, idx) =>
        [idx + 1, r.isoDate, r.centerName, r.batchId, r.candidateName, r.status, r.locked ? 'YES' : 'NO']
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
      : candidateMode === 'MULTI'
        ? `attendance-selected-${multiCandidateIds.length}-candidates`
        : 'attendance-all-candidates';
    link.download = `${prefix}-${fromDate || todayIso}-to-${toDate || todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleShareReport = async () => {
    const title = `Attendance Report — ${reportScopeLabel}`;
    const text = [
      title,
      `Date: ${fromDate || 'All'} to ${toDate || 'All'}`,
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

  return (
    <div className="space-y-4">
      {/* Print/PDF Header ONLY */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-3">
        <h1 className="text-lg font-extrabold text-slate-900">
          {settings.orgName} — {reportScopeLabel}
        </h1>
        <p className="text-xs text-slate-700 mt-1">
          Date Range: {fromDate || 'All'} to {toDate || 'All'} &middot; Batches: {batchLabelText} &middot;
          P: {summary.p} | A: {summary.a} | L: {summary.l} | Attendance: {summary.pct}%
        </p>
        <p className="text-xs text-slate-700 mt-0.5">{headerCentersSummary}</p>
      </div>

      {/* Toolbar */}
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
              <span className="font-semibold text-slate-800">
                {fromDate === toDate
                  ? fromDate || todayIso
                  : `${fromDate || 'Start'} → ${toDate || 'End'}`}
              </span>
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            Export CSV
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

      {/* Filters Bar */}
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
                setFromDate(todayIso);
                setToDate(todayIso);
              }}
              className="rounded-lg bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-1 text-xs font-semibold"
            >
              Today ({todayIso})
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

        {/* Center Selection */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCenterMode('ACTIVE');
                setSelectedCenterIds([activeCenterId]);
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
              onClick={() => setCenterMode('ALL')}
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
              onClick={() => setCenterMode('CUSTOM')}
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

        {/* Batch Search + Batch Pills */}
        {availableBatches.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                Batches:
              </span>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={batchSearch}
                  onChange={(e) => setBatchSearch(e.target.value)}
                  placeholder="Search batch..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 focus:bg-white pl-8 pr-6 py-1 text-xs outline-none focus:border-teal-500"
                />
                {batchSearch && (
                  <button
                    type="button"
                    onClick={() => setBatchSearch('')}
                    aria-label="Clear batch search"
                    className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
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
              {filteredBatchPills.map(([batchId, label]) => {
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

        {/* Candidate Report Mode: All / Individual / Multiple Selected */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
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

            <button
              type="button"
              onClick={() => switchCandidateMode('MULTI')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                candidateMode === 'MULTI'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              Multiple Selected ({multiCandidateIds.length})
            </button>
          </div>

          {candidateMode === 'INDIVIDUAL' && (
            <div className="relative max-w-md">
              <User className="w-3.5 h-3.5 text-teal-600 absolute left-3 top-2.5 pointer-events-none" />
              <select
                value={individualCandidateId}
                onChange={(e) => setIndividualCandidateId(e.target.value)}
                className="w-full rounded-lg border border-teal-300 bg-teal-50/40 pl-8 pr-3 py-2 text-xs font-semibold text-slate-800"
              >
                <option value="">-- Select 1 Candidate --</option>
                {batchFilteredCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.batch} ({c.centerName})
                  </option>
                ))}
              </select>
            </div>
          )}

          {candidateMode === 'MULTI' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 bg-slate-50">
                {batchFilteredCandidates.map((c) => {
                  const selected = multiCandidateIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleMultiCandidate(c.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
              {multiCandidateIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMultiCandidateIds([])}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                >
                  Clear selected candidates
                </button>
              )}
            </div>
          )}
        </div>

        {/* Date Range, Month, Status & Lock */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5 pt-2 border-t border-slate-100">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From Date"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To Date"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />

          <select
            value={selectedMonth}
            onChange={(e) => {
              const m = Number(e.target.value);
              setSelectedMonth(m);
              setFromDate('');
              setToDate('');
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
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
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
            onChange={(e) => setLockFilter(e.target.value as LockFilter)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Lock States</option>
            <option value="LOCKED">Locked Only</option>
            <option value="UNLOCKED">Unlocked Only</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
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

      {/* Table Search + Report Table (no Report column) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="no-print px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[240px] max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 1 or multiple names (comma separated: BALAJI R, KARTHIK R)..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-8 py-2 text-xs font-medium outline-none focus:border-teal-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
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
                        ? 'Select a candidate from the dropdown above to view their report.'
                        : candidateMode === 'MULTI' && multiCandidateIds.length === 0
                          ? 'Click one or more candidates above to view their combined report.'
                          : 'No records match the selected filters or search.'}
                    </td>
                  </tr>
                ) : (
                  <>
                    {paginatedRows.map((r, idx) => (
                      <tr
                        key={`${r.centerId}-${r.candidateId}-${r.isoDate}-${idx}`}
                        className="print:hidden hover:bg-slate-50/70"
                      >
                        <td className="px-3 py-2 font-mono font-semibold text-slate-500">
                          {startIndex + idx + 1}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-700">{r.isoDate}</td>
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
                    ))}

                    {rows.map((r, idx) => (
                      <tr
                        key={`print-${r.centerId}-${r.candidateId}-${r.isoDate}-${idx}`}
                        className="hidden print:table-row"
                      >
                        <td className="px-3 py-1.5 font-mono text-slate-600">{idx + 1}</td>
                        <td className="px-3 py-1.5 font-mono text-slate-700">{r.isoDate}</td>
                        <td className="px-3 py-1.5 font-semibold text-slate-900">{r.centerName}</td>
                        <td className="px-3 py-1.5 text-slate-700">{r.batchId}</td>
                        <td className="px-3 py-1.5 font-medium text-slate-900">{r.candidateName}</td>
                        <td className="px-3 py-1.5 font-bold">{r.status}</td>
                        <td className="px-3 py-1.5">{r.locked ? 'Locked' : 'Open'}</td>
                      </tr>
                    ))}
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
    </div>
  );
};
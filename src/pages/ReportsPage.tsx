import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Download,
  Filter,
  Lock,
  Printer,
  RotateCcw,
  Search,
  Share2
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

type StatusFilter = 'ALL' | 'P' | 'A' | 'L' | 'UNMARKED';
type LockFilter = 'ALL' | 'LOCKED' | 'UNLOCKED';

interface FlatReportRow {
  centerId: string;
  centerName: string;
  centerLocation: string;
  inchargeName: string;
  candidateId: string;
  candidateName: string;
  batchId: BatchId;
  isoDate: string;
  status: AttendanceStatus | 'UNMARKED';
  locked: boolean;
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
  const [allCentersMode, setAllCentersMode] = useState(false);
  const [centerFilter, setCenterFilter] = useState<string>('ALL');
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [lockFilter, setLockFilter] = useState<LockFilter>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [bundles, setBundles] = useState<CenterReportBundle[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);

  useEffect(() => {
    const needsAllCenters = allCentersMode || centerFilter !== 'ALL';
    if (!needsAllCenters || centers.length === 0) return;

    let active = true;
    setLoadingAll(true);
    loadAllCentersRegistersFromCloud(centers)
      .then((res) => {
        if (active) setBundles(res);
      })
      .finally(() => {
        if (active) setLoadingAll(false);
      });

    return () => {
      active = false;
    };
  }, [allCentersMode, centerFilter, centers, attendance, batchLocks]);

  const monthDates = useMemo(() => {
    const days = getMonthWorkingDays(year, selectedMonth) as Array<Date | string>;
    return days.map((d) => (typeof d === 'string' ? d : toIsoDate(d)));
  }, [year, selectedMonth]);

  const sourceBundles: CenterReportBundle[] = useMemo(() => {
    const activeCenter =
      centers.find((c) => c.id === activeCenterId) ?? {
        id: activeCenterId,
        name: settings.orgName,
        location: 'Tamil Nadu',
        address: '',
        inchargeName: settings.trainerName,
        createdAt: ''
      };

    const currentBundle: CenterReportBundle = {
      center: activeCenter,
      data: {
        settings,
        batches,
        candidates,
        attendance,
        batchLocks,
        synced: true
      }
    };

    if (!allCentersMode && centerFilter === 'ALL') {
      return [currentBundle];
    }

    if (bundles.length === 0) return [currentBundle];

    return bundles.map((b) =>
      b.center.id === activeCenterId ? currentBundle : b
    );
  }, [
    allCentersMode,
    centerFilter,
    centers,
    activeCenterId,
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
      if (centerFilter !== 'ALL' && b.center.id !== centerFilter) return;
      b.data.batches.forEach((batch) => map.set(batch.id, batch.label || batch.name));
    });
    return Array.from(map.entries());
  }, [sourceBundles, centerFilter]);

  const rows: FlatReportRow[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const out: FlatReportRow[] = [];

    sourceBundles.forEach(({ center, data }) => {
      if (centerFilter !== 'ALL' && center.id !== centerFilter) return;

      const attendanceDates = Object.keys(data.attendance)
        .map((k) => k.split('|')[1])
        .filter((d): d is string => Boolean(d));

      const allCandidateDates = Array.from(new Set([...monthDates, ...attendanceDates]));

      const datesToScan =
        fromDate || toDate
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
        if (batchFilter !== 'ALL' && cand.batch !== batchFilter) return;
        if (
          q &&
          !cand.name.toLowerCase().includes(q) &&
          !center.name.toLowerCase().includes(q) &&
          !(center.inchargeName || '').toLowerCase().includes(q)
        ) {
          return;
        }

        datesToScan.forEach((isoDate) => {
          const raw = data.attendance[makeKey(cand.id, isoDate)];
          const status: AttendanceStatus | 'UNMARKED' = raw || 'UNMARKED';
          const locked = Boolean(data.batchLocks[`${cand.batch}|${isoDate}`]);

          if (statusFilter !== 'ALL' && status !== statusFilter) return;
          if (lockFilter === 'LOCKED' && !locked) return;
          if (lockFilter === 'UNLOCKED' && locked) return;

          out.push({
            centerId: center.id,
            centerName: center.name,
            centerLocation: center.location,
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
    centerFilter,
    batchFilter,
    statusFilter,
    lockFilter,
    fromDate,
    toDate,
    monthDates,
    year,
    selectedMonth,
    searchQuery
  ]);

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

    return { total: rows.length, p, a, l, u, lockedCount };
  }, [rows]);

  const resetFilters = () => {
    setAllCentersMode(false);
    setCenterFilter('ALL');
    setBatchFilter('ALL');
    setStatusFilter('ALL');
    setLockFilter('ALL');
    setFromDate('');
    setToDate('');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Center',
      'Location',
      'Incharge',
      'Batch',
      'Candidate',
      'Status',
      'Locked'
    ];
    const lines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.isoDate,
          r.centerName,
          r.centerLocation,
          r.inchargeName,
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
    link.download = `attendance-report-${year}-${selectedMonth + 1}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleShareReport = async () => {
    const title = `Attendance Report - ${MONTH_NAMES[selectedMonth]} ${year}`;
    const text = [
      title,
      `Center: ${centerFilter === 'ALL' ? (allCentersMode ? 'All Centers' : settings.orgName) : centerFilter}`,
      `Batch: ${batchFilter}`,
      `Total Rows: ${summary.total} | Present: ${summary.p} | Absent: ${summary.a} | Leave: ${summary.l} | Locked: ${summary.lockedCount}`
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
      window.alert('Report summary copied! You can paste and share it on WhatsApp or email.');
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BarChart3 className="w-5 h-5 text-teal-600" />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Attendance Reports &amp; Multi-Center Filters
            </h2>
            <p className="text-xs text-slate-500">
              {allCentersMode || centerFilter !== 'ALL'
                ? 'Cross-center report mode'
                : `Active center: ${settings.orgName}`}{' '}
              &middot; {MONTH_NAMES[selectedMonth]} {year}
            </p>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !allCentersMode;
              setAllCentersMode(next);
              if (next) setCenterFilter('ALL');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border ${
              allCentersMode
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Building2 className="w-4 h-4" />
            {allCentersMode ? 'All Centers: ON' : 'All Centers'}
          </button>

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

      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Filter className="w-3.5 h-3.5 text-teal-600" />
            Filters
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={centerFilter}
            onChange={(e) => {
              setCenterFilter(e.target.value);
              if (e.target.value !== 'ALL') setAllCentersMode(true);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Centers</option>
            {centers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.location})
              </option>
            ))}
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Batches</option>
            {availableBatches.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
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

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search trainee / center / incharge..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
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
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-[11px] text-slate-600">Locked Entries</p>
          <p className="text-lg font-extrabold text-slate-900">{summary.lockedCount}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loadingAll ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading all centers from Firestore...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Center</th>
                  <th className="px-3 py-2.5">Incharge</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-3 py-2.5">Trainee</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Lock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  rows.slice(0, 500).map((r, idx) => (
                    <tr
                      key={`${r.centerId}-${r.candidateId}-${r.isoDate}-${idx}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-3 py-2 font-mono text-slate-700">{r.isoDate}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {r.centerName}{' '}
                        <span className="text-slate-400 font-normal">({r.centerLocation})</span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{r.inchargeName}</td>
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
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
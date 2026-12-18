import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, FileDown, FileSpreadsheet, FileText, Search, X } from 'lucide-react';
import { AttendanceMap, BatchId, BatchRecord, Candidate, OrganizationSettings, ReportPeriod } from '../types/attendance';
import { getDatesInRange, getMonthWeeks, getMonthWorkingDays, MONTH_NAMES, toIsoDate } from '../utils/dates';
import { aggregateTotals, buildReportRows } from '../utils/stats';
import { AnalyticsCharts } from '../components/AnalyticsCharts';
import { exportReportToExcel } from '../services/exportExcel';
import { exportReportToPdf } from '../services/exportPdf';
import { exportReportToWord } from '../services/exportWord';

interface ReportsPageProps {
  year: number;
  selectedMonth: number;
  setSelectedMonth: (m: number) => void;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  settings: OrganizationSettings;
}

const YEAR_OPTIONS = [2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032];

export const ReportsPage: React.FC<ReportsPageProps> = ({
  year, selectedMonth, setSelectedMonth, batches, candidates, attendance, settings
}) => {
  const todayIso = toIsoDate(new Date());
  const firstDayOfMonth = `${year}-${String(selectedMonth + 1).padStart(2, '0')}-01`;

  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [selectedYear, setSelectedYear] = useState<number>(year);
  const [batchFilter, setBatchFilter] = useState<BatchId | 'ALL'>('ALL');
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [customStartDate, setCustomStartDate] = useState<string>(firstDayOfMonth);
  const [customEndDate, setCustomEndDate] = useState<string>(todayIso);
  const [selectedWeekIdx, setSelectedWeekIdx] = useState<number>(0);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(candidates[0]?.id ?? '');
  const [candidateSearch, setCandidateSearch] = useState<string>('');
  const [tableSearch, setTableSearch] = useState<string>('');

  useEffect(() => {
    if (candidates.length > 0 && !candidates.some((c) => c.id === selectedCandidateId)) {
      setSelectedCandidateId(candidates[0].id);
    }
  }, [candidates, selectedCandidateId]);

  const searchedCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) => c.name.toLowerCase().includes(q) || c.batch.toLowerCase().includes(q)
    );
  }, [candidates, candidateSearch]);

  const weeks = useMemo(() => getMonthWeeks(selectedYear, selectedMonth), [selectedYear, selectedMonth]);

  const activeDates = useMemo(() => {
    if (period === 'daily') return [selectedDay];
    if (period === 'custom') return getDatesInRange(customStartDate, customEndDate);
    if (period === 'weekly') return weeks[selectedWeekIdx]?.dates ?? [];
    if (period === 'yearly') {
      const all: string[] = [];
      for (let m = 0; m < 12; m++) all.push(...getMonthWorkingDays(selectedYear, m));
      return all;
    }
    return getMonthWorkingDays(selectedYear, selectedMonth);
  }, [period, selectedDay, customStartDate, customEndDate, weeks, selectedWeekIdx, selectedYear, selectedMonth]);

  const filteredCandidates = useMemo(() => {
    let base = candidates;
    if (period === 'individual') {
      base = candidates.filter((c) => c.id === selectedCandidateId);
    } else if (batchFilter !== 'ALL') {
      base = candidates.filter((c) => c.batch === batchFilter);
    }
    const q = tableSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) => c.name.toLowerCase().includes(q) || c.batch.toLowerCase().includes(q)
    );
  }, [period, batchFilter, candidates, selectedCandidateId, tableSearch]);

  const rows = useMemo(
    () => buildReportRows(filteredCandidates, activeDates, attendance),
    [filteredCandidates, activeDates, attendance]
  );
  const totals = useMemo(() => aggregateTotals(rows), [rows]);

  const batchSummary = useMemo(() => {
    return batches.map((b) => {
      const members = candidates.filter((c) => c.batch === b.id);
      const bRows = buildReportRows(members, activeDates, attendance);
      const bTotals = aggregateTotals(bRows);
      return { batch: b, count: members.length, totals: bTotals };
    });
  }, [batches, candidates, activeDates, attendance]);

  const reportTitle =
    period === 'daily'
      ? `Day-Wise Report – ${selectedDay}`
      : period === 'custom'
      ? `Custom Range Report – ${customStartDate} to ${customEndDate}`
      : period === 'weekly'
      ? `Week-Wise Report – ${MONTH_NAMES[selectedMonth]} ${selectedYear} (${weeks[selectedWeekIdx]?.label ?? ''})`
      : period === 'monthly'
      ? `Month-Wise Report – ${MONTH_NAMES[selectedMonth]} ${selectedYear}`
      : period === 'yearly'
      ? `Year-Wise Report – ${selectedYear}`
      : period === 'batch'
      ? `Batch-Wise Report – ${MONTH_NAMES[selectedMonth]} ${selectedYear}`
      : `Individual Report – ${filteredCandidates[0]?.name ?? ''} (${MONTH_NAMES[selectedMonth]} ${selectedYear})`;

  const batchLabel = batchFilter === 'ALL' ? 'All Batches' : `${batchFilter} Batch`;

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        {/* Quick Report Type Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <CalendarDays className="w-4 h-4 text-teal-700 shrink-0" />
          {[
            { id: 'daily', label: 'Day Wise' },
            { id: 'weekly', label: 'Week Wise' },
            { id: 'monthly', label: 'Month Wise' },
            { id: 'yearly', label: 'Year Wise' },
            { id: 'batch', label: 'Batch Wise' },
            { id: 'individual', label: 'Individual' },
            { id: 'custom', label: 'Custom Range' }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriod(item.id as ReportPeriod)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
                period === item.id
                  ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Report Type</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="daily">Day Wise</option>
              <option value="weekly">Week Wise</option>
              <option value="monthly">Month Wise</option>
              <option value="yearly">Year Wise</option>
              <option value="batch">Batch Wise</option>
              <option value="individual">Individual Candidate</option>
              <option value="custom">Custom Date Range</option>
            </select>
          </div>

          {period !== 'daily' && period !== 'custom' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Year</label>
              <select
                value={selectedYear}
                onChange={(e) => { setSelectedYear(Number(e.target.value)); setSelectedWeekIdx(0); }}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          )}

          {period === 'daily' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
              <input
                type="date"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              />
            </div>
          )}

          {period === 'custom' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                />
              </div>
            </>
          )}

          {(period === 'weekly' || period === 'monthly' || period === 'batch' || period === 'individual') && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Month</label>
              <select
                value={selectedMonth}
                onChange={(e) => { setSelectedMonth(Number(e.target.value)); setSelectedWeekIdx(0); }}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                {MONTH_NAMES.map((m, idx) => <option key={m} value={idx}>{m} {selectedYear}</option>)}
              </select>
            </div>
          )}

          {period === 'weekly' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Week</label>
              <select
                value={selectedWeekIdx}
                onChange={(e) => setSelectedWeekIdx(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                {weeks.map((w, idx) => <option key={w.label} value={idx}>{w.label}</option>)}
              </select>
            </div>
          )}

          {period === 'individual' ? (
            <div className="sm:col-span-2 lg:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">Search &amp; Select Candidate</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={candidateSearch}
                    onChange={(e) => setCandidateSearch(e.target.value)}
                    placeholder="Search name or batch..."
                    className="w-full border border-slate-300 rounded-xl pl-9 pr-8 py-2 text-sm bg-white"
                  />
                  {candidateSearch && (
                    <button
                      type="button"
                      onClick={() => setCandidateSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Clear candidate search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <select
                  value={selectedCandidateId}
                  onChange={(e) => setSelectedCandidateId(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  {searchedCandidates.length === 0 ? (
                    <option value="">No matching candidate</option>
                  ) : (
                    searchedCandidates.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.batch})</option>
                    ))
                  )}
                </select>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Batch</label>
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value as BatchId | 'ALL')}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                <option value="ALL">All Batches</option>
                {batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
              </select>
            </div>
          )}
        </div>

        {/* Export Buttons + Live Table Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportReportToExcel(reportTitle, batchLabel, activeDates, rows, attendance, settings, period !== 'yearly')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => exportReportToPdf(reportTitle, batchLabel, rows, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
            >
              <FileDown className="w-4 h-4" /> PDF (.pdf)
            </button>
            <button
              type="button"
              onClick={() => exportReportToWord(reportTitle, batchLabel, rows, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slatebrand-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <FileText className="w-4 h-4" /> Word (.docx)
            </button>
          </div>

          {period !== 'individual' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Filter candidate list..."
                className="w-full border border-slate-300 rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 focus:bg-white"
              />
              {tableSearch && (
                <button
                  type="button"
                  onClick={() => setTableSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Clear filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border-l-4 border-teal-600 rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-slate-500">Present</p>
          <p className="text-2xl font-extrabold text-teal-800">{totals.present}</p>
        </div>
        <div className="bg-white border-l-4 border-rose-500 rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-slate-500">Absent</p>
          <p className="text-2xl font-extrabold text-rose-700">{totals.absent}</p>
        </div>
        <div className="bg-white border-l-4 border-amber-500 rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-slate-500">Leave</p>
          <p className="text-2xl font-extrabold text-amber-700">{totals.leave}</p>
        </div>
        <div className="bg-white border-l-4 border-slatebrand-900 rounded-2xl p-4 shadow-sm">
          <p className="text-xs text-slate-500">Attendance %</p>
          <p className="text-2xl font-extrabold text-slatebrand-900">{totals.percentage}%</p>
        </div>
      </div>

      {/* Batch-Wise Summary Cards */}
      {period === 'batch' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {batchSummary.map(({ batch, count, totals: bt }) => (
            <div key={batch.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm">{batch.label}</h3>
                <span className="text-xs font-bold text-teal-700">{bt.percentage}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                <div className="bg-slate-50 rounded-lg p-1.5">Total<br /><strong>{count}</strong></div>
                <div className="bg-teal-50 text-teal-900 rounded-lg p-1.5">P<br /><strong>{bt.present}</strong></div>
                <div className="bg-rose-50 text-rose-800 rounded-lg p-1.5">A<br /><strong>{bt.absent}</strong></div>
                <div className="bg-amber-50 text-amber-900 rounded-lg p-1.5">L<br /><strong>{bt.leave}</strong></div>
              </div>
            </div>
          ))}
        </div>
      )}

      <AnalyticsCharts rows={rows} />

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slatebrand-900 text-white text-xs">
            <tr>
              <th className="px-3 py-2.5 text-left">#</th>
              <th className="px-3 py-2.5 text-left">Trainee</th>
              <th className="px-3 py-2.5 text-left">Batch</th>
              <th className="px-3 py-2.5 text-center">Present</th>
              <th className="px-3 py-2.5 text-center">Absent</th>
              <th className="px-3 py-2.5 text-center">Leave</th>
              <th className="px-3 py-2.5 text-center">Days</th>
              <th className="px-3 py-2.5 text-center">Att. %</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-400">
                  No candidate records match the selected filter.
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={r.candidate.id} className="border-t border-slate-100 even:bg-slate-50">
                  <td className="px-3 py-2">{i + 1}</td>
                  <td className="px-3 py-2 font-semibold">{r.candidate.name}</td>
                  <td className="px-3 py-2 text-slate-600">{r.candidate.batch}</td>
                  <td className="px-3 py-2 text-center font-bold text-teal-700">{r.stats.present}</td>
                  <td className="px-3 py-2 text-center font-bold text-rose-700">{r.stats.absent}</td>
                  <td className="px-3 py-2 text-center font-bold text-amber-700">{r.stats.leave}</td>
                  <td className="px-3 py-2 text-center">{r.stats.totalWorkingDays}</td>
                  <td className="px-3 py-2 text-center font-extrabold">{r.stats.percentage}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

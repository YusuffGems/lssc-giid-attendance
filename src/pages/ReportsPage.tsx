import React, { useMemo, useState } from 'react';
import { BarChart3, Calendar, FileDown, Users } from 'lucide-react';
import {
  AttendanceMap,
  BatchId,
  BatchRecord,
  Candidate,
  OrganizationSettings,
} from '../types/attendance';
import { MONTH_NAMES, toIsoDate } from '../utils/dates';
import { makeKey } from '../utils/stats';
import { exportAttendancePdf, PdfReportType } from '../utils/pdfExport';

interface ReportsPageProps {
  year: number;
  selectedMonth: number;
  setSelectedMonth: (month: number) => void;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  settings: OrganizationSettings;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  year,
  selectedMonth,
  setSelectedMonth,
  batches,
  candidates,
  attendance,
  settings,
}) => {
  const [selectedBatch, setSelectedBatch] = useState<BatchId | 'ALL'>('ALL');
  const [reportDate, setReportDate] = useState<string>(() => toIsoDate(new Date()));

  const visibleCandidates = useMemo(() => {
    if (selectedBatch === 'ALL') return candidates;
    return candidates.filter((c) => c.batch === selectedBatch);
  }, [candidates, selectedBatch]);

  const overallSummary = useMemo(() => {
    const prefix = `${year}-${String(selectedMonth + 1).padStart(2, '0')}-`;
    const allowedIds = new Set(visibleCandidates.map((c) => c.id));
    let present = 0;
    let absent = 0;
    let leave = 0;

    Object.entries(attendance).forEach(([key, status]) => {
      const [candidateId, dateStr] = key.split('|');
      if (!allowedIds.has(candidateId)) return;
      if (!dateStr || !dateStr.startsWith(prefix)) return;
      if (status === 'P') present += 1;
      else if (status === 'A') absent += 1;
      else if (status === 'L') leave += 1;
    });

    return {
      totalCandidates: visibleCandidates.length,
      present,
      absent,
      leave,
    };
  }, [attendance, selectedMonth, visibleCandidates, year]);

  const handleExportPdf = (reportType: PdfReportType) => {
    exportAttendancePdf({
      reportType,
      settings,
      batches,
      candidates,
      attendance,
      year,
      month: selectedMonth,
      dateIso: reportDate,
      selectedBatch: reportType === 'full' ? 'ALL' : selectedBatch,
    });
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Reports &amp; PDF Exports</h2>
              <p className="text-xs text-slate-500">
                Every PDF includes Overall Candidate Present, Absent, and Leave totals in the header.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExportPdf('daily')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              <FileDown className="w-4 h-4" /> Daily PDF
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf('monthly')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
            >
              <FileDown className="w-4 h-4" /> Monthly PDF
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf('batch')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
            >
              <FileDown className="w-4 h-4" /> Batch PDF
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf('full')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
            >
              <FileDown className="w-4 h-4" /> Full Report PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name} {year}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Batch Filter</label>
            <select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value as BatchId | 'ALL')}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="ALL">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label || b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Daily Report Date</label>
            <div className="relative">
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
              <Users className="w-3.5 h-3.5" /> OVERALL CANDIDATES
            </div>
            <p className="text-xl font-extrabold text-slate-900 mt-1">{overallSummary.totalCandidates}</p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3">
            <p className="text-[11px] font-bold text-teal-800">OVERALL PRESENT (P)</p>
            <p className="text-xl font-extrabold text-teal-900 mt-1">{overallSummary.present}</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
            <p className="text-[11px] font-bold text-rose-800">OVERALL ABSENT (A)</p>
            <p className="text-xl font-extrabold text-rose-900 mt-1">{overallSummary.absent}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-[11px] font-bold text-amber-800">OVERALL LEAVE (L)</p>
            <p className="text-xl font-extrabold text-amber-900 mt-1">{overallSummary.leave}</p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="font-bold text-slate-800 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-teal-700" />
            {MONTH_NAMES[selectedMonth]} {year} Summary ({visibleCandidates.length} trainees)
          </span>
          <span>Date: {reportDate}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-900 text-white text-xs">
              <tr>
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Candidate</th>
                <th className="py-2.5 px-3">Batch</th>
                <th className="py-2.5 px-3 text-center">Today ({reportDate})</th>
                <th className="py-2.5 px-3 text-center">Present</th>
                <th className="py-2.5 px-3 text-center">Absent</th>
                <th className="py-2.5 px-3 text-center">Leave</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleCandidates.map((cand, idx) => {
                const monthPrefix = `${year}-${String(selectedMonth + 1).padStart(2, '0')}-`;
                let p = 0;
                let a = 0;
                let l = 0;
                Object.entries(attendance).forEach(([key, status]) => {
                  if (!key.startsWith(`${cand.id}|`)) return;
                  const datePart = key.split('|')[1];
                  if (!datePart || !datePart.startsWith(monthPrefix)) return;
                  if (status === 'P') p += 1;
                  else if (status === 'A') a += 1;
                  else if (status === 'L') l += 1;
                });
                const todayStatus = attendance[makeKey(cand.id, reportDate)] || '-';

                return (
                  <tr key={cand.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{cand.name}</td>
                    <td className="py-2 px-3 text-slate-600">{cand.batch}</td>
                    <td className="py-2 px-3 text-center font-bold">{todayStatus}</td>
                    <td className="py-2 px-3 text-center font-bold text-teal-700">{p}</td>
                    <td className="py-2 px-3 text-center font-bold text-rose-700">{a}</td>
                    <td className="py-2 px-3 text-center font-bold text-amber-700">{l}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
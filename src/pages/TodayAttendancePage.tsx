import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCheck, Clock, Lock, Send, ShieldCheck, X } from 'lucide-react';
import { AttendanceMap, AttendanceStatus, BatchId, BatchLockMap, Candidate } from '../types/attendance';
import { BatchRecord } from '../types/attendance';
import { toIsoDate } from '../utils/dates';
import { makeKey } from '../utils/stats';

interface TodayAttendancePageProps {
  batches: BatchRecord[];
  selectedBatch: BatchId;
  setSelectedBatch: (b: BatchId) => void;
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
  onSetDraftStatus: (candidateId: string, isoDate: string, status: AttendanceStatus) => void;
  onMarkAllPresentToday: (isoDate: string) => void;
  onSubmitAndLockBatch: (batch: BatchId, isoDate: string, counts: { present: number; absent: number; leave: number }) => void;
}

export const TodayAttendancePage: React.FC<TodayAttendancePageProps> = ({
  batches,
  selectedBatch,
  setSelectedBatch,
  candidates,
  attendance,
  batchLocks,
  onSetDraftStatus,
  onMarkAllPresentToday,
  onSubmitAndLockBatch
}) => {
  const todayIso = toIsoDate(new Date());
  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const [showLockConfirm, setShowLockConfirm] = useState(false);

  const lockKey = `${selectedBatch}|${todayIso}`;
  const lockInfo = batchLocks[lockKey];
  const isBatchLocked = Boolean(lockInfo);

  const batchCandidates = useMemo(
    () => candidates.filter((c) => c.batch === selectedBatch),
    [candidates, selectedBatch]
  );

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    let pending = 0;
    batchCandidates.forEach((c) => {
      const s = attendance[makeKey(c.id, todayIso)] ?? '';
      if (s === 'P') present++;
      else if (s === 'A') absent++;
      else if (s === 'L') leave++;
      else pending++;
    });
    return { present, absent, leave, pending };
  }, [batchCandidates, attendance, todayIso]);

  const canSubmit = !isBatchLocked && batchCandidates.length > 0 && counts.pending === 0;

  return (
    <section className="space-y-4">
      {/* Dark Slate Hero Banner */}
      <div className="bg-slatebrand-900 text-white rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <CalendarDays className="w-4 h-4" />
            <span>Today&apos;s Attendance</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold">{todayDisplay}</h2>
          <p className="text-xs text-slate-300 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span>Mark all trainees in a batch, then click Submit &amp; Lock. Once locked, it cannot be reopened.</span>
          </p>
        </div>

        <button
          type="button"
          disabled={isBatchLocked}
          onClick={() => !isBatchLocked && onMarkAllPresentToday(todayIso)}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-colors shrink-0 ${
            isBatchLocked
              ? 'bg-slate-700 text-slate-300 cursor-not-allowed'
              : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
          }`}
        >
          {isBatchLocked ? <Lock className="w-4 h-4" /> : <CheckCheck className="w-4 h-4" />}
          {isBatchLocked ? 'Batch Locked' : 'Mark All Present'}
        </button>
      </div>

      {/* Batch Switcher Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {batches.map((b) => {
          const active = selectedBatch === b.id;
          const locked = Boolean(batchLocks[`${b.id}|${todayIso}`]);
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBatch(b.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-colors border ${
                active
                  ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {locked && <Lock className="w-3.5 h-3.5 text-amber-300" />}
              <span>{b.label}</span>
            </button>
          );
        })}
      </div>

      {/* Locked Banner */}
      {isBatchLocked && lockInfo && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-3.5 flex items-center gap-3 text-xs sm:text-sm font-semibold">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <span>
            {selectedBatch} Batch is submitted and permanently locked for today ({new Date(lockInfo.lockedAt).toLocaleTimeString('en-IN')}).
            Only Admin can view lock status.
          </span>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200 text-center shadow-sm">
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Present</p>
          <p className="text-2xl font-extrabold text-teal-700 mt-0.5">{counts.present}</p>
        </div>
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200 text-center shadow-sm">
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Absent</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-0.5">{counts.absent}</p>
        </div>
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200 text-center shadow-sm">
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Leave</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-0.5">{counts.leave}</p>
        </div>
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200 text-center shadow-sm">
          <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Pending</p>
          <p className="text-2xl font-extrabold text-slate-500 mt-0.5">{counts.pending}</p>
        </div>
      </div>

      {/* Responsive Trainee Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {batchCandidates.map((c, idx) => {
          const status = attendance[makeKey(c.id, todayIso)] ?? '';
          return (
            <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-slatebrand-900 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-sm truncate">{c.name}</p>
                    <p className="text-[11px] text-slate-500">{c.batch} Batch</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                    status === 'P'
                      ? 'bg-teal-100 text-teal-900'
                      : status === 'A'
                      ? 'bg-rose-100 text-rose-800'
                      : status === 'L'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isBatchLocked && <Lock className="w-3 h-3" />}
                  {status === 'P' ? 'Present' : status === 'A' ? 'Absent' : status === 'L' ? 'Leave' : 'Pending'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isBatchLocked}
                  onClick={() => !isBatchLocked && onSetDraftStatus(c.id, todayIso, 'P')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    status === 'P'
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-teal-50'
                  } ${isBatchLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  <Check className="w-4 h-4" /> Present
                </button>
                <button
                  type="button"
                  disabled={isBatchLocked}
                  onClick={() => !isBatchLocked && onSetDraftStatus(c.id, todayIso, 'A')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    status === 'A'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50'
                  } ${isBatchLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  <X className="w-4 h-4" /> Absent
                </button>
                <button
                  type="button"
                  disabled={isBatchLocked}
                  onClick={() => !isBatchLocked && onSetDraftStatus(c.id, todayIso, 'L')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    status === 'L'
                      ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50'
                  } ${isBatchLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  <Clock className="w-4 h-4" /> Leave
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Submit & Lock Bar */}
      {!isBatchLocked && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-600">
            {counts.pending > 0 ? (
              <span>Please mark all <strong>{counts.pending}</strong> remaining pending trainee(s) before submitting.</span>
            ) : (
              <span className="text-teal-800 font-semibold">All trainees in {selectedBatch} Batch are marked. Ready to submit &amp; lock.</span>
            )}
          </div>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => setShowLockConfirm(true)}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-colors shrink-0 ${
              canSubmit
                ? 'bg-slatebrand-900 hover:bg-slate-800 text-white shadow-sm'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Send className="w-4 h-4" />
            Submit &amp; Lock {selectedBatch}
          </button>
        </div>
      )}

      {/* Confirmation Modal */}
      {showLockConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-sm w-full shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-slatebrand-900">
              <Lock className="w-5 h-5 text-amber-600" />
              <h3 className="text-base font-extrabold">Confirm Submit &amp; Lock</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              You are locking <strong>{selectedBatch} Batch</strong> for <strong>{todayIso}</strong>:<br />
              Present: <strong>{counts.present}</strong> &middot; Absent: <strong>{counts.absent}</strong> &middot; Leave: <strong>{counts.leave}</strong>.<br /><br />
              Once locked, this batch <strong>cannot be opened or changed again</strong>.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowLockConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onSubmitAndLockBatch(selectedBatch, todayIso, {
                    present: counts.present,
                    absent: counts.absent,
                    leave: counts.leave
                  });
                  setShowLockConfirm(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
              >
                Yes, Lock Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

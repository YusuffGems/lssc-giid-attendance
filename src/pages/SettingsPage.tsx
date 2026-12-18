
import React, { useMemo, useState } from 'react';
import { AlertTriangle, Database, Download, Trash2, Upload, X } from 'lucide-react';
import {
  AttendanceMap,
  BatchLockMap,
  BatchRecord,
  Candidate,
  OrganizationSettings
} from '../types/attendance';
import type { ClearAttendanceRange } from '../App';

interface SettingsPageProps {
  settings: OrganizationSettings;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
  onChange: (next: OrganizationSettings) => void;
  onClearAttendance: (range?: ClearAttendanceRange) => void;
}

const FIRESTORE_DOC_LIMIT_BYTES = 1048576;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  batches,
  candidates,
  attendance,
  batchLocks,
  onChange,
  onClearAttendance
}) => {
  const [clearFromDate, setClearFromDate] = useState<string>('');
  const [clearToDate, setClearToDate] = useState<string>('');
  const [showClearConfirm, setShowClearConfirm] = useState<'none' | 'range' | 'all'>('none');

  const storageStats = useMemo(() => {
    const payload = { settings, batches, candidates, attendance, batchLocks };
    const jsonString = JSON.stringify(payload);
    const bytes = new Blob([jsonString]).size;
    const percentOfDoc = Math.min(100, Number(((bytes / FIRESTORE_DOC_LIMIT_BYTES) * 100).toFixed(2)));
    const remainingBytes = Math.max(0, FIRESTORE_DOC_LIMIT_BYTES - bytes);
    const totalMarks = Object.keys(attendance).length;
    const totalLocks = Object.keys(batchLocks).length;
    return { bytes, percentOfDoc, remainingBytes, totalMarks, totalLocks };
  }, [settings, batches, candidates, attendance, batchLocks]);

  const isWarning = storageStats.percentOfDoc >= 60 && storageStats.percentOfDoc < 80;
  const isDanger = storageStats.percentOfDoc >= 80;

  const hasValidRange =
    Boolean(clearFromDate || clearToDate) &&
    !(clearFromDate && clearToDate && clearFromDate > clearToDate);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Please upload a logo smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onChange({ ...settings, logoDataUrl: String(reader.result) });
    reader.readAsDataURL(file);
  };

  const handleExportFullBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'LSSC-GIID Digital Attendance',
      settings,
      batches,
      candidates,
      attendance,
      batchLocks
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LSSC_GIID_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Firebase Storage &amp; Backup</h2>
              <p className="text-xs text-slate-500">
                Tracks your live Firestore document (
                <code className="text-[11px] bg-slate-100 px-1 rounded">lssc_attendance/register_live</code>) against
                the 1 MB document limit.
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
              isDanger
                ? 'bg-rose-100 text-rose-800'
                : isWarning
                ? 'bg-amber-100 text-amber-900'
                : 'bg-teal-100 text-teal-900'
            }`}
          >
            {storageStats.percentOfDoc}% Used
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                isDanger ? 'bg-rose-600' : isWarning ? 'bg-amber-500' : 'bg-teal-600'
              }`}
              style={{ width: `${Math.max(storageStats.percentOfDoc, 1)}%` }}
            />
          </div>
          <div className="flex flex-wrap justify-between text-xs text-slate-600">
            <span>
              Used: <strong>{formatBytes(storageStats.bytes)}</strong> ({storageStats.totalMarks} marks,{' '}
              {storageStats.totalLocks} locks)
            </span>
            <span>
              Remaining: <strong>{formatBytes(storageStats.remainingBytes)}</strong> of 1.00 MB
            </span>
          </div>
        </div>

        {(isWarning || isDanger) && (
          <div
            className={`rounded-xl p-3 flex items-center gap-2.5 text-xs font-semibold border ${
              isDanger
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Storage is getting full. Export a full backup first, then clear a date range of attendance records to
              free up space.
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleExportFullBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
          >
            <Download className="w-4 h-4" /> Export Full Backup (.json)
          </button>
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-3">
          <p className="text-xs font-bold text-slate-800">
            Clear Attendance by Custom Date Range (keeps Batches, Trainees &amp; Settings)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Date</label>
              <input
                type="date"
                value={clearFromDate}
                onChange={(e) => setClearFromDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Date</label>
              <input
                type="date"
                value={clearToDate}
                onChange={(e) => setClearToDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>
          {clearFromDate && clearToDate && clearFromDate > clearToDate && (
            <p className="text-[11px] font-semibold text-rose-600">From Date must be on or before To Date.</p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={!hasValidRange}
              onClick={() => setShowClearConfirm('range')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 text-slate-950 text-xs font-bold"
            >
              <Trash2 className="w-4 h-4" /> Clear Selected Dates
            </button>
            <button
              type="button"
              onClick={() => setShowClearConfirm('all')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
            >
              <Trash2 className="w-4 h-4" /> Clear All Attendance
            </button>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Organization Name, Address &amp; Logo</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Synced to Firebase Firestore (with local fallback) and used on exports.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Organization / Council Name</label>
            <input
              type="text"
              value={settings.orgName}
              onChange={(e) => onChange({ ...settings, orgName: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Institute Name</label>
            <input
              type="text"
              value={settings.instituteName}
              onChange={(e) => onChange({ ...settings, instituteName: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={settings.address}
              onChange={(e) => onChange({ ...settings, address: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Course Name</label>
            <input
              type="text"
              value={settings.courseName}
              onChange={(e) => onChange({ ...settings, courseName: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year</label>
            <input
              type="number"
              min={2024}
              max={2035}
              value={settings.year}
              onChange={(e) => onChange({ ...settings, year: Number(e.target.value) || 2027 })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Trainer Name</label>
            <input
              type="text"
              value={settings.trainerName}
              onChange={(e) => onChange({ ...settings, trainerName: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
            <input
              type="text"
              value={settings.trainerDesignation}
              onChange={(e) => onChange({ ...settings, trainerDesignation: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={settings.contactPhone}
              onChange={(e) => onChange({ ...settings, contactPhone: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={settings.contactEmail}
              onChange={(e) => onChange({ ...settings, contactEmail: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 pt-3 border-t border-slate-200">
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Organization Logo (PNG/JPG, max 2 MB)
            </label>
            <div className="flex items-center gap-4">
              {settings.logoDataUrl && (
                <div className="relative">
                  <img
                    src={settings.logoDataUrl}
                    alt="Logo"
                    className="w-16 h-16 object-contain border border-slate-200 rounded-xl p-1"
                  />
                  <button
                    type="button"
                    onClick={() => onChange({ ...settings, logoDataUrl: null })}
                    className="absolute -top-2 -right-2 bg-rose-600 text-white rounded-full p-0.5"
                    aria-label="Remove logo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700">
                <Upload className="w-4 h-4" />
                {settings.logoDataUrl ? 'Replace Logo' : 'Upload Logo'}
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      </section>

      {showClearConfirm !== 'none' && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-sm w-full shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-extrabold">Confirm Clear Attendance</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {showClearConfirm === 'all'
                ? 'This will permanently delete ALL attendance marks and lock records from Firebase & local cache. Your batches and trainees will stay safe.'
                : `This will permanently delete attendance marks and lock records from ${
                    clearFromDate || 'the start'
                  } to ${clearToDate || 'the end'}.`}{' '}
              Please make sure you clicked <strong>Export Full Backup (.json)</strong> first.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm('none')}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAttendance(
                    showClearConfirm === 'all' ? 'all' : { fromDate: clearFromDate, toDate: clearToDate }
                  );
                  setShowClearConfirm('none');
                  setClearFromDate('');
                  setClearToDate('');
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Yes, Clear Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
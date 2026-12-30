import React, { useState } from 'react';
import {
  Building2,
  Crosshair,
  Download,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  AttendanceMap,
  BatchLockMap,
  BatchRecord,
  Candidate,
  CenterRecord,
  OrganizationSettings
} from '../types/attendance';
import { ClearAttendanceRange } from '../App';
import { getCurrentGpsPosition } from '../utils/geo';
import { toIsoDate } from '../utils/dates';
import { FirebaseStorageCard } from '../components/FirebaseStorageCard';

interface SettingsPageProps {
  settings: OrganizationSettings;
  centers?: CenterRecord[];
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
  onChange: (next: OrganizationSettings) => void;
  onAddCenter?: (center: Omit<CenterRecord, 'id' | 'createdAt'>) => void;
  onUpdateCenter?: (center: CenterRecord) => void;
  onClearAttendance: (range?: ClearAttendanceRange) => void;
}

interface CentersManagerProps {
  centers: CenterRecord[];
  onAddCenter: (center: Omit<CenterRecord, 'id' | 'createdAt'>) => void;
  onUpdateCenter: (center: CenterRecord) => void;
}

export const CentersManagerSection: React.FC<CentersManagerProps> = ({
  centers,
  onAddCenter,
  onUpdateCenter
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [inchargeName, setInchargeName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('100');
  const [gpsStatus, setGpsStatus] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setLocation('');
    setAddress('');
    setInchargeName('');
    setLatitude('');
    setLongitude('');
    setRadius('100');
    setGpsStatus('');
  };

  const startEdit = (c: CenterRecord) => {
    setEditingId(c.id);
    setName(c.name);
    setLocation(c.location);
    setAddress(c.address || '');
    setInchargeName(c.inchargeName || '');
    setLatitude(c.latitude !== undefined ? String(c.latitude) : '');
    setLongitude(c.longitude !== undefined ? String(c.longitude) : '');
    setRadius(String(c.geofenceRadiusMeters ?? 100));
    setGpsStatus('');
  };

  const handleUseCurrentGps = async () => {
    setGpsStatus('Fetching GPS...');
    try {
      const pos = await getCurrentGpsPosition();
      setLatitude(pos.latitude.toFixed(6));
      setLongitude(pos.longitude.toFixed(6));
      setGpsStatus(`Captured (accuracy ~${Math.round(pos.accuracy)}m)`);
    } catch (err) {
      setGpsStatus(err instanceof Error ? err.message : 'GPS failed');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const latNum = latitude.trim() ? Number(latitude) : undefined;
    const lngNum = longitude.trim() ? Number(longitude) : undefined;
    const radNum = Number(radius) > 0 ? Number(radius) : 100;

    if (editingId) {
      const existing = centers.find((c) => c.id === editingId);
      if (!existing) return;
      onUpdateCenter({
        ...existing,
        name: name.trim(),
        location: location.trim() || 'Tamil Nadu',
        address: address.trim() || location.trim(),
        inchargeName: inchargeName.trim() || 'Not Assigned',
        latitude: Number.isFinite(latNum) ? latNum : undefined,
        longitude: Number.isFinite(lngNum) ? lngNum : undefined,
        geofenceRadiusMeters: radNum
      });
    } else {
      onAddCenter({
        name: name.trim(),
        location: location.trim() || 'Tamil Nadu',
        address: address.trim() || location.trim(),
        inchargeName: inchargeName.trim() || 'Not Assigned',
        latitude: Number.isFinite(latNum) ? latNum : undefined,
        longitude: Number.isFinite(lngNum) ? lngNum : undefined,
        geofenceRadiusMeters: radNum
      });
    }
    resetForm();
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-teal-600" />
          <h2 className="text-base font-bold text-slate-900">
            Centers, Locations &amp; 100m Geofence
          </h2>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {centers.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-start justify-between gap-3"
          >
            <div className="min-w-0 text-xs space-y-1">
              <p className="font-bold text-slate-900 text-sm truncate">{c.name}</p>
              <p className="text-slate-600">Incharge: {c.inchargeName}</p>
              <p className="text-slate-600">{c.address || c.location}</p>
              <p className="text-[11px] font-medium text-teal-700">
                {c.latitude !== undefined && c.longitude !== undefined
                  ? `GPS: ${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)} · Radius: ${
                      c.geofenceRadiusMeters ?? 100
                    }m`
                  : 'GPS not set yet — click Edit to add Latitude/Longitude'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => startEdit(c)}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-slate-900">
            {editingId ? 'Edit Center Details' : 'Add New Center'}
          </p>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            placeholder="Center Name (e.g., GIID Tambaram)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Incharge Name (e.g., Moghanna Priya)"
            value={inchargeName}
            onChange={(e) => setInchargeName(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="City / Location (e.g., Trichy)"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Full Center Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="any"
            placeholder="Latitude (e.g., 12.924900)"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="any"
            placeholder="Longitude (e.g., 80.100000)"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="number"
            min="10"
            max="5000"
            placeholder="Allowed Radius (meters)"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleUseCurrentGps}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 text-xs font-semibold"
          >
            <Crosshair className="w-4 h-4" />
            Use Current Device GPS
          </button>
        </div>

        {gpsStatus && <p className="text-xs font-medium text-teal-800">{gpsStatus}</p>}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-sm font-semibold"
        >
          {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {editingId ? 'Save Center Changes' : 'Add Center'}
        </button>
      </form>
    </section>
  );
};

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  centers = [],
  batches,
  candidates,
  attendance,
  batchLocks,
  onChange,
  onAddCenter,
  onUpdateCenter,
  onClearAttendance
}) => {
  const [clearMode, setClearMode] = useState<'all' | 'range'>('range');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ ...settings, logoDataUrl: reader.result });
        setStatusMessage('Organization logo updated.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportJson = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      settings,
      centers,
      batches,
      candidates,
      attendance,
      batchLocks
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lssc-giid-backup-${toIsoDate(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage('JSON backup downloaded.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.settings) {
          onChange({ ...settings, ...parsed.settings });
        }
        setStatusMessage('Backup settings loaded. Review before overwriting live data.');
      } catch {
        setStatusMessage('Invalid JSON backup file.');
      }
    };
    reader.readAsText(file);
  };

  const handleClearSubmit = () => {
    if (clearMode === 'all') {
      const confirmed = window.confirm(
        'Clear ALL attendance records and batch locks for this center? This cannot be undone.'
      );
      if (!confirmed) return;
      onClearAttendance('all');
      setStatusMessage('All attendance records and locks cleared for this center.');
      return;
    }

    if (!fromDate && !toDate) {
      setStatusMessage('Select a From Date or To Date first.');
      return;
    }

    onClearAttendance({ fromDate, toDate });
    setStatusMessage(`Cleared attendance from ${fromDate || 'start'} to ${toDate || 'end'}.`);
  };

  return (
    <div className="space-y-5">
      {statusMessage && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
          {statusMessage}
        </div>
      )}

      {centers.length > 0 && onAddCenter && onUpdateCenter && (
        <CentersManagerSection
          centers={centers}
          onAddCenter={onAddCenter}
          onUpdateCenter={onUpdateCenter}
        />
      )}

      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-teal-600" />
          <h2 className="text-base font-bold text-slate-900">Organization &amp; Register Details</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Organization Name
            </label>
            <input
              type="text"
              value={settings.orgName}
              onChange={(e) => onChange({ ...settings, orgName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Course Name</label>
            <input
              type="text"
              value={settings.courseName}
              onChange={(e) => onChange({ ...settings, courseName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Trainer / Incharge Name
            </label>
            <input
              type="text"
              value={settings.trainerName}
              onChange={(e) => onChange({ ...settings, trainerName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Phone</label>
            <input
              type="text"
              value={settings.contactPhone}
              onChange={(e) => onChange({ ...settings, contactPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="inline-flex items-center gap-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Upload Logo</span>
            <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
          </label>
          {settings.logoDataUrl && (
            <button
              type="button"
              onClick={() => onChange({ ...settings, logoDataUrl: '' })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Remove Logo
            </button>
          )}
        </div>
      </section>

      <FirebaseStorageCard projectId="lssc-giid-attendance" quotaGb={10} />

      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Backup &amp; Restore</h2>
        <p className="text-xs text-slate-500">
          Batches: {batches.length} &middot; Trainees: {candidates.length} &middot; Attendance entries:{' '}
          {Object.keys(attendance).length} &middot; Locked batches: {Object.keys(batchLocks).length}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            Export JSON Backup
          </button>
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 px-4 py-2 text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Import JSON Backup</span>
            <input
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </label>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-red-200 p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Trash2 className="w-5 h-5 text-red-600" />
          <h2 className="text-base font-bold text-red-900">Clear Attendance &amp; Locks</h2>
        </div>

        <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="clearMode"
              checked={clearMode === 'range'}
              onChange={() => setClearMode('range')}
            />
            Date Range
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="clearMode"
              checked={clearMode === 'all'}
              onChange={() => setClearMode('all')}
            />
            All Records
          </label>
        </div>

        {clearMode === 'range' && (
          <div className="grid gap-3 sm:grid-cols-2 max-w-md">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleClearSubmit}
          className="inline-flex items-center gap-2 rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-xs font-semibold"
        >
          <Trash2 className="w-4 h-4" />
          Clear Selected Attendance
        </button>
      </section>
    </div>
  );
};
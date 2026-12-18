import React from 'react';
import { Upload, X } from 'lucide-react';
import { OrganizationSettings } from '../types/attendance';

export const SettingsPage: React.FC<{ settings: OrganizationSettings; onChange: (next: OrganizationSettings) => void }> = ({ settings, onChange }) => {
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { alert('Please upload a logo smaller than 2 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => onChange({ ...settings, logoDataUrl: String(reader.result) });
    reader.readAsDataURL(file);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm max-w-3xl space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Organization Name, Address &amp; Logo</h2>
        <p className="text-xs text-slate-500 mt-0.5">Synced to Firebase Firestore (with local fallback) and used on exports.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Organization / Council Name</label>
          <input type="text" value={settings.orgName} onChange={(e) => onChange({ ...settings, orgName: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Institute Name</label>
          <input type="text" value={settings.instituteName} onChange={(e) => onChange({ ...settings, instituteName: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
          <input type="text" value={settings.address} onChange={(e) => onChange({ ...settings, address: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Course Name</label>
          <input type="text" value={settings.courseName} onChange={(e) => onChange({ ...settings, courseName: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year</label>
          <input type="number" min={2024} max={2035} value={settings.year} onChange={(e) => onChange({ ...settings, year: Number(e.target.value) || 2027 })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Trainer Name</label>
          <input type="text" value={settings.trainerName} onChange={(e) => onChange({ ...settings, trainerName: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
          <input type="text" value={settings.trainerDesignation} onChange={(e) => onChange({ ...settings, trainerDesignation: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
          <input type="text" value={settings.contactPhone} onChange={(e) => onChange({ ...settings, contactPhone: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
          <input type="email" value={settings.contactEmail} onChange={(e) => onChange({ ...settings, contactEmail: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-2 pt-3 border-t border-slate-200">
          <label className="block text-xs font-semibold text-slate-700 mb-2">Organization Logo (PNG/JPG, max 2 MB)</label>
          <div className="flex items-center gap-4">
            {settings.logoDataUrl && (
              <div className="relative">
                <img src={settings.logoDataUrl} alt="Logo" className="w-16 h-16 object-contain border border-slate-200 rounded-xl p-1" />
                <button type="button" onClick={() => onChange({ ...settings, logoDataUrl: null })} className="absolute -top-2 -right-2 bg-rose-600 text-white rounded-full p-0.5" aria-label="Remove logo"><X className="w-3.5 h-3.5" /></button>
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
  );
};

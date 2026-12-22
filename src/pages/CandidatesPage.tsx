import React, { useState } from 'react';
import { FolderPlus, Pencil, Trash2, UserPlus, Check, X } from 'lucide-react';
import { BatchId, BatchRecord, Candidate } from '../types/attendance';

interface CandidatesPageProps {
  batches: BatchRecord[];
  candidates: Candidate[];
  onAddBatch: (name: string, label: string) => void;
  onUpdateBatch: (id: string, name: string, label: string) => void;
  onDeleteBatch: (id: string) => void;
  onAddCandidate: (name: string, batch: BatchId, notes: string) => void;
  onUpdateCandidate: (id: string, name: string, batch: BatchId, notes: string) => void;
  onRemoveCandidate: (id: string) => void;
}

export const CandidatesPage: React.FC<CandidatesPageProps> = ({
  batches,
  candidates,
  onAddBatch,
  onUpdateBatch,
  onDeleteBatch,
  onAddCandidate,
  onUpdateCandidate,
  onRemoveCandidate
}) => {
  const [name, setName] = useState('');
  const [batch, setBatch] = useState<BatchId>(batches[0]?.id ?? 'Morning');
  const [notes, setNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editBatch, setEditBatch] = useState<BatchId>('Morning');
  const [editNotes, setEditNotes] = useState('');

  // Batch CRUD state
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchLabel, setNewBatchLabel] = useState('');
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [editBatchName, setEditBatchName] = useState('');
  const [editBatchLabel, setEditBatchLabel] = useState('');

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddCandidate(name.trim().toUpperCase(), batch, notes.trim());
    setName('');
    setNotes('');
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    const cleanName = newBatchName.trim();
    const cleanLabel = newBatchLabel.trim() || `${cleanName} Batch`;
    onAddBatch(cleanName, cleanLabel);
    setNewBatchName('');
    setNewBatchLabel('');
  };

  const startEditCandidate = (c: Candidate) => {
    setEditingId(c.id);
    setEditName(c.name);
    setEditBatch(c.batch);
    setEditNotes(c.notes ?? '');
  };

  const saveEditCandidate = (id: string) => {
    if (!editName.trim()) return;
    onUpdateCandidate(id, editName.trim().toUpperCase(), editBatch, editNotes.trim());
    setEditingId(null);
  };

  return (
    <section className="space-y-5">
      {/* Batch CRUD Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <FolderPlus className="w-4 h-4 text-teal-700" />
          <h2 className="text-sm font-extrabold text-slate-900">Batches (Add / Edit / Delete)</h2>
        </div>

        <form onSubmit={handleBatchSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Batch Key / Name</label>
            <input
              type="text"
              value={newBatchName}
              onChange={(e) => setNewBatchName(e.target.value)}
              placeholder="e.g. Evening"
              required
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Display Label</label>
            <input
              type="text"
              value={newBatchLabel}
              onChange={(e) => setNewBatchLabel(e.target.value)}
              placeholder="e.g. Evening Batch"
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slatebrand-900 text-white text-sm font-bold hover:bg-slate-800">
            <FolderPlus className="w-4 h-4" /> Add Batch
          </button>
        </form>

        <div className="flex flex-wrap gap-2 pt-1">
          {batches.map((b, idx) => (
            <div key={b.id} className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-slate-500">{idx + 1}.</span>
              {editingBatchId === b.id ? (
                <>
                  <input value={editBatchName} onChange={(e) => setEditBatchName(e.target.value)} className="border rounded px-1.5 py-0.5 w-24" />
                  <input value={editBatchLabel} onChange={(e) => setEditBatchLabel(e.target.value)} className="border rounded px-1.5 py-0.5 w-28" />
                  <button type="button" onClick={() => { onUpdateBatch(b.id, editBatchName.trim() || b.name, editBatchLabel.trim() || b.label); setEditingBatchId(null); }} className="text-teal-700"><Check className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setEditingBatchId(null)} className="text-slate-500"><X className="w-4 h-4" /></button>
                </>
              ) : (
                <>
                  <span className="font-bold text-slate-800">{b.label}</span>
                  <button type="button" onClick={() => { setEditingBatchId(b.id); setEditBatchName(b.name); setEditBatchLabel(b.label); }} className="text-slate-500 hover:text-teal-700" aria-label="Edit batch">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {batches.length > 1 && (
                    <button type="button" onClick={() => onDeleteBatch(b.id)} className="text-rose-600 hover:underline" aria-label="Delete batch">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Candidate Create Form */}
      <form onSubmit={handleAddSubmit} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Candidate Name</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. KARTHIK R" required className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Batch</label>
          <select value={batch} onChange={(e) => setBatch(e.target.value)} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white">
            {batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note" className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800">
          <UserPlus className="w-4 h-4" /> Add Trainee
        </button>
      </form>

      {/* Candidates CRUD Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slatebrand-900 text-white text-xs">
            <tr>
              <th className="px-3 py-2.5 text-left w-16">SL.NO</th>
              <th className="px-3 py-2.5 text-left">Name</th>
              <th className="px-3 py-2.5 text-left">Batch</th>
              <th className="px-3 py-2.5 text-left">Enrolled</th>
              <th className="px-3 py-2.5 text-left">Remarks</th>
              <th className="px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c, idx) => {
              const isEditing = editingId === c.id;
              return (
                <tr key={c.id} className="border-t border-slate-100 even:bg-slate-50">
                  <td className="px-3 py-2 font-mono font-semibold text-slate-600">{idx + 1}</td>
                  <td className="px-3 py-2 font-semibold">
                    {isEditing ? (
                      <input value={editName} onChange={(e) => setEditName(e.target.value)} className="border rounded-lg px-2 py-1 text-xs w-full" />
                    ) : c.name}
                  </td>
                  <td className="px-3 py-2">
                    {isEditing ? (
                      <select value={editBatch} onChange={(e) => setEditBatch(e.target.value)} className="border rounded-lg px-2 py-1 text-xs bg-white">
                        {batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                      </select>
                    ) : c.batch}
                  </td>
                  <td className="px-3 py-2 text-slate-500">{c.enrolledDate}</td>
                  <td className="px-3 py-2 text-slate-500">
                    {isEditing ? (
                      <input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="border rounded-lg px-2 py-1 text-xs w-full" />
                    ) : (c.notes || '—')}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap space-x-2">
                    {isEditing ? (
                      <>
                        <button type="button" onClick={() => saveEditCandidate(c.id)} className="inline-flex items-center gap-1 text-xs font-bold text-teal-700">
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => startEditCandidate(c)} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button type="button" onClick={() => onRemoveCandidate(c.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline">
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
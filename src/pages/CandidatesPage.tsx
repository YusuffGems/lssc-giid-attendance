import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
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

const PAGE_SIZE = 10;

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

  // Search & Pagination for Batches
  const [batchSearch, setBatchSearch] = useState('');
  const [batchPage, setBatchPage] = useState(1);

  // Search & Pagination for Trainees
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateBatchFilter, setCandidateBatchFilter] = useState<string>('ALL');
  const [candidatePage, setCandidatePage] = useState(1);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.label.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q)
    );
  }, [batches, batchSearch]);

  const batchTotalPages = Math.max(1, Math.ceil(filteredBatches.length / PAGE_SIZE));
  const safeBatchPage = Math.min(batchPage, batchTotalPages);
  const batchStart = (safeBatchPage - 1) * PAGE_SIZE;
  const paginatedBatches = filteredBatches.slice(batchStart, batchStart + PAGE_SIZE);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (candidateBatchFilter !== 'ALL' && c.batch !== candidateBatchFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.batch.toLowerCase().includes(q) ||
        (c.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [candidates, candidateSearch, candidateBatchFilter]);

  const candidateTotalPages = Math.max(1, Math.ceil(filteredCandidates.length / PAGE_SIZE));
  const safeCandidatePage = Math.min(candidatePage, candidateTotalPages);
  const candidateStart = (safeCandidatePage - 1) * PAGE_SIZE;
  const paginatedCandidates = filteredCandidates.slice(
    candidateStart,
    candidateStart + PAGE_SIZE
  );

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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Batches (Add / Edit / Delete) &middot; {filteredBatches.length} total
            </h2>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={batchSearch}
              onChange={(e) => {
                setBatchSearch(e.target.value);
                setBatchPage(1);
              }}
              placeholder="Search batch..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 focus:bg-white pl-8 pr-7 py-1.5 text-xs outline-none focus:border-teal-500"
            />
            {batchSearch && (
              <button
                type="button"
                onClick={() => {
                  setBatchSearch('');
                  setBatchPage(1);
                }}
                aria-label="Clear batch search"
                className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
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
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slatebrand-900 text-white text-sm font-bold hover:bg-slate-800"
          >
            <FolderPlus className="w-4 h-4" /> Add Batch
          </button>
        </form>

        <div className="flex flex-wrap gap-2 pt-1">
          {paginatedBatches.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">No batches match your search.</p>
          ) : (
            paginatedBatches.map((b, idx) => (
              <div
                key={b.id}
                className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-2 flex items-center gap-2 text-xs"
              >
                <span className="font-mono font-bold text-slate-500">{batchStart + idx + 1}.</span>
                {editingBatchId === b.id ? (
                  <>
                    <input
                      value={editBatchName}
                      onChange={(e) => setEditBatchName(e.target.value)}
                      className="border rounded px-1.5 py-0.5 w-24"
                    />
                    <input
                      value={editBatchLabel}
                      onChange={(e) => setEditBatchLabel(e.target.value)}
                      className="border rounded px-1.5 py-0.5 w-28"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateBatch(
                          b.id,
                          editBatchName.trim() || b.name,
                          editBatchLabel.trim() || b.label
                        );
                        setEditingBatchId(null);
                      }}
                      className="text-teal-700"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBatchId(null)}
                      className="text-slate-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="font-bold text-slate-800">{b.label}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBatchId(b.id);
                        setEditBatchName(b.name);
                        setEditBatchLabel(b.label);
                      }}
                      className="text-slate-500 hover:text-teal-700"
                      aria-label="Edit batch"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {batches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteBatch(b.id)}
                        className="text-rose-600 hover:underline"
                        aria-label="Delete batch"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </>
                )}
              </div>
            ))
          )}
        </div>

        {filteredBatches.length > PAGE_SIZE && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">
              Page {safeBatchPage} of {batchTotalPages} (Showing {batchStart + 1}–
              {Math.min(batchStart + PAGE_SIZE, filteredBatches.length)} of {filteredBatches.length})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeBatchPage <= 1}
                onClick={() => setBatchPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={safeBatchPage >= batchTotalPages}
                onClick={() => setBatchPage((p) => Math.min(batchTotalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 font-semibold text-white disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Candidate Create Form */}
      <form
        onSubmit={handleAddSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Candidate Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. KARTHIK R"
            required
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Batch</label>
          <select
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
          >
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note"
            className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800"
        >
          <UserPlus className="w-4 h-4" /> Add Trainee
        </button>
      </form>

      {/* Candidates Search & CRUD Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={candidateSearch}
                onChange={(e) => {
                  setCandidateSearch(e.target.value);
                  setCandidatePage(1);
                }}
                placeholder="Search trainee name, batch, remarks..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-8 py-2 text-xs outline-none focus:border-teal-500"
              />
              {candidateSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setCandidateSearch('');
                    setCandidatePage(1);
                  }}
                  aria-label="Clear candidate search"
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <select
              value={candidateBatchFilter}
              onChange={(e) => {
                setCandidateBatchFilter(e.target.value);
                setCandidatePage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          <p className="text-xs font-medium text-slate-500">
            {filteredCandidates.length === 0
              ? '0 trainees found'
              : `Showing ${candidateStart + 1}–${Math.min(
                  candidateStart + PAGE_SIZE,
                  filteredCandidates.length
                )} of ${filteredCandidates.length}`}
          </p>
        </div>

        <div className="overflow-x-auto">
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
              {paginatedCandidates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                    No trainees match your search or batch filter.
                  </td>
                </tr>
              ) : (
                paginatedCandidates.map((c, idx) => {
                  const isEditing = editingId === c.id;
                  return (
                    <tr key={c.id} className="border-t border-slate-100 even:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-semibold text-slate-600">
                        {candidateStart + idx + 1}
                      </td>
                      <td className="px-3 py-2 font-semibold">
                        {isEditing ? (
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="border rounded-lg px-2 py-1 text-xs w-full"
                          />
                        ) : (
                          c.name
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {isEditing ? (
                          <select
                            value={editBatch}
                            onChange={(e) => setEditBatch(e.target.value)}
                            className="border rounded-lg px-2 py-1 text-xs bg-white"
                          >
                            {batches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          c.batch
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{c.enrolledDate}</td>
                      <td className="px-3 py-2 text-slate-500">
                        {isEditing ? (
                          <input
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="border rounded-lg px-2 py-1 text-xs w-full"
                          />
                        ) : (
                          c.notes || '—'
                        )}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap space-x-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEditCandidate(c.id)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-teal-700"
                            >
                              <Check className="w-3.5 h-3.5" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500"
                            >
                              <X className="w-3.5 h-3.5" /> Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditCandidate(c)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveCandidate(c.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredCandidates.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Page {safeCandidatePage} of {candidateTotalPages}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeCandidatePage <= 1}
                onClick={() => setCandidatePage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
                Prev
              </button>

              <button
                type="button"
                disabled={safeCandidatePage >= candidateTotalPages}
                onClick={() => setCandidatePage((p) => Math.min(candidateTotalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
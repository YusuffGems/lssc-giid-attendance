import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  Firestore,
  getCountFromServer,
  getDocs,
  limit,
  query
} from 'firebase/firestore';
import { Database, HardDrive, RefreshCw } from 'lucide-react';
import { db } from '../services/firebase';

interface FirebaseStorageCardProps {
  projectId?: string;
  quotaGb?: number;
}

interface StorageStats {
  docCount: number;
  estimatedBytes: number;
  localCacheBytes: number;
  collectionCounts: Record<string, number>;
  lastChecked: string;
  error?: string;
}

const STORAGE_COLLECTIONS = ['lssc_attendance', 'centers', 'registers'] as const;

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(2)} ${units[i]}`;
}

function estimateLocalCacheBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.includes('lssc') || key.includes('giid') || key.includes('firebase')) {
        const val = localStorage.getItem(key) ?? '';
        total += (key.length + val.length) * 2;
      }
    }
  } catch {
    // ignore storage errors
  }
  return total;
}

export const FirebaseStorageCard: React.FC<FirebaseStorageCardProps> = ({
  projectId = 'lssc-giid-attendance',
  quotaGb = 10
}) => {
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loading, setLoading] = useState(false);

  const loadUsage = useCallback(async () => {
    setLoading(true);
    const localCacheBytes = estimateLocalCacheBytes();
    const collectionCounts: Record<string, number> = {};
    let docCount = 0;
    let estimatedBytes = 0;
    let error: string | undefined;

    const firestoreDb = db as Firestore | null | undefined;

    if (!firestoreDb) {
      setStats({
        docCount: 0,
        estimatedBytes: 0,
        localCacheBytes,
        collectionCounts: {},
        lastChecked: new Date().toLocaleTimeString('en-IN'),
        error: 'Firestore DB is not initialized (check src/services/firebase.ts).'
      });
      setLoading(false);
      return;
    }

    try {
      for (const name of STORAGE_COLLECTIONS) {
        const colRef = collection(firestoreDb, name);

        let totalInCollection = 0;
        try {
          const countSnap = await getCountFromServer(colRef);
          totalInCollection = countSnap.data().count;
        } catch {
          totalInCollection = 0;
        }

        const sampleSnap = await getDocs(query(colRef, limit(200)));
        const count = totalInCollection > 0 ? totalInCollection : sampleSnap.size;
        collectionCounts[name] = count;
        docCount += count;

        let sampleBytes = 0;
        sampleSnap.forEach((docSnap) => {
          const jsonLen = JSON.stringify(docSnap.data()).length;
          sampleBytes += jsonLen + 128;
        });

        if (sampleSnap.size > 0 && count > sampleSnap.size) {
          estimatedBytes += Math.round((sampleBytes / sampleSnap.size) * count);
        } else {
          estimatedBytes += sampleBytes;
        }
      }
    } catch (err) {
      error = err instanceof Error ? err.message : 'Unable to read Firestore usage';
    }

    setStats({
      docCount,
      estimatedBytes,
      localCacheBytes,
      collectionCounts,
      lastChecked: new Date().toLocaleTimeString('en-IN'),
      error
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUsage();
  }, [loadUsage]);

  const quotaBytes = quotaGb * 1024 * 1024 * 1024;
  const usedBytes = stats?.estimatedBytes ?? 0;
  const remainingBytes = Math.max(0, quotaBytes - usedBytes);
  const usedPct = Math.min(100, (usedBytes / quotaBytes) * 100);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Firebase Storage</h3>
            <p className="text-xs text-slate-500">
              Project: <span className="font-mono font-semibold text-slate-700">{projectId}</span>{' '}
              &middot; Quota: <span className="font-semibold text-slate-700">{quotaGb} GB</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadUsage}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {stats?.error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {stats.error} — showing cached browser size only.
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-slate-700">
            Estimated Used: <span className="text-slate-900">{formatBytes(usedBytes)}</span>
          </span>
          <span className="text-teal-700">
            Remaining: {formatBytes(remainingBytes)} ({(100 - usedPct).toFixed(2)}% free)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200">
          <div
            className={`h-full transition-all ${
              usedPct >= 90 ? 'bg-rose-600' : usedPct >= 70 ? 'bg-amber-500' : 'bg-teal-600'
            }`}
            style={{ width: `${Math.max(usedBytes > 0 ? 1.5 : 0, usedPct)}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">Documents</p>
          <p className="text-base font-extrabold text-slate-900">{stats?.docCount ?? '—'}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">lssc_attendance</p>
          <p className="text-base font-extrabold text-slate-900">
            {stats?.collectionCounts.lssc_attendance ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500">centers / registers</p>
          <p className="text-base font-extrabold text-slate-900">
            {(stats?.collectionCounts.centers ?? 0) + (stats?.collectionCounts.registers ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
            <HardDrive className="w-3 h-3" /> Browser Cache
          </p>
          <p className="text-base font-extrabold text-slate-900">
            {formatBytes(stats?.localCacheBytes ?? 0)}
          </p>
        </div>
      </div>

      <p className="text-[11px] text-slate-400">
        Uses server counts where allowed + 200-doc payload sampling for size estimate
        {stats?.lastChecked ? ` · Updated ${stats.lastChecked}` : ''}.
      </p>
    </section>
  );
};
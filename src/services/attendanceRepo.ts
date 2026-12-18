import { doc, getDoc, setDoc } from 'firebase/firestore';
import { AttendanceMap, BatchLockMap, BatchRecord, Candidate, OrganizationSettings } from '../types/attendance';
import { DEFAULT_BATCHES, DEFAULT_SETTINGS, SEED_CANDIDATES } from '../data/seedData';
import { db, isFirebaseConfigured } from './firebase';

const LOCAL_KEYS = {
  settings: 'lssc_giid_fb_settings_v10',
  batches: 'lssc_giid_fb_batches_v10',
  candidates: 'lssc_giid_fb_candidates_v10',
  attendance: 'lssc_giid_fb_attendance_v10',
  batchLocks: 'lssc_giid_fb_locks_v10'
};

const DOC_REF = () => (db ? doc(db, 'lssc_attendance', 'register_live') : null);

export async function loadRegisterFromCloud(): Promise<{
  settings: OrganizationSettings;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
  synced: boolean;
}> {
  let settings = DEFAULT_SETTINGS;
  let batches = DEFAULT_BATCHES;
  let candidates = SEED_CANDIDATES;
  let attendance: AttendanceMap = {};
  let batchLocks: BatchLockMap = {};

  try {
    const s = localStorage.getItem(LOCAL_KEYS.settings);
    const b = localStorage.getItem(LOCAL_KEYS.batches);
    const c = localStorage.getItem(LOCAL_KEYS.candidates);
    const a = localStorage.getItem(LOCAL_KEYS.attendance);
    const l = localStorage.getItem(LOCAL_KEYS.batchLocks);
    if (s) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(s) };
    if (b) {
      const parsedB = JSON.parse(b);
      if (Array.isArray(parsedB) && parsedB.length > 0) batches = parsedB;
    }
    if (c) candidates = JSON.parse(c);
    if (a) attendance = JSON.parse(a);
    if (l) batchLocks = JSON.parse(l);
  } catch { /* ignore */ }

  if (!isFirebaseConfigured || !db) {
    return { settings, batches, candidates, attendance, batchLocks, synced: false };
  }

  try {
    const ref = DOC_REF();
    if (!ref) return { settings, batches, candidates, attendance, batchLocks, synced: false };
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as {
        settings?: OrganizationSettings;
        batches?: BatchRecord[];
        candidates?: Candidate[];
        attendance?: AttendanceMap;
        batchLocks?: BatchLockMap;
      };
      return {
        settings: data.settings ? { ...DEFAULT_SETTINGS, ...data.settings } : settings,
        batches: Array.isArray(data.batches) && data.batches.length > 0 ? data.batches : batches,
        candidates: Array.isArray(data.candidates) && data.candidates.length > 0 ? data.candidates : candidates,
        attendance: data.attendance ?? attendance,
        batchLocks: data.batchLocks ?? batchLocks,
        synced: true
      };
    }
    await setDoc(ref, { settings, batches, candidates, attendance, batchLocks, updatedAt: new Date().toISOString() });
    return { settings, batches, candidates, attendance, batchLocks, synced: true };
  } catch {
    return { settings, batches, candidates, attendance, batchLocks, synced: false };
  }
}

export async function saveRegisterToCloud(payload: {
  settings: OrganizationSettings;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
}): Promise<boolean> {
  localStorage.setItem(LOCAL_KEYS.settings, JSON.stringify(payload.settings));
  localStorage.setItem(LOCAL_KEYS.batches, JSON.stringify(payload.batches));
  localStorage.setItem(LOCAL_KEYS.candidates, JSON.stringify(payload.candidates));
  localStorage.setItem(LOCAL_KEYS.attendance, JSON.stringify(payload.attendance));
  localStorage.setItem(LOCAL_KEYS.batchLocks, JSON.stringify(payload.batchLocks));

  if (!isFirebaseConfigured || !db) return false;
  try {
    const ref = DOC_REF();
    if (!ref) return false;
    await setDoc(ref, { ...payload, updatedAt: new Date().toISOString() }, { merge: true });
    return true;
  } catch {
    return false;
  }
}

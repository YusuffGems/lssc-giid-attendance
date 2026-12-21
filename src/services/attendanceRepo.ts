import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  Firestore,
  Unsubscribe
} from 'firebase/firestore';
import { db } from './firebase';
import { DEFAULT_BATCHES, DEFAULT_SETTINGS, SEED_CANDIDATES } from '../data/seedData';
import {
  AttendanceMap,
  BatchLockMap,
  BatchRecord,
  Candidate,
  OrganizationSettings
} from '../types/attendance';

export interface RegisterPayload {
  settings: OrganizationSettings;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  batchLocks: BatchLockMap;
}

export interface RegisterLoadResult extends RegisterPayload {
  synced: boolean;
}

const REGISTER_COLLECTION = 'lssc_attendance';
const REGISTER_DOC_ID = 'register_live';

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }
  return db;
}

function getRegisterRef() {
  return doc(requireDb(), REGISTER_COLLECTION, REGISTER_DOC_ID);
}

function normalizeRegisterData(raw: Record<string, unknown> | undefined): RegisterPayload {
  const data = raw ?? {};
  const rawBatches = Array.isArray(data.batches) ? (data.batches as BatchRecord[]) : [];
  const rawCandidates = Array.isArray(data.candidates) ? (data.candidates as Candidate[]) : [];

  return {
    settings: (data.settings as OrganizationSettings | undefined) ?? DEFAULT_SETTINGS,
    batches: rawBatches.length > 0 ? rawBatches : DEFAULT_BATCHES,
    candidates: rawCandidates.length > 0 ? rawCandidates : SEED_CANDIDATES,
    attendance: (data.attendance as AttendanceMap | undefined) ?? {},
    batchLocks: (data.batchLocks as BatchLockMap | undefined) ?? {}
  };
}

export async function loadRegisterFromCloud(): Promise<RegisterLoadResult> {
  try {
    const snap = await getDoc(getRegisterRef());
    if (!snap.exists()) {
      return {
        settings: DEFAULT_SETTINGS,
        batches: DEFAULT_BATCHES,
        candidates: SEED_CANDIDATES,
        attendance: {},
        batchLocks: {},
        synced: true
      };
    }
    const normalized = normalizeRegisterData(snap.data() as Record<string, unknown>);
    return { ...normalized, synced: true };
  } catch (err) {
    console.error('Failed to load register from Firestore:', err);
    return {
      settings: DEFAULT_SETTINGS,
      batches: DEFAULT_BATCHES,
      candidates: SEED_CANDIDATES,
      attendance: {},
      batchLocks: {},
      synced: false
    };
  }
}

export async function saveRegisterToCloud(payload: RegisterPayload): Promise<boolean> {
  try {
    await setDoc(
      getRegisterRef(),
      {
        settings: payload.settings,
        batches: payload.batches,
        candidates: payload.candidates,
        attendance: payload.attendance,
        batchLocks: payload.batchLocks,
        updatedAt: Date.now()
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Failed to save register to Firestore:', err);
    return false;
  }
}

export function subscribeToRegister(
  onUpdate: (data: RegisterLoadResult) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!db) {
    return () => {};
  }

  return onSnapshot(
    getRegisterRef(),
    (snap) => {
      if (!snap.exists()) return;
      const normalized = normalizeRegisterData(snap.data() as Record<string, unknown>);
      onUpdate({ ...normalized, synced: true });
    },
    (err) => {
      console.error('Firestore live sync error:', err);
      onError?.(err);
    }
  );
}

export async function saveAttendanceEntry(
  key: string,
  value: AttendanceMap[string]
): Promise<boolean> {
  try {
    await setDoc(
      getRegisterRef(),
      {
        attendance: { [key]: value },
        updatedAt: Date.now()
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Failed to save attendance entry:', err);
    return false;
  }
}

export async function saveBatchLockEntry(
  key: string,
  value: BatchLockMap[string]
): Promise<boolean> {
  try {
    const ref = getRegisterRef();
    try {
      await updateDoc(ref, {
        [`batchLocks.${key}`]: value,
        updatedAt: Date.now()
      });
      return true;
    } catch {
      await setDoc(
        ref,
        {
          batchLocks: { [key]: value },
          updatedAt: Date.now()
        },
        { merge: true }
      );
      return true;
    }
  } catch (err) {
    console.error('Failed to save batch lock entry:', err);
    return false;
  }
}
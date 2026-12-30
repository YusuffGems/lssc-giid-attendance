import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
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
  CenterRecord,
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

export interface CenterReportBundle {
  center: CenterRecord;
  data: RegisterLoadResult;
}

const COLLECTION = 'lssc_attendance';
const CENTERS_DOC_ID = 'centers_index';

export const DEFAULT_CENTER: CenterRecord = {
  id: 'giid-tambaram',
  name: 'GIID Tambaram',
  location: 'Tambaram, Chennai',
  address: 'Tambaram, Chennai, Tamil Nadu',
  inchargeName: 'Moghanna Priya',
  inchargePhone: '',
  createdAt: '2026-12-01'
};

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }
  return db;
}

function getCentersIndexRef() {
  return doc(requireDb(), COLLECTION, CENTERS_DOC_ID);
}

function getCenterRef(centerId: string) {
  return doc(requireDb(), COLLECTION, `center_${centerId}`);
}

function normalizeRegisterData(
  raw: Record<string, unknown> | undefined,
  centerName: string
): RegisterPayload {
  const data = raw ?? {};
  const rawBatches = Array.isArray(data.batches) ? (data.batches as BatchRecord[]) : [];
  const rawCandidates = Array.isArray(data.candidates) ? (data.candidates as Candidate[]) : [];

  return {
    settings: (data.settings as OrganizationSettings | undefined) ?? {
      ...DEFAULT_SETTINGS,
      orgName: `${DEFAULT_SETTINGS.orgName} - ${centerName}`
    },
    batches: rawBatches.length > 0 ? rawBatches : DEFAULT_BATCHES,
    candidates: rawCandidates.length > 0 ? rawCandidates : SEED_CANDIDATES,
    attendance: (data.attendance as AttendanceMap | undefined) ?? {},
    batchLocks: (data.batchLocks as BatchLockMap | undefined) ?? {}
  };
}

// --- Centers Registry ---

export async function loadCentersFromCloud(): Promise<{ centers: CenterRecord[]; synced: boolean }> {
  try {
    const snap = await getDoc(getCentersIndexRef());
    if (!snap.exists()) {
      return { centers: [DEFAULT_CENTER], synced: true };
    }
    const data = snap.data();
    const list = Array.isArray(data.centers) ? (data.centers as CenterRecord[]) : [];
    return { centers: list.length > 0 ? list : [DEFAULT_CENTER], synced: true };
  } catch (err) {
    console.error('Failed to load centers:', err);
    return { centers: [DEFAULT_CENTER], synced: false };
  }
}

export async function saveCentersToCloud(centers: CenterRecord[]): Promise<boolean> {
  try {
    await setDoc(getCentersIndexRef(), { centers, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (err) {
    console.error('Failed to save centers:', err);
    return false;
  }
}

export function subscribeToCenters(
  onUpdate: (centers: CenterRecord[], synced: boolean) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    getCentersIndexRef(),
    (snap) => {
      if (!snap.exists()) {
        onUpdate([DEFAULT_CENTER], true);
        return;
      }
      const data = snap.data();
      const list = Array.isArray(data.centers) ? (data.centers as CenterRecord[]) : [];
      onUpdate(list.length > 0 ? list : [DEFAULT_CENTER], true);
    },
    (err) => {
      console.error('Centers live sync error:', err);
      onUpdate([DEFAULT_CENTER], false);
    }
  );
}

// --- Per-Center Attendance Register ---

export async function loadRegisterFromCloud(
  centerId: string,
  centerName: string
): Promise<RegisterLoadResult> {
  try {
    const snap = await getDoc(getCenterRef(centerId));
    if (!snap.exists()) {
      // Fallback: check legacy register_live doc for GIID Tambaram so old data is preserved
      if (centerId === DEFAULT_CENTER.id) {
        const legacySnap = await getDoc(doc(requireDb(), COLLECTION, 'register_live'));
        if (legacySnap.exists()) {
          const normalized = normalizeRegisterData(
            legacySnap.data() as Record<string, unknown>,
            centerName
          );
          return { ...normalized, synced: true };
        }
      }
      return {
        settings: { ...DEFAULT_SETTINGS, orgName: `${DEFAULT_SETTINGS.orgName} - ${centerName}` },
        batches: DEFAULT_BATCHES,
        candidates: centerId === DEFAULT_CENTER.id ? SEED_CANDIDATES : [],
        attendance: {},
        batchLocks: {},
        synced: true
      };
    }
    const normalized = normalizeRegisterData(snap.data() as Record<string, unknown>, centerName);
    return { ...normalized, synced: true };
  } catch (err) {
    console.error('Failed to load register from Firestore:', err);
    return {
      settings: { ...DEFAULT_SETTINGS, orgName: `${DEFAULT_SETTINGS.orgName} - ${centerName}` },
      batches: DEFAULT_BATCHES,
      candidates: [],
      attendance: {},
      batchLocks: {},
      synced: false
    };
  }
}

export async function saveRegisterToCloud(
  centerId: string,
  payload: RegisterPayload
): Promise<boolean> {
  try {
    await setDoc(
      getCenterRef(centerId),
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
  centerId: string,
  centerName: string,
  onUpdate: (data: RegisterLoadResult) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    getCenterRef(centerId),
    (snap) => {
      if (!snap.exists()) return;
      const normalized = normalizeRegisterData(snap.data() as Record<string, unknown>, centerName);
      onUpdate({ ...normalized, synced: true });
    },
    (err) => {
      console.error('Firestore live sync error:', err);
      onError?.(err);
    }
  );
}

export async function saveAttendanceEntry(
  centerId: string,
  key: string,
  value: AttendanceMap[string]
): Promise<boolean> {
  try {
    await setDoc(
      getCenterRef(centerId),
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
  centerId: string,
  key: string,
  value: BatchLockMap[string]
): Promise<boolean> {
  try {
    await setDoc(
      getCenterRef(centerId),
      {
        batchLocks: { [key]: value },
        updatedAt: Date.now()
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Failed to save batch lock entry:', err);
    return false;
  }
}

export async function loadAllCentersRegistersFromCloud(
  centers: CenterRecord[]
): Promise<CenterReportBundle[]> {
  const list = centers.length > 0 ? centers : [DEFAULT_CENTER];
  return Promise.all(
    list.map(async (center) => ({
      center,
      data: await loadRegisterFromCloud(center.id, center.name)
    }))
  );
}
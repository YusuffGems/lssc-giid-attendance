export type BatchId = string;

export interface BatchRecord {
  id: string;
  name: string;
  label: string;
}

export type AttendanceStatus = 'P' | 'A' | 'L' | '';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'batch' | 'individual' | 'custom';

export interface Candidate {
  id: string;
  sno: number;
  name: string;
  batch: BatchId;
  enrolledDate: string;
  notes?: string;
}

export interface OrganizationSettings {
  orgName: string;
  instituteName: string;
  address: string;
  courseName: string;
  trainerName: string;
  trainerDesignation: string;
  contactPhone: string;
  contactEmail: string;
  logoDataUrl: string | null;
  year: number;
}

export type AttendanceMap = Record<string, AttendanceStatus>;

export interface BatchLockInfo {
  lockedAt: string;
  present: number;
  absent: number;
  leave: number;
}
export type BatchLockMap = Record<string, BatchLockInfo>;

export interface AttendanceStats {
  present: number;
  absent: number;
  leave: number;
  markedDays: number;
  totalWorkingDays: number;
  percentage: number;
}

export interface CandidateReportRow {
  candidate: Candidate;
  stats: AttendanceStats;
}

export interface CenterRecord {
  id: string;
  name: string;
  location: string;
  address: string;
  inchargeName: string;
  inchargePhone?: string;
  latitude?: number;
  longitude?: number;
  geofenceRadiusMeters?: number; // default 100m
  createdAt: string;
}
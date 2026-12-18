import { BatchRecord, Candidate, OrganizationSettings } from '../types/attendance';

export const DEFAULT_SETTINGS: OrganizationSettings = {
  orgName: 'LEATHER SECTOR SKILL COUNCIL (LSSC)',
  instituteName: 'Government Institute for the Intellectually Differently Abled (GIID)',
  address: 'Tambaram Sanatorium, Chennai, Tamil Nadu',
  courseName: 'Leather Goods Craft Operations',
  trainerName: 'Mogana Priya .S',
  trainerDesignation: 'Non-Key Expert, LSSC',
  contactPhone: '9962021547',
  contactEmail: 'guide.giid@gmail.com',
  logoDataUrl: null,
  year: new Date().getFullYear()
};

export const DEFAULT_BATCHES: BatchRecord[] = [
  { id: 'Morning', name: 'Morning', label: 'Morning Batch' },
  { id: 'Afternoon', name: 'Afternoon', label: 'Afternoon Batch' },
  { id: 'Independent', name: 'Independent', label: 'Independent Students' }
];

export const SEED_CANDIDATES: Candidate[] = [
  { id: 'm-1', sno: 1, name: 'GEETHA U', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-2', sno: 2, name: 'POONKODI K', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-3', sno: 3, name: 'UMA S', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-4', sno: 4, name: 'PICHAIVELU K', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-5', sno: 5, name: 'KALAISELVI M', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-6', sno: 6, name: 'JAYALASKSHMI A', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-7', sno: 7, name: 'GAJALAKSHMI G', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-8', sno: 8, name: 'MOGANA PRIYA S', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-9', sno: 9, name: 'MUNUSAMY V', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-10', sno: 10, name: 'SRIDEVI V', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-11', sno: 11, name: 'MEENAKSHI V', batch: 'Morning', enrolledDate: '2027-01-01' },
  { id: 'm-12', sno: 12, name: 'UMA S (2)', batch: 'Morning', enrolledDate: '2027-01-01' },

  { id: 'a-1', sno: 1, name: 'GAJENDREN P', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-2', sno: 2, name: 'JAYASHREE S', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-3', sno: 3, name: 'GOWRI A', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-4', sno: 4, name: 'PRABHAVATHI S', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-5', sno: 5, name: 'JEYABALAN C', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-6', sno: 6, name: 'BHAVANI K', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-7', sno: 7, name: 'MAGESHWARI', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-8', sno: 8, name: 'DHANALAKSHMI C.R.', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-9', sno: 9, name: 'THENDRAL', batch: 'Afternoon', enrolledDate: '2027-01-01' },
  { id: 'a-10', sno: 10, name: 'ADHILAKSHMI A', batch: 'Afternoon', enrolledDate: '2027-01-01' },

  { id: 'i-1', sno: 1, name: 'PUSHPA PRIYA S', batch: 'Independent', enrolledDate: '2027-01-01' },
  { id: 'i-2', sno: 2, name: 'HARI PRAKASH S', batch: 'Independent', enrolledDate: '2027-01-01' },
  { id: 'i-3', sno: 3, name: 'PRABHU M', batch: 'Independent', enrolledDate: '2027-01-01' },
  { id: 'i-4', sno: 4, name: 'BALAJI R', batch: 'Independent', enrolledDate: '2027-01-01' },
  { id: 'i-5', sno: 5, name: 'YOGESHWAREN S', batch: 'Independent', enrolledDate: '2027-01-01' },
  { id: 'i-6', sno: 6, name: 'NARENDREN B', batch: 'Independent', enrolledDate: '2027-01-01' }
];

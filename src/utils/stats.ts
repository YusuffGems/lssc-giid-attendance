import { AttendanceMap, AttendanceStats, Candidate, CandidateReportRow } from '../types/attendance';

export function makeKey(candidateId: string, isoDate: string): string {
  return `${candidateId}|${isoDate}`;
}

export function computeCandidateStats(candidateId: string, dates: string[], attendance: AttendanceMap): AttendanceStats {
  let present = 0;
  let absent = 0;
  let leave = 0;
  for (const date of dates) {
    const status = attendance[makeKey(candidateId, date)] ?? '';
    if (status === 'P') present++;
    else if (status === 'A') absent++;
    else if (status === 'L') leave++;
  }
  const markedDays = present + absent + leave;
  const percentage = markedDays > 0 ? Number(((present / markedDays) * 100).toFixed(1)) : 0;
  return { present, absent, leave, markedDays, totalWorkingDays: dates.length, percentage };
}

export function buildReportRows(candidates: Candidate[], dates: string[], attendance: AttendanceMap): CandidateReportRow[] {
  return candidates.map((candidate) => ({ candidate, stats: computeCandidateStats(candidate.id, dates, attendance) }));
}

export function aggregateTotals(rows: CandidateReportRow[]): AttendanceStats {
  const present = rows.reduce((sum, r) => sum + r.stats.present, 0);
  const absent = rows.reduce((sum, r) => sum + r.stats.absent, 0);
  const leave = rows.reduce((sum, r) => sum + r.stats.leave, 0);
  const markedDays = present + absent + leave;
  const totalWorkingDays = rows.reduce((sum, r) => sum + r.stats.totalWorkingDays, 0);
  const percentage = markedDays > 0 ? Number(((present / markedDays) * 100).toFixed(1)) : 0;
  return { present, absent, leave, markedDays, totalWorkingDays, percentage };
}

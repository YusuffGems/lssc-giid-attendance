import * as XLSX from 'xlsx';
import { AttendanceMap, CandidateReportRow, OrganizationSettings } from '../types/attendance';
import { makeKey } from '../utils/stats';

export function exportReportToExcel(
  title: string,
  batchLabel: string,
  dates: string[],
  rows: CandidateReportRow[],
  attendance: AttendanceMap,
  settings: OrganizationSettings,
  includeDailyColumns = true
): void {
  const aoa: Array<Array<string | number>> = [
    [settings.orgName],
    [`${settings.instituteName}, ${settings.address}`],
    [`${title}  |  Batch: ${batchLabel}`],
    [`Course: ${settings.courseName}  |  Trainer: ${settings.trainerName} – ${settings.trainerDesignation}`],
    []
  ];
  const header: Array<string | number> = ['S.No', 'Name of Trainee', 'Present', 'Absent', 'Leave', 'Att. %'];
  if (includeDailyColumns) dates.forEach((d) => header.push(`${d.slice(8)}/${d.slice(5, 7)}`));
  aoa.push(header);

  rows.forEach((row, idx) => {
    const line: Array<string | number> = [idx + 1, row.candidate.name, row.stats.present, row.stats.absent, row.stats.leave, `${row.stats.percentage}%`];
    if (includeDailyColumns) dates.forEach((d) => line.push(attendance[makeKey(row.candidate.id, d)] || ''));
    aoa.push(line);
  });

  aoa.push([]);
  aoa.push(['Signature of Trainer with Date: ______________________', '', '', 'Signature of Head of Institution: ______________________']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Attendance Report');
  XLSX.writeFile(wb, `${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.xlsx`);
}

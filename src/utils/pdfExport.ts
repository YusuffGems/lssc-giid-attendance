import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AttendanceMap,
  BatchId,
  BatchRecord,
  Candidate,
  OrganizationSettings,
} from '../types/attendance';
import { makeKey } from './stats';
import { getMonthWorkingDays, MONTH_NAMES, toIsoDate } from './dates';

export interface PdfCandidateRow {
  sno: number;
  name: string;
  batch: string;
  present: number;
  absent: number;
  leave: number;
  totalDays: number;
  attendancePct: string;
}

export interface PdfOverallSummary {
  present: number;
  absent: number;
  leave: number;
  attendancePct: string;
}

export type PdfReportType = 'daily' | 'monthly' | 'batch' | 'full';

export interface ExportAttendancePdfParams {
  reportType: PdfReportType;
  settings: OrganizationSettings;
  batches: BatchRecord[];
  candidates: Candidate[];
  attendance: AttendanceMap;
  year: number;
  month: number;
  dateIso?: string;
  selectedBatch?: BatchId | 'ALL';
}

function toIsoStringSafe(value: unknown): string {
  if (value instanceof Date) return toIsoDate(value);
  return String(value ?? '');
}

export function calculateOverallSummary(
  rows: Array<{ present: number; absent: number; leave: number }>
): PdfOverallSummary {
  const initial = { present: 0, absent: 0, leave: 0 };

  const totals = rows.reduce(
    (acc, row) => ({
      present: acc.present + (Number(row.present) || 0),
      absent: acc.absent + (Number(row.absent) || 0),
      leave: acc.leave + (Number(row.leave) || 0),
    }),
    initial
  );

  const denominator = totals.present + totals.absent + totals.leave;
  const pct = denominator > 0 ? ((totals.present / denominator) * 100).toFixed(1) : '0.0';

  return {
    present: totals.present,
    absent: totals.absent,
    leave: totals.leave,
    attendancePct: `${pct}%`,
  };
}

function drawReportTitleHeader(
  doc: jsPDF,
  settings: OrganizationSettings,
  title: string,
  subtitle: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');

  if (settings.logoDataUrl) {
    try {
      doc.addImage(settings.logoDataUrl, 'PNG', marginX, 5, 18, 18);
    } catch {
      // Ignore invalid logo data URL
    }
  }

  const textX = settings.logoDataUrl ? marginX + 22 : marginX;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(settings.orgName || 'LSSC – GIID', textX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${settings.instituteName || 'Institute'} • ${settings.courseName || 'Course'}`,
    textX,
    20
  );

  let y = 36;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, marginX, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, marginX, y);

  return y + 5;
}

export function drawOverallSummaryHeader(
  doc: jsPDF,
  summary: PdfOverallSummary,
  startY: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const usableWidth = pageWidth - marginX * 2;
  const boxHeight = 16;
  const gap = 4;
  const cardWidth = (usableWidth - gap * 3) / 4;

  const cards = [
    {
      label: 'Present',
      value: String(summary.present),
      bg: [204, 251, 241] as const,
      border: [94, 234, 212] as const,
      text: [15, 118, 110] as const,
    },
    {
      label: 'Absent',
      value: String(summary.absent),
      bg: [255, 228, 230] as const,
      border: [253, 164, 175] as const,
      text: [190, 18, 60] as const,
    },
    {
      label: 'Leave',
      value: String(summary.leave),
      bg: [254, 243, 199] as const,
      border: [252, 211, 77] as const,
      text: [180, 83, 9] as const,
    },
    {
      label: 'Attendance %',
      value: summary.attendancePct,
      bg: [241, 245, 249] as const,
      border: [203, 213, 225] as const,
      text: [15, 23, 42] as const,
    },
  ];

  cards.forEach((card, idx) => {
    const x = marginX + idx * (cardWidth + gap);
    doc.setFillColor(card.bg[0], card.bg[1], card.bg[2]);
    doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, startY, cardWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(card.label, x + 4, startY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(card.text[0], card.text[1], card.text[2]);
    doc.text(card.value, x + 4, startY + 13);
  });

  doc.setTextColor(15, 23, 42);
  return startY + boxHeight + 6;
}

function buildRowsForReport(params: ExportAttendancePdfParams): {
  title: string;
  subtitle: string;
  fileName: string;
  rows: PdfCandidateRow[];
  isDaily: boolean;
  dateIso: string;
} {
  const {
    reportType,
    settings,
    candidates,
    attendance,
    year,
    month,
    dateIso = toIsoDate(new Date()),
    selectedBatch = 'ALL',
  } = params;

  const monthName = MONTH_NAMES[month] ?? 'Month';
  const workingDayIsos = getMonthWorkingDays(year, month).map((day) => toIsoStringSafe(day));

  const filteredCandidates =
    selectedBatch !== 'ALL'
      ? candidates.filter((c) => c.batch === selectedBatch)
      : candidates;

  if (reportType === 'daily') {
    const rows: PdfCandidateRow[] = filteredCandidates.map((cand, i) => {
      const status = attendance[makeKey(cand.id, dateIso)];
      const present = status === 'P' ? 1 : 0;
      const absent = status === 'A' ? 1 : 0;
      const leave = status === 'L' ? 1 : 0;
      return {
        sno: i + 1,
        name: cand.name,
        batch: String(cand.batch),
        present,
        absent,
        leave,
        totalDays: status ? 1 : 0,
        attendancePct: status || '-',
      };
    });

    return {
      title: 'Daily Attendance Report',
      subtitle: `Date: ${dateIso} • Batch: ${selectedBatch} • Trainer: ${settings.trainerName || '-'}`,
      fileName: `LSSC_Daily_Attendance_${dateIso}.pdf`,
      rows,
      isDaily: true,
      dateIso,
    };
  }

  const rows: PdfCandidateRow[] = filteredCandidates.map((cand, i) => {
    let present = 0;
    let absent = 0;
    let leave = 0;

    workingDayIsos.forEach((iso) => {
      const status = attendance[makeKey(cand.id, iso)];
      if (status === 'P') present += 1;
      else if (status === 'A') absent += 1;
      else if (status === 'L') leave += 1;
    });

    const markedTotal = present + absent + leave;
    const pct =
      markedTotal > 0 ? `${((present / markedTotal) * 100).toFixed(1)}%` : '0.0%';

    return {
      sno: i + 1,
      name: cand.name,
      batch: String(cand.batch),
      present,
      absent,
      leave,
      totalDays: markedTotal,
      attendancePct: pct,
    };
  });

  const typeLabel =
    reportType === 'batch'
      ? `Batch-wise (${selectedBatch})`
      : reportType === 'full'
      ? 'Full Register'
      : 'Monthly';

  return {
    title: `${typeLabel} Attendance Report`,
    subtitle: `${monthName} ${year} • Working Days: ${workingDayIsos.length} • Trainer: ${settings.trainerName || '-'}`,
    fileName: `LSSC_${reportType}_Attendance_${year}_${String(month + 1).padStart(2, '0')}.pdf`,
    rows,
    isDaily: false,
    dateIso,
  };
}

export function exportAttendancePdf(params: ExportAttendancePdfParams): void {
  const { reportType, settings, attendance } = params;
  const { title, subtitle, fileName, rows, isDaily, dateIso } = buildRowsForReport(params);
  const summary = calculateOverallSummary(rows);

  const doc = new jsPDF({
    orientation: reportType === 'full' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const afterHeaderY = drawReportTitleHeader(doc, settings, title, subtitle);
  const tableStartY = drawOverallSummaryHeader(doc, summary, afterHeaderY);

  const head = isDaily
    ? [['S.No', 'Candidate Name', 'Batch', 'Status', 'Present', 'Absent', 'Leave']]
    : [['S.No', 'Candidate Name', 'Batch', 'Present (P)', 'Absent (A)', 'Leave (L)', 'Marked', 'Attendance %']];

  const body = rows.map((r) => {
    if (isDaily) {
      const cand = params.candidates.find((c) => c.name === r.name && String(c.batch) === r.batch);
      const status = cand ? attendance[makeKey(cand.id, dateIso)] || 'Unmarked' : 'Unmarked';
      return [r.sno, r.name, r.batch, status, r.present, r.absent, r.leave];
    }
    return [r.sno, r.name, r.batch, r.present, r.absent, r.leave, r.totalDays, r.attendancePct];
  });

  autoTable(doc, {
    startY: tableStartY,
    head,
    body,
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawOverallSummaryHeader(doc, summary, 10);
      }
      const pageHeight = doc.internal.pageSize.getHeight();
      const pageWidth = doc.internal.pageSize.getWidth();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Present: ${summary.present} | Absent: ${summary.absent} | Leave: ${summary.leave} | Attendance %: ${summary.attendancePct}   •   Page ${data.pageNumber}`,
        14,
        pageHeight - 8
      );
      doc.text(settings.contactPhone || '', pageWidth - 14, pageHeight - 8, { align: 'right' });
    },
  });

  doc.save(fileName);
}
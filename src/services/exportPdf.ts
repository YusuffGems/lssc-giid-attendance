import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CandidateReportRow, OrganizationSettings } from '../types/attendance';

export function exportReportToPdf(title: string, batchLabel: string, rows: CandidateReportRow[], settings: OrganizationSettings): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let startY = 36;
  if (settings.logoDataUrl) {
    try { doc.addImage(settings.logoDataUrl, 'PNG', 40, 26, 48, 48); } catch { /* ignore */ }
  }
  const textX = settings.logoDataUrl ? 100 : 40;
  doc.setFontSize(14); doc.setFont('helvetica', 'bold');
  doc.text(settings.orgName, textX, startY); startY += 16;
  doc.setFontSize(10); doc.setFont('helvetica', 'normal');
  doc.text(`${settings.instituteName}, ${settings.address}`, textX, startY); startY += 16;
  doc.setFontSize(11); doc.setFont('helvetica', 'bold');
  doc.text(`${title}  –  Batch: ${batchLabel}`, textX, startY); startY += 20;

  autoTable(doc, {
    startY,
    head: [['S.No', 'Name of Trainee', 'Batch', 'Present', 'Absent', 'Leave', 'Working Days', 'Att. %']],
    body: rows.map((r, i) => [i + 1, r.candidate.name, r.candidate.batch, r.stats.present, r.stats.absent, r.stats.leave, r.stats.totalWorkingDays, `${r.stats.percentage}%`]),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [15, 118, 110] }
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 480;
  doc.setFontSize(9);
  doc.text('Signature of Trainer with Date: ______________________', 40, Math.min(finalY + 36, 550));
  doc.text('Signature of Head of Institution: ______________________', 480, Math.min(finalY + 36, 550));
  doc.save(`${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`);
}

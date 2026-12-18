import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, AlignmentType } from 'docx';
import { saveAs } from 'file-saver';
import { CandidateReportRow, OrganizationSettings } from '../types/attendance';

function cell(text: string, bold = false): TableCell {
  return new TableCell({ children: [new Paragraph({ children: [new TextRun({ text, bold, size: 18 })] })] });
}

export async function exportReportToWord(title: string, batchLabel: string, rows: CandidateReportRow[], settings: OrganizationSettings): Promise<void> {
  const headerRow = new TableRow({
    children: [cell('S.No', true), cell('Name of Trainee', true), cell('Batch', true), cell('Present', true), cell('Absent', true), cell('Leave', true), cell('Att. %', true)]
  });
  const dataRows = rows.map((r, idx) => new TableRow({
    children: [cell(String(idx + 1)), cell(r.candidate.name), cell(r.candidate.batch), cell(String(r.stats.present)), cell(String(r.stats.absent)), cell(String(r.stats.leave)), cell(`${r.stats.percentage}%`)]
  }));

  const doc = new Document({
    sections: [{
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: settings.orgName, bold: true, size: 28 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${settings.instituteName}, ${settings.address}`, size: 20 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 }, children: [new TextRun({ text: `${title} – ${batchLabel}`, bold: true, size: 22 })] }),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...dataRows] }),
        new Paragraph({ spacing: { before: 400 }, children: [new TextRun({ text: 'Signature of Trainer with Date: ______________________        Signature of Head of Institution: ______________________', size: 18 })] })
      ]
    }]
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.docx`);
}

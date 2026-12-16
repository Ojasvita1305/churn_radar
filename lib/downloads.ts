import { excelSafe } from './excel-safe';
import {
  BY_ISSUE_HEAD,
  CUSTOMERS_HEAD,
  FAILED_HEAD,
  NEW_ISSUES_HEAD,
  PRIORITY_HEAD,
  REPORT_NOTICE,
  REPORT_SUBTITLE,
  TOTALS_HEAD,
  byIssueRows,
  customerRows,
  failedRows,
  newIssueRows,
  priorityRows,
  totalsRows,
  type ReportCell,
} from './report';
import type { Summary } from './types';

export type DownloadFormat = 'xlsx' | 'docx' | 'pdf';

export function summaryFilename(summary: Summary, extension: DownloadFormat): string {
  return `churn-radar-summary-${summary.asOf}.${extension}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function summarySheetAoa(summary: Summary): ReportCell[][] {
  return [
    ['Churn Radar Summary'],
    [REPORT_NOTICE],
    [REPORT_SUBTITLE],
    ['As of', summary.asOf],
    [],
    ['Totals'],
    TOTALS_HEAD,
    ...totalsRows(summary),
    [],
    ['Customers by priority'],
    PRIORITY_HEAD,
    ...priorityRows(summary),
  ];
}

async function buildExcel(summary: Summary): Promise<Blob> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();

  const addSheet = (name: string, rows: ReportCell[][], widths: number[]) => {
    const safeRows = rows.map((row) => row.map((cell) => excelSafe(cell)));
    const sheet = XLSX.utils.aoa_to_sheet(safeRows);
    sheet['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  };

  const customers = customerRows(summary);
  const newIssues = newIssueRows(summary);
  const failed = failedRows(summary);

  addSheet('Summary', summarySheetAoa(summary), [44, 14]);
  addSheet('By issue', [BY_ISSUE_HEAD, ...byIssueRows(summary)], [66, 10, 12]);
  addSheet(
    'Customers',
    [CUSTOMERS_HEAD, ...(customers.length > 0 ? customers : [['None.']])],
    [12, 10, 8, 46, 10, 8, 62, 62],
  );
  addSheet(
    'New issues',
    [NEW_ISSUES_HEAD, ...(newIssues.length > 0 ? newIssues : [['None.']])],
    [12, 42, 11, 72],
  );
  addSheet(
    'Not analysed',
    [FAILED_HEAD, ...(failed.length > 0 ? failed : [['None.']])],
    [12, 72],
  );

  const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  return new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function buildWord(summary: Summary): Promise<Blob> {
  const {
    Document,
    HeadingLevel,
    Packer,
    PageOrientation,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const textCell = (value: ReportCell, header: boolean, widthPct: number) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: header
        ? { type: ShadingType.CLEAR, color: 'auto', fill: '0F766E' }
        : undefined,
      margins: { top: 60, bottom: 60, left: 80, right: 80 },
      children: [
        new Paragraph({
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: String(value ?? ''),
              bold: header,
              size: 16,
              color: header ? 'FFFFFF' : '0F172A',
            }),
          ],
        }),
      ],
    });

  const makeTable = (head: string[], body: ReportCell[][], widths: number[]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          children: head.map((label, i) => textCell(label, true, widths[i])),
        }),
        ...body.map(
          (row) =>
            new TableRow({
              children: row.map((value, i) => textCell(value, false, widths[i])),
            }),
        ),
      ],
    });

  const heading = (text: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_3,
      spacing: { before: 180, after: 80 },
      children: [new TextRun({ text, bold: true, size: 24, color: '0F172A' })],
    });

  const none = () =>
    new Paragraph({
      spacing: { after: 80 },
      children: [new TextRun({ text: 'None.', italics: true, size: 18, color: '475569' })],
    });

  const customers = customerRows(summary);
  const newIssues = newIssueRows(summary);
  const failed = failedRows(summary);

  const children = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: 'Churn Radar Summary', bold: true, size: 36, color: '0F172A' })],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({ text: REPORT_NOTICE, bold: true, size: 18, color: 'B45309' }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `${REPORT_SUBTITLE} As of ${summary.asOf}.`,
          size: 18,
          color: '475569',
        }),
      ],
    }),
    heading('Totals'),
    makeTable(TOTALS_HEAD, totalsRows(summary), [70, 30]),
    heading('Customers by priority'),
    makeTable(PRIORITY_HEAD, priorityRows(summary), [70, 30]),
    heading('By issue'),
    makeTable(BY_ISSUE_HEAD, byIssueRows(summary), [70, 15, 15]),
    heading('Customers'),
    ...(customers.length > 0
      ? [makeTable(CUSTOMERS_HEAD, customers, [9, 9, 7, 20, 7, 7, 20, 21])]
      : [none()]),
    heading('New issues'),
    ...(newIssues.length > 0
      ? [makeTable(NEW_ISSUES_HEAD, newIssues, [10, 24, 10, 56])]
      : [none()]),
    heading('Not analysed'),
    ...(failed.length > 0 ? [makeTable(FAILED_HEAD, failed, [12, 88])] : [none()]),
  ];

  const document = new Document({
    creator: 'Churn Radar',
    title: 'Churn Radar Summary',
    description: REPORT_NOTICE,
    sections: [
      {
        properties: {
          page: { size: { orientation: PageOrientation.LANDSCAPE } },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(document);
}

/** jsPDF core fonts use WinAnsi; normalise common typographic characters. */
function pdfText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '?');
}

async function buildPdf(summary: Summary): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 12;
  let y = 15;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Churn Radar Summary', margin, y);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 83, 9);
  doc.text(REPORT_NOTICE, margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`${REPORT_SUBTITLE} As of ${summary.asOf}.`, margin, y);
  y += 4;

  const drawTable = (
    title: string,
    head: string[],
    body: ReportCell[][],
    columnStyles?: Record<number, { cellWidth: number }>,
  ) => {
    if (y > 168) {
      doc.addPage();
      y = 15;
    }
    y += 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(title), margin, y);
    y += 3;

    if (body.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text('None.', margin, y + 4);
      y += 9;
      return;
    }

    autoTable(doc, {
      startY: y,
      head: [head.map(pdfText)],
      body: body.map((row) => row.map((cell) => pdfText(String(cell ?? '')))),
      theme: 'grid',
      margin: { left: margin, right: margin, bottom: 12 },
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 1.5,
        overflow: 'linebreak',
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [15, 118, 110],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles,
    });

    const lastY =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;
    y = lastY + 4;
  };

  drawTable('Totals', TOTALS_HEAD, totalsRows(summary), { 0: { cellWidth: 200 }, 1: { cellWidth: 73 } });
  drawTable('Customers by priority', PRIORITY_HEAD, priorityRows(summary), {
    0: { cellWidth: 200 },
    1: { cellWidth: 73 },
  });
  drawTable('By issue', BY_ISSUE_HEAD, byIssueRows(summary), {
    0: { cellWidth: 205 },
    1: { cellWidth: 28 },
    2: { cellWidth: 40 },
  });
  drawTable('Customers', CUSTOMERS_HEAD, customerRows(summary), {
    0: { cellWidth: 18 },
    1: { cellWidth: 17 },
    2: { cellWidth: 12 },
    3: { cellWidth: 48 },
    4: { cellWidth: 15 },
    5: { cellWidth: 14 },
    6: { cellWidth: 75 },
    7: { cellWidth: 74 },
  });
  drawTable('New issues', NEW_ISSUES_HEAD, newIssueRows(summary), {
    0: { cellWidth: 20 },
    1: { cellWidth: 72 },
    2: { cellWidth: 24 },
    3: { cellWidth: 157 },
  });
  drawTable('Not analysed', FAILED_HEAD, failedRows(summary), {
    0: { cellWidth: 24 },
    1: { cellWidth: 249 },
  });

  return doc.output('blob');
}

/** Builds the chosen file in the browser from the summary object. */
export async function downloadSummary(format: DownloadFormat, summary: Summary): Promise<void> {
  const blob =
    format === 'xlsx'
      ? await buildExcel(summary)
      : format === 'docx'
        ? await buildWord(summary)
        : await buildPdf(summary);
  triggerBlobDownload(blob, summaryFilename(summary, format));
}

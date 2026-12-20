import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FinanceTransactionWithBalance, MosqueProfile } from '../types/mosque';
import { formatDateIndo, formatDateShort, formatRupiah } from './islamicDates';
import {
  F4_HEIGHT_MM,
  F4_WIDTH_MM,
  KOP_SURAT_FALLBACK_LINES,
  PAGE_MARGIN_MM,
  loadKopLogoDataUrl,
  loadPlusJakartaSansFonts,
} from './kopSurat';

export interface ParsedImportRow {
  no: number;
  date: string;
  description: string;
  income: number;
  expense: number;
  balance: number;
}

const INDO_MONTH_MAP: Record<string, string> = {
  januari: '01',
  jan: '01',
  februari: '02',
  feb: '02',
  maret: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  juni: '06',
  jun: '06',
  juli: '07',
  jul: '07',
  agustus: '08',
  agu: '08',
  ags: '08',
  september: '09',
  sep: '09',
  oktober: '10',
  okt: '10',
  november: '11',
  nov: '11',
  desember: '12',
  des: '12',
};

/**
 * Generates and downloads an Excel (.xlsx) import template matching the Keuangan display table columns:
 * No | Tanggal | Uraian | Masuk | Keluar | Saldo
 */
export function downloadExcelTemplate(ledgerTitle: string): void {
  const templateRows = [
    {
      No: 1,
      Tanggal: '2026-12-18',
      Uraian: 'Contoh: Infaq Kotak Amal Sholat Jumat',
      Masuk: 1500000,
      Keluar: 0,
      Saldo: 1500000,
    },
    {
      No: 2,
      Tanggal: '2026-12-19',
      Uraian: 'Contoh: Pembelian Perlengkapan Kebersihan Masjid',
      Masuk: 0,
      Keluar: 250000,
      Saldo: 1250000,
    },
    {
      No: 3,
      Tanggal: '2026-12-20',
      Uraian: 'Contoh: Donatur Tetap Dk. Paten',
      Masuk: 500000,
      Keluar: 0,
      Saldo: 1750000,
    },
  ];

  const guideRows = [
    { Kolom: 'No', Keterangan: 'Nomor urut baris (1, 2, 3, dst. — opsional saat import).' },
    { Kolom: 'Tanggal', Keterangan: 'Gunakan format YYYY-MM-DD (misal 2026-12-18), DD/MM/YYYY, atau tanggal Excel standar.' },
    { Kolom: 'Uraian', Keterangan: 'Keterangan transaksi masuk atau keluar (maksimal 300 karakter).' },
    { Kolom: 'Masuk', Keterangan: 'Nominal pemasukan dalam Rupiah (isi 0 jika pengeluaran).' },
    { Kolom: 'Keluar', Keterangan: 'Nominal pengeluaran dalam Rupiah (isi 0 jika pemasukan).' },
    { Kolom: 'Saldo', Keterangan: 'Saldo berjalan (opsional — sistem menghitung ulang saldo otomatis sesuai urutan tanggal).' },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(templateRows);
  wsData['!cols'] = [
    { wch: 6 },
    { wch: 15 },
    { wch: 46 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, 'Laporan Keuangan');

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 16 }, { wch: 74 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Pengisian');

  const safeSlug = ledgerTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  XLSX.writeFile(wb, `Template_Import_${safeSlug}_Baitul_Mahmud.xlsx`);
}

function normalizeExcelDate(val: unknown): string | null {
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && val > 1000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const dmy = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    const indo = trimmed.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
    if (indo && INDO_MONTH_MAP[indo[2]]) {
      return `${indo[3]}-${INDO_MONTH_MAP[indo[2]]}-${indo[1].padStart(2, '0')}`;
    }
  }
  return null;
}

function parseNumericCell(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (typeof val === 'string') {
    let s = val.trim();
    if (!s || s === '-') return 0;
    s = s.replace(/rp\.?/gi, '').replace(/\s+/g, '');
    const hasDot = s.includes('.');
    const hasComma = s.includes(',');
    if (hasDot && hasComma) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (hasDot) {
      if (/\.\d{3}(\.|$)/.test(s)) {
        s = s.replace(/\./g, '');
      }
    } else if (hasComma) {
      if (/,\d{3}(,|$)/.test(s)) {
        s = s.replace(/,/g, '');
      } else {
        s = s.replace(',', '.');
      }
    }
    const cleaned = s.replace(/[^0-9.-]/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
  }
  return 0;
}

/**
 * Parses an uploaded Excel (.xlsx/.xls/.csv) file into validated transaction rows.
 * Supports both the 6-column table template (No, Tanggal, Uraian, Masuk, Keluar, Saldo),
 * exported reports with Kop header rows, and legacy 4-column templates.
 */
export async function parseExcelTransactions(file: File): Promise<{
  rows: ParsedImportRow[];
  skippedCount: number;
}> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel tidak memiliki sheet yang valid.');
  }

  const sheet = wb.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  // Locate header row dynamically (allows Kop rows above table or row 0 header)
  let headerRowIdx = -1;
  let colMap = {
    no: -1,
    date: -1,
    desc: -1,
    income: -1,
    expense: -1,
    balance: -1,
  };

  for (let r = 0; r < Math.min(matrix.length, 20); r++) {
    const row = matrix[r] ?? [];
    const normalizedCells = row.map((c) => String(c ?? '').trim().toLowerCase());
    const dateIdx = normalizedCells.findIndex(
      (h) => h === 'tanggal' || h === 'date' || h === 'tgl',
    );
    const descIdx = normalizedCells.findIndex(
      (h) =>
        h === 'uraian' ||
        h === 'keterangan' ||
        h === 'deskripsi' ||
        h === 'description',
    );
    if (dateIdx !== -1 && descIdx !== -1) {
      headerRowIdx = r;
      colMap = {
        no: normalizedCells.findIndex((h) => h === 'no' || h === 'no.'),
        date: dateIdx,
        desc: descIdx,
        income: normalizedCells.findIndex((h) =>
          /^(masuk|pemasukan|debet|income)(\s*\(rp\))?$/.test(h),
        ),
        expense: normalizedCells.findIndex((h) =>
          /^(keluar|pengeluaran|kredit|expense)(\s*\(rp\))?$/.test(h),
        ),
        balance: normalizedCells.findIndex((h) =>
          /^(saldo|balance)(\s*\(rp\))?$/.test(h),
        ),
      };
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Header kolom tidak ditemukan. Pastikan terdapat kolom Tanggal, Uraian, Masuk, dan Keluar.',
    );
  }

  const rows: ParsedImportRow[] = [];
  let skippedCount = 0;
  let running = 0;

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const nonEmpty = row.some((c) => String(c ?? '').trim() !== '');
    if (!nonEmpty) continue;

    const rawDesc = String(row[colMap.desc] ?? '').trim();
    if (/^total/i.test(rawDesc)) continue;

    const date = normalizeExcelDate(row[colMap.date]);
    const description = rawDesc.slice(0, 300);
    const income = colMap.income >= 0 ? parseNumericCell(row[colMap.income]) : 0;
    const expense = colMap.expense >= 0 ? parseNumericCell(row[colMap.expense]) : 0;

    if (!date || !description || (income === 0 && expense === 0)) {
      skippedCount += 1;
      continue;
    }

    const parsedNo =
      colMap.no >= 0 ? parseNumericCell(row[colMap.no]) : 0;
    running += income - expense;
    const parsedBalance =
      colMap.balance >= 0 && String(row[colMap.balance] ?? '').trim() !== ''
        ? parseNumericCell(row[colMap.balance])
        : running;

    rows.push({
      no: parsedNo > 0 ? parsedNo : rows.length + 1,
      date,
      description,
      income,
      expense,
      balance: parsedBalance,
    });
  }

  return { rows, skippedCount };
}

/**
 * Exports the current ledger transactions (with No, Tanggal, Uraian, Masuk, Keluar, Saldo) to Excel (.xlsx).
 */
export function exportFinanceToExcel(params: {
  profile: MosqueProfile;
  ledgerTitle: string;
  transactions: FinanceTransactionWithBalance[];
  totalIncome: number;
  totalExpense: number;
  finalBalance: number;
}): void {
  const { profile, ledgerTitle, transactions, totalIncome, totalExpense, finalBalance } = params;

  const sheetData: (string | number)[][] = [
    [KOP_SURAT_FALLBACK_LINES.titleLine1 + ' ' + KOP_SURAT_FALLBACK_LINES.titleLine2],
    [KOP_SURAT_FALLBACK_LINES.addressLine],
    [KOP_SURAT_FALLBACK_LINES.contactLine],
    [`LAPORAN KEUANGAN: ${ledgerTitle.toUpperCase()}`],
    [`Dicetak pada: ${formatDateIndo(new Date().toISOString().slice(0, 10))}`],
    [],
    ['No', 'Tanggal', 'Uraian', 'Masuk (Rp)', 'Keluar (Rp)', 'Saldo (Rp)'],
    ...transactions.map((tx) => [
      tx.no,
      formatDateShort(tx.date),
      tx.description,
      tx.income,
      tx.expense,
      tx.balance,
    ]),
    [],
    ['', '', 'TOTAL KESELURUHAN', totalIncome, totalExpense, finalBalance],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 14 },
    { wch: 46 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, ledgerTitle.slice(0, 31));
  const safeSlug = ledgerTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Laporan_${safeSlug}_Baitul_Mahmud_${today}.xlsx`);
}

export interface RekapFinanceRow {
  no: number;
  ledgerId: string;
  title: string;
  income: number;
  expense: number;
  balance: number;
  txCount: number;
}

const PDF_FONT_FAMILY = 'PlusJakartaSans';

async function registerPdfFont(doc: jsPDF): Promise<string> {
  const fonts = await loadPlusJakartaSansFonts();
  if (!fonts) return 'helvetica';
  doc.addFileToVFS('PlusJakartaSans-Regular.ttf', fonts.regular);
  doc.addFont('PlusJakartaSans-Regular.ttf', PDF_FONT_FAMILY, 'normal');
  doc.addFileToVFS('PlusJakartaSans-Bold.ttf', fonts.bold);
  doc.addFont('PlusJakartaSans-Bold.ttf', PDF_FONT_FAMILY, 'bold');
  return PDF_FONT_FAMILY;
}

/**
 * Draws the official Masjid Baitul Mahmud Kop Surat with a compact, proportional logo
 * alongside centered Plus Jakarta Sans text and a pure vector thick-over-thin double
 * horizontal bar spanning the full content width flush with tables below.
 */
async function drawPdfKopSurat(
  doc: jsPDF,
  margin: number,
  fontName: string,
  profile: MosqueProfile,
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const kopLogoDataUrl = await loadKopLogoDataUrl();
  const logoSrc = profile.logoDataUrl || kopLogoDataUrl;

  const logoSize = 15; // Compact 15 x 15 mm emblem
  const logoY = margin + 1;
  if (logoSrc) {
    const imgFormat = logoSrc.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
    try {
      doc.addImage(logoSrc, imgFormat, margin + 2, logoY, logoSize, logoSize, undefined, 'FAST');
    } catch {
      // Ignore unreadable custom image and continue drawing text letterhead cleanly
    }
  }

  doc.setFont(fontName, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 81, 50);
  doc.text(KOP_SURAT_FALLBACK_LINES.titleLine1, pageWidth / 2, margin + 4.5, { align: 'center' });

  doc.setFontSize(14.5);
  doc.setTextColor(17, 24, 39);
  doc.text(KOP_SURAT_FALLBACK_LINES.titleLine2, pageWidth / 2, margin + 10.5, { align: 'center' });

  doc.setFont(fontName, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(41, 37, 36);
  doc.text(KOP_SURAT_FALLBACK_LINES.addressLine, pageWidth / 2, margin + 14.7, { align: 'center' });

  doc.setFont(fontName, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(68, 64, 60);
  doc.text(KOP_SURAT_FALLBACK_LINES.contactLine, pageWidth / 2, margin + 18.4, { align: 'center' });

  const lineY = margin + 21;

  // Full-width double horizontal black bar (flush with left & right content margins)
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.8);
  doc.line(margin, lineY, pageWidth - margin, lineY);
  doc.setLineWidth(0.3);
  doc.line(margin, lineY + 1.2, pageWidth - margin, lineY + 1.2);

  return lineY + 7;
}

/**
 * Exports the current ledger report to a formal F4 (215 x 330 mm) PDF document
 * with 1 cm (10 mm) margins on all sides, official Kop Surat, & Signature block.
 */
export async function exportFinanceToPdf(params: {
  profile: MosqueProfile;
  ledgerTitle: string;
  transactions: FinanceTransactionWithBalance[];
  totalIncome: number;
  totalExpense: number;
  finalBalance: number;
  ketuaName?: string;
  bendaharaName?: string;
}): Promise<void> {
  const {
    profile,
    ledgerTitle,
    transactions,
    totalIncome,
    totalExpense,
    finalBalance,
    ketuaName = 'Ketua Takmir',
    bendaharaName = 'Bendahara',
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [F4_WIDTH_MM, F4_HEIGHT_MM],
  });
  const margin = PAGE_MARGIN_MM;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2; // 195 mm

  const fontName = await registerPdfFont(doc);
  const cursorY = await drawPdfKopSurat(doc, margin, fontName, profile);

  // Report Title
  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text(`LAPORAN KEUANGAN — ${ledgerTitle.toUpperCase()}`, pageWidth / 2, cursorY, {
    align: 'center',
  });

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  const todayStr = new Date().toISOString().slice(0, 10);
  doc.text(
    `${profile.name} · Tanggal Cetak: ${formatDateIndo(todayStr)}`,
    pageWidth / 2,
    cursorY + 4.8,
    { align: 'center' },
  );

  // Summary Box
  const summaryY = cursorY + 8.5;
  doc.setFillColor(250, 249, 245);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(margin, summaryY, contentWidth, 14, 1.5, 1.5, 'FD');

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text('Total Pemasukan:', margin + 4, summaryY + 5.2);
  doc.text('Total Pengeluaran:', margin + contentWidth * 0.35, summaryY + 5.2);
  doc.text('Saldo Akhir:', margin + contentWidth * 0.7, summaryY + 5.2);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 81, 50);
  doc.text(formatRupiah(totalIncome), margin + 4, summaryY + 10.6);
  doc.setTextColor(185, 28, 28);
  doc.text(formatRupiah(totalExpense), margin + contentWidth * 0.35, summaryY + 10.6);
  doc.setTextColor(28, 25, 23);
  doc.text(formatRupiah(finalBalance), margin + contentWidth * 0.7, summaryY + 10.6);

  // Table
  const tableRows = transactions.map((tx) => [
    String(tx.no),
    formatDateShort(tx.date),
    tx.description,
    tx.income > 0 ? formatRupiah(tx.income) : '-',
    tx.expense > 0 ? formatRupiah(tx.expense) : '-',
    formatRupiah(tx.balance),
  ]);

  autoTable(doc, {
    startY: summaryY + 18,
    head: [['No', 'Tanggal', 'Uraian', 'Masuk', 'Keluar', 'Saldo']],
    body: tableRows,
    foot: [
      [
        '',
        '',
        'TOTAL',
        formatRupiah(totalIncome),
        formatRupiah(totalExpense),
        formatRupiah(finalBalance),
      ],
    ],
    theme: 'grid',
    styles: {
      font: fontName,
      fontSize: 8.2,
      cellPadding: 2.4,
      textColor: [28, 25, 23],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      font: fontName,
      fillColor: [232, 243, 238],
      textColor: [11, 61, 37],
      fontStyle: 'bold',
      halign: 'center',
      lineColor: [15, 81, 50],
      lineWidth: 0.3,
    },
    footStyles: {
      font: fontName,
      fillColor: [245, 245, 244],
      textColor: [28, 25, 23],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 22 },
      2: { halign: 'left' },
      3: { halign: 'right', cellWidth: 30 },
      4: { halign: 'right', cellWidth: 30 },
      5: { halign: 'right', cellWidth: 32 },
    },
    margin: { top: margin, right: margin, bottom: margin, left: margin },
  });

  // Signature block (always fits on page; adds new F4 page if needed)
  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  let sigY = finalY + 14;
  if (sigY + 34 > pageHeight - margin) {
    doc.addPage([F4_WIDTH_MM, F4_HEIGHT_MM], 'portrait');
    sigY = margin + 12;
  }

  const leftCenterX = margin + contentWidth * 0.25;
  const rightCenterX = margin + contentWidth * 0.75;
  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(28, 25, 23);
  doc.text('Mengetahui,', leftCenterX, sigY + 5, { align: 'center' });
  doc.text(`Limpung, ${formatDateIndo(todayStr)}`, rightCenterX, sigY, { align: 'center' });
  doc.text('Ketua Takmir Masjid', leftCenterX, sigY + 10, { align: 'center' });
  doc.text('Bendahara Masjid', rightCenterX, sigY + 10, { align: 'center' });

  doc.setFont(fontName, 'bold');
  doc.text(`( ${ketuaName} )`, leftCenterX, sigY + 29, { align: 'center' });
  doc.text(`( ${bendaharaName} )`, rightCenterX, sigY + 29, { align: 'center' });

  const safeSlug = ledgerTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`Laporan_${safeSlug}_Baitul_Mahmud_${todayStr}.pdf`);
}

/**
 * Exports the consolidated Rekap Keuangan summary (No, Uraian, Masuk, Keluar, Saldo) to Excel (.xlsx).
 */
export function exportRekapToExcel(params: {
  periodLabel: string;
  rows: RekapFinanceRow[];
  totalIncome: number;
  totalExpense: number;
  totalBalance: number;
}): void {
  const { periodLabel, rows, totalIncome, totalExpense, totalBalance } = params;
  const todayStr = new Date().toISOString().slice(0, 10);

  const sheetData: (string | number)[][] = [
    [KOP_SURAT_FALLBACK_LINES.titleLine1 + ' ' + KOP_SURAT_FALLBACK_LINES.titleLine2],
    [KOP_SURAT_FALLBACK_LINES.addressLine],
    [KOP_SURAT_FALLBACK_LINES.contactLine],
    ['REKAPITULASI KEUANGAN SELURUH UNIT'],
    [`Periode: ${periodLabel} · Dicetak pada: ${formatDateIndo(todayStr)}`],
    [],
    ['No', 'Uraian', 'Masuk (Rp)', 'Keluar (Rp)', 'Saldo (Rp)'],
    ...rows.map((r) => [r.no, r.title, r.income, r.expense, r.balance]),
    [],
    ['', 'TOTAL KESELURUHAN', totalIncome, totalExpense, totalBalance],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = [{ wch: 6 }, { wch: 44 }, { wch: 20 }, { wch: 20 }, { wch: 22 }];

  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Keuangan');
  XLSX.writeFile(wb, `Rekap_Keuangan_Baitul_Mahmud_${todayStr}.xlsx`);
}

/**
 * Exports the consolidated Rekap Keuangan summary to a formal F4 (215 x 330 mm) PDF
 * with 1 cm (10 mm) margins on all sides and the official Kop Surat.
 */
export async function exportRekapToPdf(params: {
  profile: MosqueProfile;
  periodLabel: string;
  rows: RekapFinanceRow[];
  totalIncome: number;
  totalExpense: number;
  totalBalance: number;
  ketuaName?: string;
  bendaharaName?: string;
}): Promise<void> {
  const {
    profile,
    periodLabel,
    rows,
    totalIncome,
    totalExpense,
    totalBalance,
    ketuaName = 'Ketua Takmir',
    bendaharaName = 'Bendahara',
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [F4_WIDTH_MM, F4_HEIGHT_MM],
  });
  const margin = PAGE_MARGIN_MM;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;

  const fontName = await registerPdfFont(doc);
  const cursorY = await drawPdfKopSurat(doc, margin, fontName, profile);
  const todayStr = new Date().toISOString().slice(0, 10);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('REKAPITULASI KEUANGAN MASJID', pageWidth / 2, cursorY, { align: 'center' });

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  doc.text(
    `${profile.name} · ${periodLabel} · Dicetak: ${formatDateIndo(todayStr)}`,
    pageWidth / 2,
    cursorY + 4.8,
    { align: 'center' },
  );

  const summaryY = cursorY + 8.5;
  doc.setFillColor(250, 249, 245);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(margin, summaryY, contentWidth, 14, 1.5, 1.5, 'FD');

  doc.setFont(fontName, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text('Total Pemasukan:', margin + 4, summaryY + 5.2);
  doc.text('Total Pengeluaran:', margin + contentWidth * 0.35, summaryY + 5.2);
  doc.text('Total Saldo Gabungan:', margin + contentWidth * 0.7, summaryY + 5.2);

  doc.setFont(fontName, 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 81, 50);
  doc.text(formatRupiah(totalIncome), margin + 4, summaryY + 10.6);
  doc.setTextColor(185, 28, 28);
  doc.text(formatRupiah(totalExpense), margin + contentWidth * 0.35, summaryY + 10.6);
  doc.setTextColor(28, 25, 23);
  doc.text(formatRupiah(totalBalance), margin + contentWidth * 0.7, summaryY + 10.6);

  autoTable(doc, {
    startY: summaryY + 18,
    head: [['No', 'Uraian', 'Masuk', 'Keluar', 'Saldo']],
    body: rows.map((r) => [
      String(r.no),
      r.title,
      formatRupiah(r.income),
      formatRupiah(r.expense),
      formatRupiah(r.balance),
    ]),
    foot: [
      [
        '',
        'TOTAL KESELURUHAN',
        formatRupiah(totalIncome),
        formatRupiah(totalExpense),
        formatRupiah(totalBalance),
      ],
    ],
    theme: 'grid',
    styles: {
      font: fontName,
      fontSize: 8.6,
      cellPadding: 2.6,
      textColor: [28, 25, 23],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      font: fontName,
      fillColor: [232, 243, 238],
      textColor: [11, 61, 37],
      fontStyle: 'bold',
      halign: 'center',
      lineColor: [15, 81, 50],
      lineWidth: 0.3,
    },
    footStyles: {
      font: fontName,
      fillColor: [245, 245, 244],
      textColor: [28, 25, 23],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      1: { halign: 'left' },
      2: { halign: 'right', cellWidth: 36 },
      3: { halign: 'right', cellWidth: 36 },
      4: { halign: 'right', cellWidth: 38 },
    },
    margin: { top: margin, right: margin, bottom: margin, left: margin },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  let sigY = finalY + 14;
  if (sigY + 34 > pageHeight - margin) {
    doc.addPage([F4_WIDTH_MM, F4_HEIGHT_MM], 'portrait');
    sigY = margin + 12;
  }

  const leftCenterX = margin + contentWidth * 0.25;
  const rightCenterX = margin + contentWidth * 0.75;
  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(28, 25, 23);
  doc.text('Mengetahui,', leftCenterX, sigY + 5, { align: 'center' });
  doc.text(`Limpung, ${formatDateIndo(todayStr)}`, rightCenterX, sigY, { align: 'center' });
  doc.text('Ketua Takmir Masjid', leftCenterX, sigY + 10, { align: 'center' });
  doc.text('Bendahara Masjid', rightCenterX, sigY + 10, { align: 'center' });

  doc.setFont(fontName, 'bold');
  doc.text(`( ${ketuaName} )`, leftCenterX, sigY + 29, { align: 'center' });
  doc.text(`( ${bendaharaName} )`, rightCenterX, sigY + 29, { align: 'center' });

  doc.save(`Rekap_Keuangan_Baitul_Mahmud_${todayStr}.pdf`);
}

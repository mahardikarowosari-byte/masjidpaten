import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  FileDown,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import type {
  BoardMember,
  FinanceLedger,
  FinanceTransaction,
  MosqueProfile,
} from '../types/mosque';
import { formatDateIndo, formatRupiah } from '../utils/islamicDates';
import {
  exportRekapToExcel,
  exportRekapToPdf,
  type RekapFinanceRow,
} from '../utils/financeExport';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { notifySuccess } from '../utils/alerts';

interface RekapKeuanganViewProps {
  profile: MosqueProfile;
  boardMembers: BoardMember[];
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  onOpenLedger: (ledgerId: string) => void;
}

const BULAN_OPTIONS = [
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

type PeriodMode = 'all' | 'month' | 'year' | 'range';

export const RekapKeuanganView: React.FC<RekapKeuanganViewProps> = ({
  profile,
  boardMembers,
  ledgers,
  transactionsByLedger,
  onOpenLedger,
}) => {
  const now = new Date();
  const [periodMode, setPeriodMode] = useState<PeriodMode>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    String(now.getMonth() + 1).padStart(2, '0'),
  );
  const [selectedYear, setSelectedYear] = useState<string>(String(now.getFullYear()));
  const [rangeStart, setRangeStart] = useState<string>(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`,
  );
  const [rangeEnd, setRangeEnd] = useState<string>(now.toISOString().slice(0, 10));

  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    Object.values(transactionsByLedger).forEach((list) => {
      list.forEach((tx) => {
        const y = tx.date?.slice(0, 4);
        if (y && /^\d{4}$/.test(y)) years.add(y);
      });
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [transactionsByLedger]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'month') {
      const mLabel =
        BULAN_OPTIONS.find((b) => b.value === selectedMonth)?.label ?? selectedMonth;
      return `Bulan ${mLabel} ${selectedYear}`;
    }
    if (periodMode === 'year') {
      return `Tahun ${selectedYear}`;
    }
    if (periodMode === 'range') {
      return `Periode ${rangeStart ? formatDateIndo(rangeStart) : '-'} s.d. ${
        rangeEnd ? formatDateIndo(rangeEnd) : '-'
      }`;
    }
    return 'Semua Periode';
  }, [periodMode, selectedMonth, selectedYear, rangeStart, rangeEnd]);

  // Automatically aggregate totals from every finance ledger unit
  const { rows, totalIncome, totalExpense, totalBalance } = useMemo(() => {
    const sortedLedgers = [...ledgers].sort((a, b) => a.orderIndex - b.orderIndex);
    let grandInc = 0;
    let grandExp = 0;

    const aggregated: RekapFinanceRow[] = sortedLedgers.map((ledger, idx) => {
      const txs = transactionsByLedger[ledger.id] ?? [];
      const filtered = txs.filter((tx) => {
        if (periodMode === 'month') {
          return tx.date.startsWith(`${selectedYear}-${selectedMonth}`);
        }
        if (periodMode === 'year') {
          return tx.date.startsWith(`${selectedYear}-`);
        }
        if (periodMode === 'range') {
          if (rangeStart && tx.date < rangeStart) return false;
          if (rangeEnd && tx.date > rangeEnd) return false;
          return true;
        }
        return true;
      });

      const income = filtered.reduce((acc, tx) => acc + (Number(tx.income) || 0), 0);
      const expense = filtered.reduce((acc, tx) => acc + (Number(tx.expense) || 0), 0);
      const balance = income - expense;

      grandInc += income;
      grandExp += expense;

      return {
        no: idx + 1,
        ledgerId: ledger.id,
        title: ledger.title,
        income,
        expense,
        balance,
        txCount: filtered.length,
      };
    });

    return {
      rows: aggregated,
      totalIncome: grandInc,
      totalExpense: grandExp,
      totalBalance: grandInc - grandExp,
    };
  }, [ledgers, transactionsByLedger, periodMode, selectedMonth, selectedYear, rangeStart, rangeEnd]);

  const ketuaName =
    boardMembers.find((m) => /ketua takmir/i.test(m.roleTitle) && !/wakil/i.test(m.roleTitle))
      ?.name ?? 'Ketua Takmir';
  const bendaharaName =
    boardMembers.find((m) => /bendahara/i.test(m.roleTitle))?.name ?? 'Bendahara';

  const handleExportExcel = async () => {
    exportRekapToExcel({
      periodLabel,
      rows,
      totalIncome,
      totalExpense,
      totalBalance,
    });
    await notifySuccess(
      'Eksport Excel Berhasil',
      'Rekap keuangan seluruh unit telah diunduh dalam format .xlsx.',
    );
  };

  const handleExportPdf = async () => {
    await exportRekapToPdf({
      profile,
      periodLabel,
      rows,
      totalIncome,
      totalExpense,
      totalBalance,
      ketuaName,
      bendaharaName,
    });
    await notifySuccess(
      'Eksport PDF Berhasil',
      'Rekap keuangan seluruh unit telah diunduh dalam format PDF (F4).',
    );
  };

  const handlePrint = async () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const bodyRowsHtml =
      rows.length === 0
        ? `<tr><td colspan="5" class="text-center" style="padding:16px;color:#57534e;">Belum ada unit keuangan.</td></tr>`
        : rows
            .map(
              (r) => `
                <tr>
                  <td class="text-center">${r.no}</td>
                  <td>${escapeHtml(r.title)}</td>
                  <td class="text-right tabular text-green">${escapeHtml(formatRupiah(r.income))}</td>
                  <td class="text-right tabular text-red">${escapeHtml(formatRupiah(r.expense))}</td>
                  <td class="text-right tabular" style="font-weight:700;">${escapeHtml(formatRupiah(r.balance))}</td>
                </tr>
              `,
            )
            .join('');

    const bodyHtml = `
      <div class="summary-grid">
        <div class="summary-box">
          <div class="summary-label">Total Pemasukan Seluruh Unit</div>
          <div class="summary-val text-green">${escapeHtml(formatRupiah(totalIncome))}</div>
        </div>
        <div class="summary-box">
          <div class="summary-label">Total Pengeluaran Seluruh Unit</div>
          <div class="summary-val text-red">${escapeHtml(formatRupiah(totalExpense))}</div>
        </div>
        <div class="summary-box">
          <div class="summary-label">Total Saldo Gabungan</div>
          <div class="summary-val">${escapeHtml(formatRupiah(totalBalance))}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th class="text-center" style="width:44px">No</th>
            <th>Uraian</th>
            <th class="text-right" style="width:130px">Masuk</th>
            <th class="text-right" style="width:130px">Keluar</th>
            <th class="text-right" style="width:140px">Saldo</th>
          </tr>
        </thead>
        <tbody>${bodyRowsHtml}</tbody>
        <tfoot>
          <tr>
            <td colspan="2" class="text-right">TOTAL KESELURUHAN (${rows.length} Unit Keuangan)</td>
            <td class="text-right tabular text-green">${escapeHtml(formatRupiah(totalIncome))}</td>
            <td class="text-right tabular text-red">${escapeHtml(formatRupiah(totalExpense))}</td>
            <td class="text-right tabular">${escapeHtml(formatRupiah(totalBalance))}</td>
          </tr>
        </tfoot>
      </table>
    `;

    await openPrintTab({
      profile,
      documentTitle: 'Rekapitulasi Keuangan Masjid',
      subtitle: `${periodLabel} · Dicetak pada ${formatDateIndo(todayStr)}`,
      bodyHtml,
      signatures: {
        leftTitle: 'Ketua Takmir Masjid Baitul Mahmud',
        leftName: ketuaName,
        rightDate: `Limpung, ${formatDateIndo(todayStr)}`,
        rightTitle: 'Bendahara Masjid',
        rightName: bendaharaName,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Toolbar */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Rekap Keuangan Masjid
            </h2>
            <p className="text-sm text-stone-600 mt-0.5">
              Ringkasan otomatis total pemasukan, pengeluaran, dan saldo dari setiap unit keuangan yang tersedia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePrint()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-lg transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Period Filter Row */}
        <div className="mt-5 pt-4 border-t border-stone-200 flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600">
            <CalendarRange className="w-4 h-4 text-[#0F5132]" />
            <span>Filter Periode:</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'month', label: 'Bulan' },
                { id: 'year', label: 'Tahun' },
                { id: 'range', label: 'Rentang Tanggal' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  periodMode === opt.id
                    ? 'bg-[#0F5132] text-white border-[#0F5132]'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {periodMode === 'month' && (
            <div className="flex items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              >
                {BULAN_OPTIONS.map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {periodMode === 'year' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}

          {periodMode === 'range' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              />
              <span className="text-stone-500">s.d.</span>
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              />
            </div>
          )}

          <span className="ml-auto text-xs text-stone-500 font-medium">
            Menampilkan: <strong className="text-stone-800">{periodLabel}</strong>
          </span>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">
            Total Pemasukan ({rows.length} Unit)
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono-tabular text-[#0F5132]">
            {formatRupiah(totalIncome)}
          </div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">
            Total Pengeluaran ({rows.length} Unit)
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono-tabular text-red-700">
            {formatRupiah(totalExpense)}
          </div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">
            Total Saldo Gabungan
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono-tabular text-stone-900">
            {formatRupiah(totalBalance)}
          </div>
        </div>
      </div>

      {/* Main Rekap Table: No | Uraian | Masuk | Keluar | Saldo */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#0F5132] text-white text-left">
                <th className="py-3.5 px-4 font-semibold text-center w-14">No</th>
                <th className="py-3.5 px-4 font-semibold">Uraian (Unit Keuangan)</th>
                <th className="py-3.5 px-4 font-semibold text-right w-44">Masuk</th>
                <th className="py-3.5 px-4 font-semibold text-right w-44">Keluar</th>
                <th className="py-3.5 px-4 font-semibold text-right w-48">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-stone-500">
                    Belum ada unit keuangan. Tambahkan tab laporan melalui menu Keuangan.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.ledgerId}
                    className="hover:bg-[#FAF9F5] transition-colors"
                  >
                    <td className="py-3.5 px-4 text-center font-mono-tabular text-stone-600">
                      {row.no}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenLedger(row.ledgerId)}
                        className="group inline-flex items-center gap-2 text-left font-semibold text-stone-900 hover:text-[#0F5132] transition-colors cursor-pointer"
                      >
                        <span>{row.title}</span>
                        <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#0F5132]" />
                      </button>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {row.txCount} transaksi pada {periodLabel.toLowerCase()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#0F5132] whitespace-nowrap">
                      {formatRupiah(row.income)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-red-700 whitespace-nowrap">
                      {formatRupiah(row.expense)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-stone-900 whitespace-nowrap">
                      {formatRupiah(row.balance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="bg-stone-100 border-t-2 border-stone-300 font-bold text-stone-900">
                  <td colSpan={2} className="py-3.5 px-4 text-right uppercase tracking-wide text-xs sm:text-sm">
                    Total Keseluruhan ({rows.length} Unit)
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-[#0F5132] whitespace-nowrap">
                    {formatRupiah(totalIncome)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-red-700 whitespace-nowrap">
                    {formatRupiah(totalExpense)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-stone-900 whitespace-nowrap">
                    {formatRupiah(totalBalance)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  CheckSquare,
  ClipboardList,
  Download,
  Edit2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BoardMember,
  FinanceLedger,
  FinanceTransaction,
  FinanceTransactionWithBalance,
  MosqueProfile,
} from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { confirmAction, notifyError, notifySuccess, notifyWarning } from '../utils/alerts';
import { formatDateIndo, formatDateShort, formatRupiah } from '../utils/islamicDates';
import {
  downloadExcelTemplate,
  exportFinanceToExcel,
  exportFinanceToPdf,
  parseExcelTransactions,
  type ParsedImportRow,
} from '../utils/financeExport';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';
import { RekapKeuanganView } from './RekapKeuanganView';

interface KeuanganViewProps {
  profile: MosqueProfile;
  boardMembers: BoardMember[];
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  onCreateLedger: (ledger: FinanceLedger) => Promise<void>;
  onUpdateLedger: (ledger: FinanceLedger) => Promise<void>;
  onDeleteLedger: (ledgerId: string) => Promise<void>;
  onSaveTransaction: (tx: FinanceTransaction, isEdit: boolean) => Promise<void>;
  onBatchImportTransactions: (ledgerId: string, txs: FinanceTransaction[]) => Promise<void>;
  onDeleteTransaction: (ledgerId: string, txId: string) => Promise<void>;
  onBatchDeleteTransactions: (ledgerId: string, txIds: string[]) => Promise<void>;
  initialLedgerId?: string | null;
  showScrollTop?: boolean;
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

export const KeuanganView: React.FC<KeuanganViewProps> = ({
  profile,
  boardMembers,
  ledgers,
  transactionsByLedger,
  onCreateLedger,
  onUpdateLedger,
  onDeleteLedger,
  onSaveTransaction,
  onBatchImportTransactions,
  onDeleteTransaction,
  onBatchDeleteTransactions,
  initialLedgerId,
  showScrollTop = false,
}) => {
  const [activeLedgerId, setActiveLedgerId] = useState<string>(
    () => initialLedgerId || ledgers[0]?.id || 'kas-masjid',
  );
  const [showRekap, setShowRekap] = useState(false);
  React.useEffect(() => {
    if (initialLedgerId && ledgers.some((l) => l.id === initialLedgerId)) {
      setActiveLedgerId(initialLedgerId);
      setShowRekap(false);
    }
  }, [initialLedgerId, ledgers]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');

  // Period Filters (Bulan, Tahun, Rentang Waktu)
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

  // Row Checkboxes Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  // Transaction Modal State
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [txForm, setTxForm] = useState<{
    date: string;
    description: string;
    kind: 'income' | 'expense';
    amount: string;
  }>({
    date: new Date().toISOString().slice(0, 10),
    description: '',
    kind: 'income',
    amount: '',
  });
  const [savingTx, setSavingTx] = useState(false);

  // Ledger Tab Modal State
  const [tabModalOpen, setTabModalOpen] = useState(false);
  const [editingLedger, setEditingLedger] = useState<FinanceLedger | null>(null);
  const [tabForm, setTabForm] = useState({ title: '', description: '' });
  const [savingTab, setSavingTab] = useState(false);

  // Import Excel Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [skippedRowsCount, setSkippedRowsCount] = useState(0);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const activeLedger = useMemo(() => {
    return ledgers.find((l) => l.id === activeLedgerId) ?? ledgers[0];
  }, [ledgers, activeLedgerId]);

  // Clear checked selections when switching ledger tab
  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeLedgerId]);

  const ketuaName = useMemo(() => {
    return (
      boardMembers.find((m) => m.roleTitle.toLowerCase().includes('ketua takmir'))?.name ??
      'Ketua Takmir'
    );
  }, [boardMembers]);

  const bendaharaName = useMemo(() => {
    return (
      boardMembers.find((m) => m.roleTitle.toLowerCase().includes('bendahara'))?.name ??
      'Bendahara'
    );
  }, [boardMembers]);

  const availableYears = useMemo(() => {
    const years = new Set<string>(['2024', '2025', '2026', '2027', '2028']);
    const raw = activeLedger ? transactionsByLedger[activeLedger.id] ?? [] : [];
    for (const tx of raw) {
      if (tx.date && tx.date.length >= 4) {
        years.add(tx.date.slice(0, 4));
      }
    }
    return Array.from(years).sort();
  }, [activeLedger, transactionsByLedger]);

  // Compute chronological running balance per active ledger
  const { allWithBalance, totalIncome, totalExpense, finalBalance } = useMemo(() => {
    const raw = activeLedger ? transactionsByLedger[activeLedger.id] ?? [] : [];
    const sorted = [...raw].sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    let sumIn = 0;
    let sumOut = 0;

    const withBal: FinanceTransactionWithBalance[] = sorted.map((tx, idx) => {
      const inc = Number(tx.income) || 0;
      const exp = Number(tx.expense) || 0;
      running += inc - exp;
      sumIn += inc;
      sumOut += exp;
      return {
        ...tx,
        no: idx + 1,
        income: inc,
        expense: exp,
        balance: running,
      };
    });

    return {
      allWithBalance: withBal,
      totalIncome: sumIn,
      totalExpense: sumOut,
      finalBalance: running,
    };
  }, [activeLedger, transactionsByLedger]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'all') return 'Semua Periode';
    if (periodMode === 'month') {
      const b = BULAN_OPTIONS.find((m) => m.value === selectedMonth)?.label ?? selectedMonth;
      return `Bulan ${b} ${selectedYear}`;
    }
    if (periodMode === 'year') return `Tahun ${selectedYear}`;
    return `Periode ${formatDateIndo(rangeStart)} s.d. ${formatDateIndo(rangeEnd)}`;
  }, [periodMode, selectedMonth, selectedYear, rangeStart, rangeEnd]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allWithBalance.filter((tx) => {
      if (periodMode === 'month') {
        if (!tx.date.startsWith(`${selectedYear}-${selectedMonth}`)) return false;
      } else if (periodMode === 'year') {
        if (!tx.date.startsWith(`${selectedYear}-`)) return false;
      } else if (periodMode === 'range') {
        if (rangeStart && tx.date < rangeStart) return false;
        if (rangeEnd && tx.date > rangeEnd) return false;
      }

      if (typeFilter === 'income' && tx.income <= 0) return false;
      if (typeFilter === 'expense' && tx.expense <= 0) return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.date.includes(q) ||
        formatDateShort(tx.date).includes(q)
      );
    });
  }, [
    allWithBalance,
    periodMode,
    selectedMonth,
    selectedYear,
    rangeStart,
    rangeEnd,
    search,
    typeFilter,
  ]);

  const filteredTotals = useMemo(() => {
    const inc = filteredTransactions.reduce((acc, t) => acc + t.income, 0);
    const exp = filteredTransactions.reduce((acc, t) => acc + t.expense, 0);
    const lastBal =
      filteredTransactions.length > 0
        ? filteredTransactions[filteredTransactions.length - 1].balance
        : 0;
    return { inc, exp, net: inc - exp, lastBal };
  }, [filteredTransactions]);

  // --- Checkbox Selection Helpers ---
  const allVisibleSelected =
    filteredTransactions.length > 0 &&
    filteredTransactions.every((tx) => selectedIds.has(tx.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTransactions.map((t) => t.id)));
    }
  };

  const toggleRowCheckbox = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRows = useMemo(() => {
    return filteredTransactions.filter((tx) => selectedIds.has(tx.id));
  }, [filteredTransactions, selectedIds]);

  // --- Ledger Tab Handlers ---
  const openNewTabModal = () => {
    setEditingLedger(null);
    setTabForm({ title: '', description: '' });
    setTabModalOpen(true);
  };

  const openEditTabModal = (ledger: FinanceLedger) => {
    setEditingLedger(ledger);
    setTabForm({ title: ledger.title, description: ledger.description ?? '' });
    setTabModalOpen(true);
  };

  const handleSaveTab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tabForm.title.trim()) {
      await notifyWarning('Nama Tab Kosong', 'Masukkan nama laporan keuangan kegiatan.');
      return;
    }
    setSavingTab(true);
    try {
      if (editingLedger) {
        await onUpdateLedger({
          ...editingLedger,
          title: tabForm.title.trim().slice(0, FIELD_LIMITS.LEDGER_TITLE_MAX),
          description: tabForm.description.trim().slice(0, FIELD_LIMITS.LEDGER_DESC_MAX),
        });
      } else {
        const nextOrder = ledgers.reduce((max, l) => Math.max(max, l.orderIndex), 0) + 1;
        const newId = makeSafeId('tab');
        const created: FinanceLedger = {
          id: newId,
          title: tabForm.title.trim().slice(0, FIELD_LIMITS.LEDGER_TITLE_MAX),
          description: tabForm.description.trim().slice(0, FIELD_LIMITS.LEDGER_DESC_MAX),
          isDefault: false,
          orderIndex: nextOrder,
        };
        await onCreateLedger(created);
        setActiveLedgerId(newId);
      }
      setTabModalOpen(false);
    } finally {
      setSavingTab(false);
    }
  };

  const handleDeleteTab = async (ledger: FinanceLedger) => {
    if (ledger.isDefault) {
      await notifyWarning('Tab Utama Dilindungi', 'Tab Kas Masjid utama tidak dapat dihapus.');
      return;
    }
    const ok = await confirmAction({
      title: `Hapus Tab "${ledger.title}"?`,
      text: 'Seluruh catatan transaksi di dalam tab laporan ini juga akan dihapus permanen.',
      confirmText: 'Ya, Hapus Tab',
      isDanger: true,
    });
    if (ok) {
      await onDeleteLedger(ledger.id);
      if (activeLedgerId === ledger.id) {
        setActiveLedgerId(ledgers.find((l) => l.id !== ledger.id)?.id ?? 'kas-masjid');
      }
    }
  };

  // --- Transaction Handlers ---
  const openAddTx = () => {
    setEditingTx(null);
    setTxForm({
      date: new Date().toISOString().slice(0, 10),
      description: '',
      kind: 'income',
      amount: '',
    });
    setTxModalOpen(true);
  };

  const openEditTx = (tx: FinanceTransaction) => {
    setEditingTx(tx);
    const isIncome = tx.income >= tx.expense;
    setTxForm({
      date: tx.date,
      description: tx.description,
      kind: isIncome ? 'income' : 'expense',
      amount: String(isIncome ? tx.income : tx.expense),
    });
    setTxModalOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLedger) return;
    const numericAmount = Math.max(
      0,
      Math.round(Number(txForm.amount.replace(/[^0-9]/g, '')) || 0),
    );
    if (!txForm.date || !txForm.description.trim() || numericAmount <= 0) {
      await notifyWarning(
        'Data Transaksi Tidak Valid',
        'Tanggal, uraian, dan nominal lebih dari Rp 0 wajib diisi.',
      );
      return;
    }

    setSavingTx(true);
    try {
      const payload: FinanceTransaction = {
        id: editingTx ? editingTx.id : makeSafeId('tx'),
        ledgerId: activeLedger.id,
        date: txForm.date,
        description: txForm.description.trim().slice(0, FIELD_LIMITS.TX_DESC_MAX),
        income: txForm.kind === 'income' ? numericAmount : 0,
        expense: txForm.kind === 'expense' ? numericAmount : 0,
      };
      await onSaveTransaction(payload, Boolean(editingTx));
      setTxModalOpen(false);
    } finally {
      setSavingTx(false);
    }
  };

  const handleDeleteTx = async (tx: FinanceTransaction) => {
    if (!activeLedger) return;
    const ok = await confirmAction({
      title: 'Hapus Transaksi?',
      text: `Transaksi "${tx.description}" pada ${formatDateIndo(tx.date)} akan dihapus dari ${activeLedger.title}.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteTransaction(activeLedger.id, tx.id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(tx.id);
        return next;
      });
    }
  };

  const handleBatchDeleteSelected = async () => {
    if (!activeLedger || selectedRows.length === 0) return;
    const ok = await confirmAction({
      title: `Hapus ${selectedRows.length} Transaksi Terpilih?`,
      text: `Semua baris yang dicentang pada laporan "${activeLedger.title}" akan dihapus secara permanen.`,
      confirmText: 'Ya, Hapus Semua Terpilih',
      isDanger: true,
    });
    if (ok) {
      await onBatchDeleteTransactions(
        activeLedger.id,
        selectedRows.map((r) => r.id),
      );
      setSelectedIds(new Set());
    }
  };

  // --- Excel Import / Export / PDF / Print (about:blank tab baru) ---
  const handleDownloadTemplate = async () => {
    if (!activeLedger) return;
    downloadExcelTemplate(activeLedger.title);
    await notifySuccess(
      'Template Excel Diunduh',
      'Silakan isi transaksi pada sheet "Template Transaksi" lalu unggah kembali di menu Import Excel.',
    );
  };

  const handleSelectExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const result = await parseExcelTransactions(file);
      if (result.rows.length === 0) {
        await notifyWarning(
          'Tidak Ada Baris Valid',
          'Pastikan kolom Excel sesuai format tabel (No, Tanggal, Uraian, Masuk, Keluar, Saldo) dengan tanggal yang benar.',
        );
        return;
      }
      setImportFileName(file.name);
      setParsedRows(result.rows);
      setSkippedRowsCount(result.skippedCount);
    } catch (err) {
      await notifyError(
        'Gagal Membaca File Excel',
        err instanceof Error ? err.message : 'Format file tidak didukung.',
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!activeLedger || parsedRows.length === 0) return;
    setImporting(true);
    try {
      const txList: FinanceTransaction[] = parsedRows.map((row, idx) => ({
        id: makeSafeId(`imp${idx}`),
        ledgerId: activeLedger.id,
        date: row.date,
        description: row.description,
        income: row.income,
        expense: row.expense,
      }));
      await onBatchImportTransactions(activeLedger.id, txList);
      setImportModalOpen(false);
      setParsedRows([]);
      setImportFileName('');
      setSkippedRowsCount(0);
    } finally {
      setImporting(false);
    }
  };

  const buildReportExportRows = (rows: FinanceTransactionWithBalance[]) => {
    const inc = rows.reduce((a, r) => a + r.income, 0);
    const exp = rows.reduce((a, r) => a + r.expense, 0);
    const bal =
      periodMode === 'all' && rows.length === allWithBalance.length
        ? finalBalance
        : rows.length > 0
          ? rows[rows.length - 1].balance
          : 0;
    return { rows, inc, exp, bal };
  };

  const handleExportExcel = async (onlySelected = false) => {
    if (!activeLedger) return;
    const source = onlySelected ? selectedRows : filteredTransactions;
    const { rows, inc, exp, bal } = buildReportExportRows(source);
    exportFinanceToExcel({
      profile,
      ledgerTitle: `${activeLedger.title} (${onlySelected ? `${rows.length} Baris Terpilih` : periodLabel})`,
      transactions: rows,
      totalIncome: inc,
      totalExpense: exp,
      finalBalance: bal,
    });
    await notifySuccess(
      'Eksport Excel Berhasil',
      `Laporan "${activeLedger.title}" telah diunduh dalam format .xlsx.`,
    );
  };

  const handleExportPdf = async (onlySelected = false) => {
    if (!activeLedger) return;
    const source = onlySelected ? selectedRows : filteredTransactions;
    const { rows, inc, exp, bal } = buildReportExportRows(source);
    await exportFinanceToPdf({
      profile,
      ledgerTitle: `${activeLedger.title} (${onlySelected ? `${rows.length} Baris Terpilih` : periodLabel})`,
      transactions: rows,
      totalIncome: inc,
      totalExpense: exp,
      finalBalance: bal,
      ketuaName,
      bendaharaName,
    });
    await notifySuccess(
      'Eksport PDF Berhasil',
      `Laporan "${activeLedger.title}" telah diunduh dalam format PDF.`,
    );
  };

  const handlePrintTab = async (onlySelected = false) => {
    if (!activeLedger) return;
    const source = onlySelected ? selectedRows : filteredTransactions;
    if (source.length === 0) {
      await notifyWarning('Tidak Ada Data untuk Dicetak', 'Pilih minimal 1 baris atau ubah filter periode.');
      return;
    }

    const inc = source.reduce((a, r) => a + r.income, 0);
    const exp = source.reduce((a, r) => a + r.expense, 0);
    const displayEndBalance =
      onlySelected
        ? inc - exp
        : periodMode === 'all'
          ? finalBalance
          : source[source.length - 1].balance;

    const todayStr = new Date().toISOString().slice(0, 10);

    const rowsHtml = source
      .map(
        (tx, idx) => `
      <tr>
        <td class="text-center tabular">${onlySelected ? idx + 1 : tx.no}</td>
        <td class="text-center tabular">${escapeHtml(formatDateShort(tx.date))}</td>
        <td>${escapeHtml(tx.description)}</td>
        <td class="text-right tabular text-green">${tx.income > 0 ? escapeHtml(formatRupiah(tx.income)) : '-'}</td>
        <td class="text-right tabular text-red">${tx.expense > 0 ? escapeHtml(formatRupiah(tx.expense)) : '-'}</td>
        <td class="text-right tabular"><strong>${escapeHtml(formatRupiah(tx.balance))}</strong></td>
      </tr>`,
      )
      .join('');

    const bodyHtml = `
      <div class="summary-grid">
        <div class="summary-box">
          <div class="summary-label">Total Pemasukan</div>
          <div class="summary-val text-green">${escapeHtml(formatRupiah(inc))}</div>
        </div>
        <div class="summary-box">
          <div class="summary-label">Total Pengeluaran</div>
          <div class="summary-val text-red">${escapeHtml(formatRupiah(exp))}</div>
        </div>
        <div class="summary-box">
          <div class="summary-label">${onlySelected ? 'Selisih Terpilih' : 'Saldo Akhir Periode'}</div>
          <div class="summary-val">${escapeHtml(formatRupiah(displayEndBalance))}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th class="text-center" style="width:36px">No</th>
            <th class="text-center" style="width:88px">Tanggal</th>
            <th>Uraian</th>
            <th class="text-right" style="width:110px">Masuk</th>
            <th class="text-right" style="width:110px">Keluar</th>
            <th class="text-right" style="width:120px">Saldo</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <td colspan="3" class="text-right">TOTAL (${escapeHtml(activeLedger.title)})</td>
            <td class="text-right tabular text-green">${escapeHtml(formatRupiah(inc))}</td>
            <td class="text-right tabular text-red">${escapeHtml(formatRupiah(exp))}</td>
            <td class="text-right tabular">${escapeHtml(formatRupiah(displayEndBalance))}</td>
          </tr>
        </tfoot>
      </table>
    `;

    await openPrintTab({
      profile,
      documentTitle: `Laporan Keuangan — ${activeLedger.title}`,
      subtitle: `${onlySelected ? `${source.length} Baris Terpilih` : periodLabel} · Dicetak pada ${formatDateIndo(todayStr)}`,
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
      {/* Ledger Tabs Bar (Kas Masjid + Pembangunan + Custom Tabs) */}
      <div className="bg-white border border-stone-200 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Manajemen Keuangan Masjid
            </h2>
            <p className="text-sm text-stone-600 mt-0.5">
              Setiap tab laporan memiliki pembukuan dan saldo terpisah agar dana amanah tetap tertib.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewTabModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Buat Tab Laporan Baru</span>
          </button>
        </div>

        {/* Ledger Selector Tabs (including built-in Rekap Keuangan) */}
        <div className="mt-4 pt-4 border-t border-stone-200 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar snap-x">
          {ledgers.map((ledger) => {
            const isSelected = !showRekap && activeLedger?.id === ledger.id;
            return (
              <div
                key={ledger.id}
                className={`inline-flex items-center rounded-lg border transition-colors shrink-0 ${
                  isSelected
                    ? 'bg-[#0F5132] border-[#0F5132] text-white'
                    : 'bg-[#FAF9F5] border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveLedgerId(ledger.id);
                    setShowRekap(false);
                  }}
                  className="px-3.5 py-2 text-sm font-medium whitespace-nowrap cursor-pointer"
                >
                  {ledger.title}
                </button>
                <div className="flex items-center pr-1.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => openEditTabModal(ledger)}
                    title="Ubah nama/keterangan tab"
                    className={`p-1 rounded hover:bg-black/10 cursor-pointer ${
                      isSelected ? 'text-emerald-100' : 'text-stone-400 hover:text-stone-700'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {!ledger.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTab(ledger)}
                      title="Hapus tab laporan ini"
                      className={`p-1 rounded hover:bg-black/10 cursor-pointer ${
                        isSelected ? 'text-amber-200 hover:text-white' : 'text-stone-400 hover:text-red-700'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="h-6 w-px bg-stone-200 mx-1 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setShowRekap(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showRekap
                ? 'bg-[#0F5132] border-[#0F5132] text-white'
                : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <span>Rekap Keuangan</span>
          </button>
        </div>

        {!showRekap && activeLedger?.description && (
          <p className="mt-3 text-xs text-stone-600">{activeLedger.description}</p>
        )}
      </div>

      {showRekap ? (
        <RekapKeuanganView
          profile={profile}
          boardMembers={boardMembers}
          ledgers={ledgers}
          transactionsByLedger={transactionsByLedger}
          onOpenLedger={(ledgerId) => {
            setActiveLedgerId(ledgerId);
            setShowRekap(false);
          }}
        />
      ) : (
        <>
      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">
            {periodMode === 'all'
              ? `Total Pemasukan (${activeLedger?.title})`
              : `Pemasukan · ${periodLabel}`}
          </div>
          <div className="font-mono-tabular text-xl sm:text-2xl font-bold break-words text-[#0F5132] mt-1.5">
            {formatRupiah(periodMode === 'all' ? totalIncome : filteredTotals.inc)}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="text-xs font-medium text-stone-500">
            {periodMode === 'all'
              ? `Total Pengeluaran (${activeLedger?.title})`
              : `Pengeluaran · ${periodLabel}`}
          </div>
          <div className="font-mono-tabular text-xl sm:text-2xl font-bold break-words text-red-700 mt-1.5">
            {formatRupiah(periodMode === 'all' ? totalExpense : filteredTotals.exp)}
          </div>
        </div>

        <div className="bg-[#0F5132] border border-[#0B3D25] rounded-xl p-5 text-white">
          <div className="text-xs font-medium text-emerald-100">
            {periodMode === 'all'
              ? `Saldo Akhir (${activeLedger?.title})`
              : `Saldo Kumulatif · ${activeLedger?.title}`}
          </div>
          <div className="font-mono-tabular text-xl sm:text-2xl font-bold break-words text-white mt-1.5">
            {formatRupiah(finalBalance)}
          </div>
          {periodMode !== 'all' && (
            <div className="text-[11px] text-emerald-100 mt-1 font-mono-tabular">
              Selisih periode ini: {filteredTotals.net >= 0 ? '+' : ''}
              {formatRupiah(filteredTotals.net)}
            </div>
          )}
        </div>
      </div>

      {/* Action Toolbar & Period Filters (Bulan, Tahun, Rentang Waktu) */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddTx}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Transaksi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setParsedRows([]);
                setImportFileName('');
                setSkippedRowsCount(0);
                setImportModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>Import Excel</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportExcel(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Eksport Excel</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportPdf(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4" />
              <span>Eksport PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePrintTab(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak (Tab Baru)</span>
            </button>
          </div>
        </div>

        {/* Period Filter Row (Semua / Bulan / Tahun / Rentang Waktu) */}
        <div className="pt-3 border-t border-stone-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-stone-600 inline-flex items-center gap-1 mr-1">
                <CalendarRange className="w-3.5 h-3.5 text-[#0F5132]" />
                <span>Periode:</span>
              </span>
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'month', label: 'Per Bulan' },
                  { id: 'year', label: 'Per Tahun' },
                  { id: 'range', label: 'Rentang Waktu' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPeriodMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    periodMode === m.id
                      ? 'bg-[#0F5132] text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Semua Jenis' },
                  { id: 'income', label: 'Masuk' },
                  { id: 'expense', label: 'Keluar' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    typeFilter === f.id
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Conditional Date Controls */}
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              {periodMode === 'month' && (
                <>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    aria-label="Pilih Bulan"
                    className="px-3 py-1.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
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
                    aria-label="Pilih Tahun"
                    className="px-3 py-1.5 border border-stone-300 rounded-lg bg-white font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {periodMode === 'year' && (
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  aria-label="Pilih Tahun"
                  className="px-3 py-1.5 border border-stone-300 rounded-lg bg-white font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Tahun {y}
                    </option>
                  ))}
                </select>
              )}

              {periodMode === 'range' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-stone-600">Dari:</span>
                  <input
                    type="date"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                  <span className="text-xs text-stone-600">s.d.</span>
                  <input
                    type="date"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              )}

              {periodMode === 'all' && (
                <span className="text-xs text-stone-500">
                  Menampilkan seluruh rincian transaksi ({filteredTransactions.length} baris).
                </span>
              )}
            </div>

            {/* Search Input */}
            <div className="relative w-full lg:max-w-sm">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari uraian transaksi atau tanggal..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Selection Action Bar (when checkboxes are ticked) */}
      {selectedRows.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F5132]">
            <CheckSquare className="w-4 h-4" />
            <span>{selectedRows.length} baris transaksi dipilih</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePrintTab(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-800 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Terpilih</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel Terpilih</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white hover:bg-amber-50 border border-amber-300 rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Terpilih</span>
            </button>
            <button
              type="button"
              onClick={() => void handleBatchDeleteSelected()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Terpilih</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              Batal Pilih
            </button>
          </div>
        </div>
      )}

      {/* Financial Ledger Table (Checkbox, No, Tanggal, Uraian, Masuk, Keluar, Saldo, Aksi) */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                <th className="py-3.5 px-3 text-center w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Pilih semua transaksi"
                    className="w-4 h-4 accent-[#0F5132] rounded cursor-pointer align-middle"
                  />
                </th>
                <th className="py-3.5 px-3 text-center w-12">No</th>
                <th className="py-3.5 px-4 whitespace-nowrap w-32">Tanggal</th>
                <th className="py-3.5 px-4">Uraian</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap w-36">Masuk</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap w-36">Keluar</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap w-40">Saldo</th>
                <th className="py-3.5 px-4 text-center w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 text-sm">
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((tx) => {
                  const isChecked = selectedIds.has(tx.id);
                  return (
                    <tr
                      key={tx.id}
                      className={`transition-colors ${
                        isChecked ? 'bg-emerald-50/60' : 'hover:bg-stone-50/80'
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRowCheckbox(tx.id)}
                          aria-label={`Pilih transaksi ${tx.description}`}
                          className="w-4 h-4 accent-[#0F5132] rounded cursor-pointer align-middle"
                        />
                      </td>
                      <td className="py-3 px-3 text-center font-mono-tabular text-stone-500">
                        {tx.no}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-stone-700 whitespace-nowrap">
                        {formatDateShort(tx.date)}
                      </td>
                      <td className="py-3 px-4 text-stone-900 font-medium">
                        {tx.description}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap text-[#0F5132] font-medium">
                        {tx.income > 0 ? formatRupiah(tx.income) : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap text-red-700 font-medium">
                        {tx.expense > 0 ? formatRupiah(tx.expense) : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap text-stone-900 font-semibold">
                        {formatRupiah(tx.balance)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditTx(tx)}
                            title="Edit transaksi"
                            className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTx(tx)}
                            title="Hapus transaksi"
                            className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-stone-500">
                    <p className="mb-3">Tidak ada transaksi pada periode atau pencarian ini.</p>
                    <button
                      type="button"
                      onClick={openAddTx}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Catat Transaksi Baru</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
            {filteredTransactions.length > 0 && (
              <tfoot>
                <tr className="bg-stone-100 border-t-2 border-stone-300 text-sm font-bold text-stone-900">
                  <td colSpan={4} className="py-3.5 px-4 text-right">
                    TOTAL ({periodMode === 'all' ? activeLedger?.title : periodLabel})
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-[#0F5132] whitespace-nowrap">
                    {formatRupiah(filteredTotals.inc)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-red-700 whitespace-nowrap">
                    {formatRupiah(filteredTotals.exp)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-stone-900 whitespace-nowrap">
                    {formatRupiah(
                      periodMode === 'all' ? finalBalance : filteredTotals.lastBal,
                    )}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
        </>
      )}

      {/* Modal: Tambah / Edit Transaksi */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-lg w-full p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingTx
                  ? 'Edit Transaksi Keuangan'
                  : `Tambah Transaksi — ${activeLedger?.title}`}
              </h3>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTx} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTxForm({ ...txForm, kind: 'income' })}
                  className={`py-2.5 px-3 rounded-lg font-semibold border cursor-pointer transition-colors ${
                    txForm.kind === 'income'
                      ? 'bg-[#0F5132] text-white border-[#0F5132]'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  Uang Masuk (Pemasukan)
                </button>
                <button
                  type="button"
                  onClick={() => setTxForm({ ...txForm, kind: 'expense' })}
                  className={`py-2.5 px-3 rounded-lg font-semibold border cursor-pointer transition-colors ${
                    txForm.kind === 'expense'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  Uang Keluar (Pengeluaran)
                </button>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Tanggal *</label>
                <input
                  type="date"
                  required
                  value={txForm.date}
                  onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Uraian Transaksi *</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.TX_DESC_MAX}
                  value={txForm.description}
                  onChange={(e) => setTxForm({ ...txForm, description: e.target.value })}
                  placeholder="Contoh: Infaq Kotak Amal Sholat Jum'at"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Nominal (Rp) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  step={100}
                  value={txForm.amount}
                  onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                  placeholder="Contoh: 500000"
                  className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTx}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingTx ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Buat / Ubah Tab Laporan Keuangan */}
      {tabModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingLedger ? 'Ubah Tab Laporan Keuangan' : 'Buat Tab Laporan Kegiatan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setTabModalOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTab} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Nama Tab Laporan *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.LEDGER_TITLE_MAX}
                  value={tabForm.title}
                  onChange={(e) => setTabForm({ ...tabForm, title: e.target.value })}
                  placeholder="Contoh: Keuangan Panitia Kurban 1448 H"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Keterangan / Peruntukan
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.LEDGER_DESC_MAX}
                  value={tabForm.description}
                  onChange={(e) => setTabForm({ ...tabForm, description: e.target.value })}
                  placeholder="Penjelasan singkat laporan keuangan kegiatan ini (terpisah dari Kas Masjid)..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setTabModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTab}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingTab ? 'Menyimpan...' : 'Simpan Tab'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Import Excel + Download Template */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <div>
                <h3 className="font-display text-xl font-semibold text-stone-900">
                  Import Excel — {activeLedger?.title}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Format Excel sama persis dengan tabel tampilan: No, Tanggal, Uraian, Masuk, Keluar, dan Saldo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 text-sm">
              <div className="bg-[#FAF9F5] border border-stone-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-stone-900">1. Unduh Template Excel</div>
                    <div className="text-xs text-stone-600 mt-0.5">
                      Format kolom: No · Tanggal · Uraian · Masuk · Keluar · Saldo (sama dengan tabel keuangan).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F5132] bg-white hover:bg-emerald-50 border border-[#0F5132] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>Template Excel (.xlsx)</span>
                  </button>
                </div>

                {/* Format Preview Header */}
                <div className="overflow-x-auto border border-stone-200 rounded-lg bg-white">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-semibold">
                        <th className="py-1.5 px-2.5 text-center">No</th>
                        <th className="py-1.5 px-2.5">Tanggal</th>
                        <th className="py-1.5 px-2.5">Uraian</th>
                        <th className="py-1.5 px-2.5 text-right">Masuk</th>
                        <th className="py-1.5 px-2.5 text-right">Keluar</th>
                        <th className="py-1.5 px-2.5 text-right">Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="text-stone-500">
                        <td className="py-1.5 px-2.5 text-center font-mono-tabular">1</td>
                        <td className="py-1.5 px-2.5 font-mono-tabular">2026-12-18</td>
                        <td className="py-1.5 px-2.5">Infaq Kotak Amal Sholat Jum&apos;at</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-tabular">1500000</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-tabular">0</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-tabular">1500000</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-[#FAF9F5] border border-stone-200 rounded-xl p-4">
                <div className="font-semibold text-stone-900 mb-2">
                  2. Unggah File Excel (.xlsx / .xls / .csv)
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Pilih File Excel</span>
                  </button>
                  <span className="text-xs text-stone-600">
                    {importFileName || 'Belum ada file dipilih'}
                  </span>
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleSelectExcelFile}
                    className="hidden"
                  />
                </div>
              </div>

              {parsedRows.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-stone-700">
                      Pratinjau Data Siap Import ({parsedRows.length} baris valid
                      {skippedRowsCount > 0 ? `, ${skippedRowsCount} baris dilewati` : ''})
                    </span>
                  </div>
                  <div className="border border-stone-200 rounded-lg max-h-60 overflow-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-stone-50 border-b border-stone-200 sticky top-0">
                        <tr>
                          <th className="py-2 px-2.5 text-center w-10">No</th>
                          <th className="py-2 px-3">Tanggal</th>
                          <th className="py-2 px-3">Uraian</th>
                          <th className="py-2 px-3 text-right">Masuk</th>
                          <th className="py-2 px-3 text-right">Keluar</th>
                          <th className="py-2 px-3 text-right">Saldo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {parsedRows.map((r, i) => (
                          <tr key={i}>
                            <td className="py-2 px-2.5 text-center font-mono-tabular text-stone-500">
                              {r.no}
                            </td>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">
                              {formatDateShort(r.date)}
                            </td>
                            <td className="py-2 px-3">{r.description}</td>
                            <td className="py-2 px-3 text-right font-mono-tabular text-[#0F5132]">
                              {r.income > 0 ? formatRupiah(r.income) : '-'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-tabular text-red-700">
                              {r.expense > 0 ? formatRupiah(r.expense) : '-'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-stone-900">
                              {formatRupiah(r.balance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={parsedRows.length === 0 || importing}
                  onClick={handleConfirmImport}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {importing
                    ? 'Mengimport...'
                    : `Import ${parsedRows.length} Transaksi`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {!showRekap && activeLedger && (
        <button
          type="button"
          onClick={openAddTx}
          aria-label="Tambah Transaksi Baru"
          title={`Tambah Transaksi — ${activeLedger.title}`}
          className={`no-print fixed bottom-5 z-40 h-11 px-4 rounded-full bg-[#0F5132] hover:bg-[#0B3D25] text-white text-sm font-semibold shadow-lg border border-white/80 inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            showScrollTop ? 'right-[74px]' : 'right-5'
          }`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Tambah Transaksi</span>
        </button>
      )}
    </div>
  );
};

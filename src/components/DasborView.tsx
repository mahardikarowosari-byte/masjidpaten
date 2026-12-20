import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  CalendarHeart,
  Clock,
  MoonStar,
  PackageCheck,
  Tv,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AgendaEvent,
  BoardMember,
  EidSchedule,
  FinanceLedger,
  FinanceTransaction,
  FridaySchedule,
  InventoryItem,
  MenuTab,
  MosqueProfile,
  PrayerConfig,
  QurbanRecord,
  RamadhanNgaji,
  RamadhanTakjil,
  ZakatRecord,
} from '../types/mosque';
import {
  calculatePrayerTimes,
  formatDateIndo,
  formatHijriDate,
  formatNationalDate,
  formatRupiah,
  getPasaranJawa,
} from '../utils/islamicDates';

interface DasborViewProps {
  profile: MosqueProfile;
  boardMembers: BoardMember[];
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  fridaySchedules: FridaySchedule[];
  eidSchedules: EidSchedule[];
  ramadhanTakjil: RamadhanTakjil[];
  ramadhanNgaji: RamadhanNgaji[];
  inventoryItems: InventoryItem[];
  zakatRecords: ZakatRecord[];
  qurbanRecords: QurbanRecord[];
  agendaEvents: AgendaEvent[];
  prayerConfig: PrayerConfig;
  onNavigate: (tab: MenuTab) => void;
}

const PRAYER_LIST: {
  key: 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';
  label: string;
}[] = [
  { key: 'subuh', label: 'Subuh' },
  { key: 'dzuhur', label: 'Dzuhur' },
  { key: 'ashar', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isya', label: 'Isya' },
];

const BULAN_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function formatCompactRp(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.0', '')} M`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')} jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} rb`;
  return String(Math.round(value));
}

export const DasborView: React.FC<DasborViewProps> = ({
  profile,
  boardMembers,
  ledgers,
  transactionsByLedger,
  fridaySchedules,
  eidSchedules,
  ramadhanTakjil,
  ramadhanNgaji,
  inventoryItems,
  zakatRecords,
  qurbanRecords,
  agendaEvents,
  prayerConfig,
  onNavigate,
}) => {
  const now = useMemo(() => new Date(), []);
  const national = formatNationalDate(now);
  const hijri = formatHijriDate(now);
  const todayStr = now.toISOString().slice(0, 10);
  const [chartMode, setChartMode] = useState<'monthly' | 'unit'>('monthly');
  const [chartYear, setChartYear] = useState<string>(String(now.getFullYear()));
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const prayerTimes = useMemo(
    () => calculatePrayerTimes(now, prayerConfig),
    [now, prayerConfig],
  );

  // Rekap keuangan per unit
  const financeSummary = useMemo(() => {
    const sorted = [...ledgers].sort((a, b) => a.orderIndex - b.orderIndex);
    let totalIn = 0;
    let totalOut = 0;
    const rows = sorted.map((l, idx) => {
      const txs = transactionsByLedger[l.id] ?? [];
      const income = txs.reduce((s, t) => s + (Number(t.income) || 0), 0);
      const expense = txs.reduce((s, t) => s + (Number(t.expense) || 0), 0);
      totalIn += income;
      totalOut += expense;
      return {
        no: idx + 1,
        id: l.id,
        title: l.title,
        income,
        expense,
        balance: income - expense,
      };
    });
    return {
      rows,
      totalIn,
      totalOut,
      totalBalance: totalIn - totalOut,
      kasBalance: totalIn - totalOut,
    };
  }, [ledgers, transactionsByLedger]);

  const upcomingFriday = useMemo(() => {
    const sorted = [...fridaySchedules].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.find((s) => s.date >= todayStr) ?? sorted[sorted.length - 1];
  }, [fridaySchedules, todayStr]);

  const sortedEid = useMemo(() => {
    return [...eidSchedules].sort((a, b) => a.date.localeCompare(b.date));
  }, [eidSchedules]);

  const availableYears = useMemo(() => {
    const yrs = new Set<string>([String(now.getFullYear())]);
    Object.values(transactionsByLedger).forEach((list) => {
      list.forEach((tx) => {
        if (tx.date?.length >= 4) yrs.add(tx.date.slice(0, 4));
      });
    });
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [transactionsByLedger, now]);

  const chartSeries = useMemo(() => {
    if (chartMode === 'unit') {
      return financeSummary.rows.map((r) => ({
        label: r.title.length > 18 ? `${r.title.slice(0, 17)}…` : r.title,
        fullLabel: r.title,
        income: r.income,
        expense: r.expense,
      }));
    }
    const buckets = BULAN_SHORT.map((label, idx) => ({
      label,
      fullLabel: `${label} ${chartYear}`,
      month: String(idx + 1).padStart(2, '0'),
      income: 0,
      expense: 0,
    }));
    Object.values(transactionsByLedger).forEach((list) => {
      list.forEach((tx) => {
        if (tx.date?.startsWith(`${chartYear}-`)) {
          const m = Number(tx.date.slice(5, 7)) - 1;
          if (m >= 0 && m < 12) {
            buckets[m].income += Number(tx.income) || 0;
            buckets[m].expense += Number(tx.expense) || 0;
          }
        }
      });
    });
    return buckets;
  }, [chartMode, chartYear, financeSummary.rows, transactionsByLedger]);

  const maxChartVal = useMemo(() => {
    const peak = Math.max(
      100000,
      ...chartSeries.flatMap((d) => [d.income, d.expense]),
    );
    return Math.ceil(peak / 100000) * 100000;
  }, [chartSeries]);

  const upcomingAgenda = useMemo(() => {
    return [...agendaEvents]
      .filter((e) => e.status !== 'Selesai')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3);
  }, [agendaEvents]);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-[#0F5132] text-white rounded-xl p-6 sm:p-7 border border-[#0B3D25]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <p className="font-arabic text-2xl text-amber-200 mb-1">
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Dasbor {profile.name}
            </h2>
            <p className="text-sm text-emerald-100 mt-1">
              {profile.address} · {national.fullDate} ({hijri})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('keuangan')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F5132] bg-white hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>Buka Keuangan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('jadwal-masjid')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg transition-colors cursor-pointer"
            >
              <CalendarDays className="w-4 h-4" />
              <span>Jadwal Masjid</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('layar-tv')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-amber-950 bg-amber-300 hover:bg-amber-200 rounded-lg transition-colors cursor-pointer"
            >
              <Tv className="w-4 h-4" />
              <span>Mode Layar TV</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Saldo Kas Masjid</span>
            <Wallet className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-[#0F5132] mt-2 tabular-nums break-words">
            {formatRupiah(financeSummary.kasBalance)}
          </div>
          <div className="text-xs text-stone-500 mt-1">Saldo operasional rutin</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Total Saldo Gabungan</span>
            <Wallet className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-stone-900 mt-2 tabular-nums break-words">
            {formatRupiah(financeSummary.totalBalance)}
          </div>
          <div className="text-xs text-stone-500 mt-1">
            Dari {financeSummary.rows.length} unit keuangan
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Jumlah Pengurus</span>
            <Users className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-stone-900 mt-2 tabular-nums break-words">
            {boardMembers.length} Orang
          </div>
          <div className="text-xs text-stone-500 mt-1">Takmir Masjid Baitul Mahmud</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Jadwal Ramadhan</span>
            <MoonStar className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-stone-900 mt-2 tabular-nums break-words">
            {ramadhanTakjil.length} Takjil · {ramadhanNgaji.length} Ngaji
          </div>
          <div className="text-xs text-stone-500 mt-1">Tercatat pada Jadwal Masjid</div>
        </div>
      </div>

      {/* Waktu Sholat Hari Ini */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#0F5132]" />
            <h3 className="text-lg font-bold text-stone-900">
              Jadwal Sholat Hari Ini
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('jadwal-sholat')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
          >
            <span>Lihat Jadwal Lengkap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {PRAYER_LIST.map((slot) => (
            <div
              key={slot.key}
              className="bg-[#FAF9F5] border border-stone-200 rounded-xl px-4 py-3.5 text-center"
            >
              <div className="text-xs font-semibold text-stone-600">{slot.label}</div>
              <div className="text-xl font-bold text-[#0F5132] mt-1 tabular-nums">
                {prayerTimes[slot.key]}
              </div>
              <div className="text-[11px] text-stone-500">WIB</div>
            </div>
          ))}
        </div>
      </div>

      {/* Grafik Pemasukan vs Pengeluaran */}
      <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg">
              <BarChart3 className="w-5 h-5 text-[#0F5132]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                Grafik Pemasukan vs Pengeluaran
              </h3>
              <p className="text-xs text-stone-500">
                {chartMode === 'monthly'
                  ? `Akumulasi seluruh unit keuangan tahun ${chartYear}`
                  : 'Perbandingan total pemasukan & pengeluaran setiap unit keuangan'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setChartMode('monthly');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  chartMode === 'monthly'
                    ? 'bg-[#0F5132] text-white'
                    : 'text-stone-700 hover:bg-stone-200/70'
                }`}
              >
                Per Bulan
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartMode('unit');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  chartMode === 'unit'
                    ? 'bg-[#0F5132] text-white'
                    : 'text-stone-700 hover:bg-stone-200/70'
                }`}
              >
                Per Unit
              </button>
            </div>

            {chartMode === 'monthly' && (
              <select
                value={chartYear}
                onChange={(e) => setChartYear(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold border border-stone-300 rounded-lg bg-white text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Legend & Hover Tooltip */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
              <span className="w-3 h-3 rounded-sm bg-[#0F5132]" />
              Pemasukan
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
              <span className="w-3 h-3 rounded-sm bg-red-600" />
              Pengeluaran
            </span>
          </div>
          {hoveredIdx !== null && chartSeries[hoveredIdx] ? (
            <div className="bg-stone-900 text-white px-3 py-1.5 rounded-lg flex flex-wrap items-center gap-3 tabular-nums">
              <span className="font-bold text-amber-300">
                {chartSeries[hoveredIdx].fullLabel}
              </span>
              <span>Masuk: {formatRupiah(chartSeries[hoveredIdx].income)}</span>
              <span>Keluar: {formatRupiah(chartSeries[hoveredIdx].expense)}</span>
            </div>
          ) : (
            <span className="text-stone-400">Arahkan kursor ke batang untuk rincian nilai</span>
          )}
        </div>

        {/* Responsive Bar Chart */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[540px] relative">
            <div className="flex items-end gap-2 sm:gap-3 h-56 pl-14 pr-2 pt-4 pb-8 border-b border-stone-300 relative">
              {/* Horizontal Grid Lines */}
              {[1, 0.75, 0.5, 0.25, 0].map((frac) => {
                const topPct = (1 - frac) * 100;
                return (
                  <div
                    key={frac}
                    className="absolute left-0 right-0 flex items-center pointer-events-none"
                    style={{ top: `calc(16px + (100% - 48px) * ${topPct / 100})` }}
                  >
                    <span className="w-12 text-right pr-2 text-[10px] font-medium text-stone-400 tabular-nums shrink-0">
                      {formatCompactRp(maxChartVal * frac)}
                    </span>
                    <div
                      className={`flex-1 ${
                        frac === 0 ? 'border-t border-stone-300' : 'border-t border-dashed border-stone-200'
                      }`}
                    />
                  </div>
                );
              })}

              {/* Bars */}
              {chartSeries.map((item, idx) => {
                const inPct = Math.max(item.income > 0 ? 3 : 0, (item.income / maxChartVal) * 100);
                const outPct = Math.max(item.expense > 0 ? 3 : 0, (item.expense / maxChartVal) * 100);
                const isHovered = hoveredIdx === idx;
                return (
                  <div
                    key={item.fullLabel}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`flex-1 h-full flex flex-col justify-end items-center relative z-10 rounded-t-lg transition-colors cursor-pointer ${
                      isHovered ? 'bg-emerald-50/70' : ''
                    }`}
                  >
                    <div className="w-full h-full flex items-end justify-center gap-1 px-1">
                      <div
                        className="w-full max-w-[20px] bg-[#0F5132] hover:bg-[#146c43] rounded-t transition-all duration-300"
                        style={{ height: `${inPct}%` }}
                        title={`Masuk ${item.fullLabel}: ${formatRupiah(item.income)}`}
                      />
                      <div
                        className="w-full max-w-[20px] bg-red-600 hover:bg-red-500 rounded-t transition-all duration-300"
                        style={{ height: `${outPct}%` }}
                        title={`Keluar ${item.fullLabel}: ${formatRupiah(item.expense)}`}
                      />
                    </div>
                    <span className="absolute -bottom-6 text-[10px] sm:text-[11px] font-semibold text-stone-600 whitespace-nowrap">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Two-column overview: Ringkasan Keuangan + Jadwal Terdekat */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Ringkasan Rekap Keuangan */}
        <div className="xl:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-stone-900">
              Ringkasan Keuangan Per Unit
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('keuangan')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
            >
              <span>Kelola Keuangan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                  <th className="py-3 px-4 text-center w-12">No</th>
                  <th className="py-3 px-4 text-left">Uraian</th>
                  <th className="py-3 px-4 text-right">Masuk</th>
                  <th className="py-3 px-4 text-right">Keluar</th>
                  <th className="py-3 px-4 text-right">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {financeSummary.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3 px-4 text-center text-stone-600 tabular-nums">{r.no}</td>
                    <td className="py-3 px-4 font-semibold text-stone-900">{r.title}</td>
                    <td className="py-3 px-4 text-right text-[#0F5132] font-semibold tabular-nums whitespace-nowrap">
                      {formatRupiah(r.income)}
                    </td>
                    <td className="py-3 px-4 text-right text-red-700 font-semibold tabular-nums whitespace-nowrap">
                      {formatRupiah(r.expense)}
                    </td>
                    <td className="py-3 px-4 text-right text-stone-900 font-bold tabular-nums whitespace-nowrap">
                      {formatRupiah(r.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-stone-100 border-t-2 border-stone-300 font-bold text-stone-900">
                  <td colSpan={2} className="py-3 px-4 text-right text-xs uppercase">
                    Total Keseluruhan
                  </td>
                  <td className="py-3 px-4 text-right text-[#0F5132] tabular-nums whitespace-nowrap">
                    {formatRupiah(financeSummary.totalIn)}
                  </td>
                  <td className="py-3 px-4 text-right text-red-700 tabular-nums whitespace-nowrap">
                    {formatRupiah(financeSummary.totalOut)}
                  </td>
                  <td className="py-3 px-4 text-right text-stone-900 tabular-nums whitespace-nowrap">
                    {formatRupiah(financeSummary.totalBalance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Jadwal Jum'at & Hari Raya Terdekat */}
        <div className="xl:col-span-5 space-y-5">
          {upcomingFriday && (
            <div className="bg-white border border-stone-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-[#0F5132]" />
                  <h3 className="text-base font-bold text-stone-900">
                    Sholat Jum&apos;at Terdekat
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('jadwal-masjid')}
                  className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                >
                  Detail
                </button>
              </div>
              <div className="text-sm font-bold text-[#0F5132]">
                {upcomingFriday.pasaran || getPasaranJawa(upcomingFriday.date)} ·{' '}
                {formatDateIndo(upcomingFriday.date)}
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 mt-3 text-xs">
                <div className="bg-[#FAF9F5] border border-stone-200 rounded-lg p-3">
                  <div className="text-stone-500 font-medium">Muadzin</div>
                  <div className="font-semibold text-stone-900 mt-1">{upcomingFriday.muadzin}</div>
                </div>
                <div className="bg-[#FAF9F5] border border-stone-200 rounded-lg p-3">
                  <div className="text-stone-500 font-medium">Khatib</div>
                  <div className="font-semibold text-stone-900 mt-1">{upcomingFriday.khatib}</div>
                </div>
                <div className="bg-[#FAF9F5] border border-stone-200 rounded-lg p-3">
                  <div className="text-stone-500 font-medium">Imam</div>
                  <div className="font-semibold text-[#0F5132] mt-1">{upcomingFriday.imam}</div>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <CalendarHeart className="w-5 h-5 text-[#0F5132]" />
                <h3 className="text-base font-bold text-stone-900">
                  Sholat Idul Fitri &amp; Idul Adha
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('jadwal-masjid')}
                className="text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
              >
                Lihat
              </button>
            </div>
            <div className="space-y-2.5">
              {sortedEid.slice(0, 2).map((eid) => (
                <div
                  key={eid.id}
                  className="flex items-center justify-between gap-3 bg-[#FAF9F5] border border-stone-200 rounded-lg px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-stone-900">
                      {eid.holidayType} {eid.hijriYear}
                    </div>
                    <div className="text-stone-600 mt-0.5">
                      {formatDateIndo(eid.date)} · {eid.time}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-stone-500">Imam / Khatib</div>
                    <div className="font-semibold text-[#0F5132]">{eid.imam}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Ringkasan Modul Tambahan: Inventaris, Zakat & Qurban, Agenda */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('inventaris')}
          className="text-left bg-white hover:bg-stone-50 border border-stone-200 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-stone-900">
              <PackageCheck className="w-4 h-4 text-[#0F5132]" />
              Inventaris &amp; Aset
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
          </div>
          <div className="text-xl font-bold text-[#0F5132] mt-2 tabular-nums">
            {inventoryItems.length} Jenis Barang
          </div>
          <div className="text-xs text-stone-500 mt-1">
            {inventoryItems.filter((i) => i.condition === 'Baik').length} Baik ·{' '}
            {inventoryItems.filter((i) => i.condition !== 'Baik').length} Perlu Perhatian
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('zakat-qurban')}
          className="text-left bg-white hover:bg-stone-50 border border-stone-200 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-stone-900">
              <MoonStar className="w-4 h-4 text-[#0F5132]" />
              Zakat &amp; Qurban
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
          </div>
          <div className="text-xl font-bold text-[#0F5132] mt-2 tabular-nums">
            {zakatRecords.length} Zakat · {qurbanRecords.length} Hewan Qurban
          </div>
          <div className="text-xs text-stone-500 mt-1">
            Total uang zakat: {formatRupiah(zakatRecords.reduce((s, z) => s + (Number(z.amount) || 0), 0))}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('agenda')}
          className="text-left bg-white hover:bg-stone-50 border border-stone-200 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-stone-900">
              <CalendarCheck2 className="w-4 h-4 text-[#0F5132]" />
              Agenda Terdekat
            </span>
            <ArrowRight className="w-4 h-4 text-stone-400" />
          </div>
          {upcomingAgenda.length > 0 ? (
            <>
              <div className="text-sm font-bold text-stone-900 mt-2 line-clamp-1">
                {upcomingAgenda[0].title}
              </div>
              <div className="text-xs text-stone-500 mt-1">
                {formatDateIndo(upcomingAgenda[0].date)} · {upcomingAgenda[0].time}
              </div>
            </>
          ) : (
            <div className="text-xs text-stone-500 mt-2">Belum ada agenda mendatang.</div>
          )}
        </button>
      </div>
    </div>
  );
};

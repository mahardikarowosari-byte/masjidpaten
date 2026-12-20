import React, { useEffect, useMemo, useState } from 'react';
import { Clock, MapPin, Printer, SlidersHorizontal, X } from 'lucide-react';
import type { MosqueProfile, PrayerConfig } from '../types/mosque';
import {
  calculatePrayerTimes,
  formatHijriDate,
  formatNationalDate,
} from '../utils/islamicDates';
import { notifyWarning } from '../utils/alerts';
import { escapeHtml, openPrintTab } from '../utils/printHelper';

interface JadwalSholatViewProps {
  profile: MosqueProfile;
  prayerConfig: PrayerConfig;
  onSavePrayerConfig: (config: PrayerConfig) => Promise<void>;
}

const PRAYER_SLOTS: { key: 'imsak' | 'subuh' | 'terbit' | 'dhuha' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya'; label: string; isFardhu: boolean }[] = [
  { key: 'imsak', label: 'Imsak', isFardhu: false },
  { key: 'subuh', label: 'Subuh', isFardhu: true },
  { key: 'terbit', label: 'Terbit', isFardhu: false },
  { key: 'dhuha', label: 'Dhuha', isFardhu: false },
  { key: 'dzuhur', label: 'Dzuhur', isFardhu: true },
  { key: 'ashar', label: 'Ashar', isFardhu: true },
  { key: 'maghrib', label: 'Maghrib', isFardhu: true },
  { key: 'isya', label: 'Isya', isFardhu: true },
];

export const JadwalSholatView: React.FC<JadwalSholatViewProps> = ({
  profile,
  prayerConfig,
  onSavePrayerConfig,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [configOpen, setConfigOpen] = useState(false);
  const [form, setForm] = useState<PrayerConfig>(prayerConfig);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const todayTimes = useMemo(() => calculatePrayerTimes(now, prayerConfig), [now, prayerConfig]);

  // Next Fardhu Prayer Countdown
  const nextPrayer = useMemo(() => {
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const nowSeconds = now.getSeconds();
    const fardhuKeys: ('subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya')[] = [
      'subuh',
      'dzuhur',
      'ashar',
      'maghrib',
      'isya',
    ];
    for (const key of fardhuKeys) {
      const targetMin = todayTimes.rawMinutes[key];
      if (targetMin > nowMinutes) {
        const totalDiffSec = (targetMin - nowMinutes) * 60 - nowSeconds;
        const hrs = Math.floor(totalDiffSec / 3600);
        const mins = Math.floor((totalDiffSec % 3600) / 60);
        const secs = totalDiffSec % 60;
        const label = PRAYER_SLOTS.find((s) => s.key === key)?.label ?? key;
        return {
          key,
          label,
          time: todayTimes[key],
          countdown: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
        };
      }
    }
    // After Isya -> next is tomorrow Subuh
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const tomorrowTimes = calculatePrayerTimes(tomorrow, prayerConfig);
    const diffSec = (24 * 60 - nowMinutes + tomorrowTimes.rawMinutes.subuh) * 60 - nowSeconds;
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    return {
      key: 'subuh' as const,
      label: 'Subuh (Besok)',
      time: tomorrowTimes.subuh,
      countdown: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    };
  }, [now, todayTimes, prayerConfig]);

  // 30-day monthly table starting from the 1st of current month
  const monthlyRows = useMemo(() => {
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      const times = calculatePrayerTimes(dt, prayerConfig);
      const nat = formatNationalDate(dt);
      rows.push({
        day: d,
        isToday: d === now.getDate(),
        dayLabel: nat.fullDate,
        hijriLabel: formatHijriDate(dt),
        times,
      });
    }
    return rows;
  }, [now, prayerConfig]);

  const openConfig = () => {
    setForm(prayerConfig);
    setConfigOpen(true);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.locationName.trim()) {
      await notifyWarning('Nama Lokasi Kosong', 'Masukkan nama wilayah jadwal sholat.');
      return;
    }
    setSaving(true);
    try {
      await onSavePrayerConfig({
        ...form,
        locationName: form.locationName.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        timezoneOffset: Number(form.timezoneOffset),
        ihtiyatMinutes: Number(form.ihtiyatMinutes),
      });
      setConfigOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = async () => {
    const todaySlotsHtml = PRAYER_SLOTS.map(
      (s) => `
      <div class="summary-box" style="text-align:center;">
        <div class="summary-label">${escapeHtml(s.label)}</div>
        <div class="summary-val">${escapeHtml(todayTimes[s.key])} WIB</div>
      </div>
    `,
    ).join('');

    const rowsHtml = monthlyRows
      .map(
        (row) => `
        <tr ${row.isToday ? 'style="background:#ECFDF5;font-weight:700;"' : ''}>
          <td class="text-center tabular">${row.day}</td>
          <td>${escapeHtml(row.dayLabel)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.imsak)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.subuh)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.terbit)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.dhuha)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.dzuhur)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.ashar)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.maghrib)}</td>
          <td class="text-center tabular">${escapeHtml(row.times.isya)}</td>
        </tr>
      `,
      )
      .join('');

    await openPrintTab({
      profile,
      documentTitle: 'Jadwal Waktu Sholat Bulanan',
      subtitle: `${prayerConfig.locationName} · Metode ${prayerConfig.method} (Ihtiyat +${prayerConfig.ihtiyatMinutes} mnt · WIB)`,
      bodyHtml: `
        <div style="margin-bottom:12px;">
          <div style="font-weight:700;margin-bottom:6px;font-size:12px;">Waktu Sholat Hari Ini (${escapeHtml(formatNationalDate(now).fullDate)} / ${escapeHtml(formatHijriDate(now))})</div>
          <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px;">
            ${todaySlotsHtml}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th class="text-center" style="width:32px">Tgl</th>
              <th>Hari &amp; Tanggal</th>
              <th class="text-center">Imsak</th>
              <th class="text-center">Subuh</th>
              <th class="text-center">Terbit</th>
              <th class="text-center">Dhuha</th>
              <th class="text-center">Dzuhur</th>
              <th class="text-center">Ashar</th>
              <th class="text-center">Maghrib</th>
              <th class="text-center">Isya</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `,
    });
  };

  return (
    <div className="space-y-6">
      {/* Today's Highlight Banner */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-stone-200">
          <div>
            <div className="text-xs font-medium text-[#0F5132] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {prayerConfig.locationName} · Metode {prayerConfig.method} (Ihtiyat +{prayerConfig.ihtiyatMinutes} mnt)
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
              Jadwal Sholat Hari Ini
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              {formatNationalDate(now).fullDate} · {formatHijriDate(now)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-[#0F5132] text-white rounded-xl px-5 py-3 text-right">
              <div className="text-[11px] text-emerald-100">
                Menuju {nextPrayer.label} ({nextPrayer.time} WIB)
              </div>
              <div className="font-mono-tabular text-2xl font-bold tracking-tight mt-0.5">
                -{nextPrayer.countdown}
              </div>
            </div>

            <div className="no-print flex flex-col gap-2">
              <button
                type="button"
                onClick={openConfig}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Pengaturan Lokasi</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Jadwal</span>
              </button>
            </div>
          </div>
        </div>

        {/* 8 Prayer Time Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 mt-6">
          {PRAYER_SLOTS.map((slot) => {
            const isNext = nextPrayer.key === slot.key;
            return (
              <div
                key={slot.key}
                className={`rounded-xl p-4 border text-center transition-colors ${
                  isNext
                    ? 'bg-[#0F5132] border-[#0B3D25] text-white'
                    : slot.isFardhu
                      ? 'bg-[#FAF9F5] border-stone-200 text-stone-900'
                      : 'bg-white border-stone-200 text-stone-600'
                }`}
              >
                <div
                  className={`text-xs font-semibold ${
                    isNext ? 'text-amber-200' : 'text-stone-500'
                  }`}
                >
                  {slot.label}
                </div>
                <div
                  className={`font-mono-tabular text-xl font-bold mt-1.5 ${
                    isNext ? 'text-white' : 'text-stone-900'
                  }`}
                >
                  {todayTimes[slot.key]}
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    isNext ? 'text-emerald-100' : 'text-stone-400'
                  }`}
                >
                  WIB
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Monthly Schedule Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden print-container">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F5132]" />
            <h3 className="font-semibold text-stone-900 text-sm sm:text-base">
              Jadwal Sholat Bulanan — {prayerConfig.locationName}
            </h3>
          </div>
          <span className="text-xs text-stone-500">Waktu Indonesia Barat (WIB)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-700 font-semibold">
                <th className="py-3 px-3 text-center">Tgl</th>
                <th className="py-3 px-4">Hari & Tanggal</th>
                <th className="py-3 px-3 text-center">Imsak</th>
                <th className="py-3 px-3 text-center">Subuh</th>
                <th className="py-3 px-3 text-center">Terbit</th>
                <th className="py-3 px-3 text-center">Dhuha</th>
                <th className="py-3 px-3 text-center">Dzuhur</th>
                <th className="py-3 px-3 text-center">Ashar</th>
                <th className="py-3 px-3 text-center">Maghrib</th>
                <th className="py-3 px-3 text-center">Isya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {monthlyRows.map((row) => (
                <tr
                  key={row.day}
                  className={
                    row.isToday
                      ? 'bg-emerald-50/90 font-semibold text-[#0F5132]'
                      : 'hover:bg-stone-50/80 text-stone-700'
                  }
                >
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.day}</td>
                  <td className="py-2.5 px-4 whitespace-nowrap">{row.dayLabel}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.imsak}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.subuh}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.terbit}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.dhuha}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.dzuhur}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.ashar}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.maghrib}</td>
                  <td className="py-2.5 px-3 text-center font-mono-tabular">{row.times.isya}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Config Modal */}
      {configOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Pengaturan Koordinat Jadwal Sholat
              </h3>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-4 text-sm">
              <div>
                <label className="block font-medium text-stone-700 mb-1">Wilayah / Lokasi</label>
                <input
                  type="text"
                  required
                  value={form.locationName}
                  onChange={(e) => setForm({ ...form, locationName: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Metode Hisab</label>
                  <select
                    value={form.method}
                    onChange={(e) => setForm({ ...form, method: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  >
                    <option value="Kemenag RI">Kemenag RI</option>
                    <option value="MWL">Muslim World League (MWL)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Ihtiyat (Menit)</label>
                  <input
                    type="number"
                    min={-15}
                    max={15}
                    value={form.ihtiyatMinutes}
                    onChange={(e) => setForm({ ...form, ihtiyatMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

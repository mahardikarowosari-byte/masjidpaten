import React, { useMemo, useState } from 'react';
import { CalendarHeart, Clock, Edit2, MapPin, Plus, Printer, Trash2, X } from 'lucide-react';
import type { EidSchedule, MosqueProfile } from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { formatDateIndo } from '../utils/islamicDates';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface JadwalHariRayaViewProps {
  profile: MosqueProfile;
  schedules: EidSchedule[];
  onSaveSchedule: (item: EidSchedule, isEdit: boolean) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

export const JadwalHariRayaView: React.FC<JadwalHariRayaViewProps> = ({
  profile,
  schedules,
  onSaveSchedule,
  onDeleteSchedule,
}) => {
  const [filterType, setFilterType] = useState<'all' | 'Idul Fitri' | 'Idul Adha'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EidSchedule | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<{
    holidayType: 'Idul Fitri' | 'Idul Adha';
    hijriYear: string;
    date: string;
    time: string;
    location: string;
    imam: string;
    khatib: string;
    bilal: string;
    notes: string;
  }>({
    holidayType: 'Idul Fitri',
    hijriYear: '1448 H',
    date: new Date().toISOString().slice(0, 10),
    time: '06:30 WIB',
    location: `Ruang Utama & Halaman ${profile.name}`,
    imam: '',
    khatib: '',
    bilal: '',
    notes: '',
  });

  const filtered = useMemo(() => {
    const sorted = [...schedules].sort((a, b) => a.date.localeCompare(b.date));
    if (filterType === 'all') return sorted;
    return sorted.filter((s) => s.holidayType === filterType);
  }, [schedules, filterType]);

  const openAdd = () => {
    setEditingItem(null);
    setForm({
      holidayType: 'Idul Fitri',
      hijriYear: '1448 H',
      date: new Date().toISOString().slice(0, 10),
      time: '06:30 WIB',
      location: `Ruang Utama & Halaman ${profile.name}`,
      imam: '',
      khatib: '',
      bilal: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: EidSchedule) => {
    setEditingItem(item);
    setForm({
      holidayType: item.holidayType,
      hijriYear: item.hijriYear,
      date: item.date,
      time: item.time,
      location: item.location ?? `Ruang Utama & Halaman ${profile.name}`,
      imam: item.imam,
      khatib: item.khatib,
      bilal: item.bilal,
      notes: item.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !form.hijriYear.trim() ||
      !form.date ||
      !form.time.trim() ||
      !form.imam.trim() ||
      !form.khatib.trim() ||
      !form.bilal.trim()
    ) {
      await notifyWarning(
        'Data Belum Lengkap',
        'Tahun Hijriyah, tanggal, waktu, Imam, Khatib, dan Bilal wajib diisi.',
      );
      return;
    }

    setSaving(true);
    try {
      const payload: EidSchedule = {
        id: editingItem ? editingItem.id : makeSafeId('eid'),
        holidayType: form.holidayType,
        hijriYear: form.hijriYear.trim().slice(0, 30),
        date: form.date,
        time: form.time.trim().slice(0, 20),
        location: form.location.trim().slice(0, 200),
        imam: form.imam.trim().slice(0, 120),
        khatib: form.khatib.trim().slice(0, 120),
        bilal: form.bilal.trim().slice(0, 120),
        notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
      };
      await onSaveSchedule(payload, Boolean(editingItem));
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: EidSchedule) => {
    const ok = await confirmAction({
      title: `Hapus Jadwal ${item.holidayType}?`,
      text: `Jadwal Sholat ${item.holidayType} ${item.hijriYear} (${formatDateIndo(item.date)}) akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteSchedule(item.id);
    }
  };

  const handlePrint = async () => {
    const rowsHtml = filtered
      .map(
        (item, idx) => `
        <tr>
          <td class="text-center tabular">${idx + 1}</td>
          <td><strong>Sholat ${escapeHtml(item.holidayType)}</strong><br/><span style="font-size:10px;color:#57534E;">${escapeHtml(item.hijriYear)}</span></td>
          <td class="tabular">${escapeHtml(formatDateIndo(item.date))}</td>
          <td class="tabular">${escapeHtml(item.time)}</td>
          <td>${escapeHtml(item.location || profile.name)}</td>
          <td class="text-green">${escapeHtml(item.imam)}</td>
          <td><strong>${escapeHtml(item.khatib)}</strong></td>
          <td>${escapeHtml(item.bilal)}</td>
          <td>${escapeHtml(item.notes || '-')}</td>
        </tr>
      `,
      )
      .join('');

    await openPrintTab({
      profile,
      documentTitle: 'Jadwal Sholat Idul Fitri & Idul Adha',
      subtitle:
        filterType === 'all'
          ? 'Daftar Petugas & Waktu Pelaksanaan Sholat Hari Raya'
          : `Filter: Sholat ${filterType}`,
      landscape: true,
      bodyHtml: `
        <table>
          <thead>
            <tr>
              <th class="text-center" style="width:34px">No</th>
              <th>Hari Raya</th>
              <th style="width:110px">Tanggal</th>
              <th style="width:85px">Waktu</th>
              <th>Lokasi</th>
              <th>Imam</th>
              <th>Khatib</th>
              <th>Bilal / Muadzin</th>
              <th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            ${
              rowsHtml ||
              '<tr><td colspan="9" class="text-center">Belum ada jadwal Sholat Hari Raya.</td></tr>'
            }
          </tbody>
        </table>
      `,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Jadwal Sholat Idul Fitri &amp; Idul Adha
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Informasi waktu pelaksanaan, lokasi, serta petugas Imam, Khatib, dan Bilal Sholat Hari Raya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Jadwal</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jadwal Hari Raya</span>
            </button>
          </div>
        </div>

        {/* Segmented Filter */}
        <div className="mt-4 pt-4 border-t border-stone-200 flex items-center gap-2">
          {(['all', 'Idul Fitri', 'Idul Adha'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                filterType === t
                  ? 'bg-[#0F5132] text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {t === 'all' ? 'Semua Hari Raya' : `Sholat ${t}`}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print-container">
          {filtered.map((item) => {
            const isFitri = item.holidayType === 'Idul Fitri';
            return (
              <div
                key={item.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div
                  className={`px-6 py-4 border-b border-stone-200 flex items-center justify-between ${
                    isFitri ? 'bg-[#0F5132] text-white' : 'bg-stone-900 text-white'
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium text-amber-200">
                      Sholat Sunnah Hari Raya · {item.hijriYear}
                    </div>
                    <h3 className="font-display text-xl font-bold mt-0.5">
                      Sholat {item.holidayType}
                    </h3>
                  </div>

                  <div className="no-print flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      title="Edit jadwal"
                      className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-md cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      title="Hapus jadwal"
                      className="p-1.5 text-white/80 hover:text-red-200 hover:bg-white/15 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-xs text-stone-500">Tanggal Pelaksanaan</div>
                      <div className="font-semibold text-stone-900 mt-0.5">
                        {formatDateIndo(item.date)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-stone-500">Waktu Sholat</div>
                      <div className="font-mono-tabular font-semibold text-[#0F5132] mt-0.5 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{item.time}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-sm">
                    <div className="text-xs text-stone-500">Lokasi</div>
                    <div className="text-stone-800 mt-0.5 flex items-start gap-1.5">
                      <MapPin className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
                      <span>{item.location || profile.name}</span>
                    </div>
                  </div>

                  <div className="border-t border-stone-200 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div className="bg-[#FAF9F5] border border-stone-200 rounded-lg p-3">
                      <div className="text-[11px] text-stone-500">Imam</div>
                      <div className="font-semibold text-stone-900 mt-0.5">{item.imam}</div>
                    </div>
                    <div className="bg-[#FAF9F5] border border-stone-200 rounded-lg p-3">
                      <div className="text-[11px] text-stone-500">Khatib</div>
                      <div className="font-semibold text-stone-900 mt-0.5">{item.khatib}</div>
                    </div>
                    <div className="bg-[#FAF9F5] border border-stone-200 rounded-lg p-3">
                      <div className="text-[11px] text-stone-500">Bilal / Muadzin</div>
                      <div className="font-semibold text-stone-900 mt-0.5">{item.bilal}</div>
                    </div>
                  </div>

                  {item.notes && (
                    <div className="text-xs text-stone-600 border-t border-stone-200 pt-3">
                      <span className="font-semibold text-stone-800">Catatan: </span>
                      {item.notes}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-xl py-14 text-center text-stone-500">
          <CalendarHeart className="w-9 h-9 mx-auto mb-2 text-stone-300" />
          <p className="text-sm">Belum ada jadwal Sholat Idul Fitri atau Idul Adha.</p>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-stone-200 rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingItem ? 'Edit Jadwal Sholat Hari Raya' : 'Tambah Jadwal Sholat Hari Raya'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Jenis Hari Raya *</label>
                  <select
                    value={form.holidayType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        holidayType: e.target.value as 'Idul Fitri' | 'Idul Adha',
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  >
                    <option value="Idul Fitri">Idul Fitri</option>
                    <option value="Idul Adha">Idul Adha</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Tahun Hijriyah *</label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={form.hijriYear}
                    onChange={(e) => setForm({ ...form, hijriYear: e.target.value })}
                    placeholder="Contoh: 1448 H"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Waktu Pelaksanaan *</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    placeholder="06:30 WIB"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  maxLength={200}
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Imam *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.imam}
                    onChange={(e) => setForm({ ...form, imam: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Khatib *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.khatib}
                    onChange={(e) => setForm({ ...form, khatib: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Bilal / Muadzin *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={form.bilal}
                    onChange={(e) => setForm({ ...form, bilal: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.NOTES_MAX}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Informasi takbiran, pelaksanaan kurban, atau himbauan jamaah..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

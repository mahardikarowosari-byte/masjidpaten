import React, { useMemo, useState } from 'react';
import { Calendar, Edit2, Plus, Printer, Trash2, X } from 'lucide-react';
import type { FridaySchedule, MosqueProfile } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { formatDateIndo, getPasaranJawa } from '../utils/islamicDates';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface JadwalJumatViewProps {
  profile: MosqueProfile;
  schedules: FridaySchedule[];
  onSaveSchedule: (item: FridaySchedule, isEdit: boolean) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const PASARAN_PRESETS = [
  "Jum'at Kliwon",
  "Jum'at Manis",
  "Jum'at Paing",
  "Jum'at Pon",
  "Jum'at Wage",
];

export const JadwalJumatView: React.FC<JadwalJumatViewProps> = ({
  profile,
  schedules,
  onSaveSchedule,
  onDeleteSchedule,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FridaySchedule | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    pasaran: '',
    muadzin: '',
    khatib: '',
    imam: '',
  });

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort((a, b) => a.date.localeCompare(b.date));
  }, [schedules]);

  const upcomingFriday = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return sortedSchedules.find((s) => s.date >= today) ?? sortedSchedules[sortedSchedules.length - 1];
  }, [sortedSchedules]);

  const openAdd = () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    setEditingItem(null);
    setForm({
      date: todayStr,
      pasaran: getPasaranJawa(todayStr),
      muadzin: '',
      khatib: '',
      imam: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: FridaySchedule) => {
    setEditingItem(item);
    setForm({
      date: item.date,
      pasaran: item.pasaran ?? getPasaranJawa(item.date),
      muadzin: item.muadzin,
      khatib: item.khatib,
      imam: item.imam,
    });
    setModalOpen(true);
  };

  const handleDateChange = (val: string) => {
    setForm((prev) => ({
      ...prev,
      date: val,
      pasaran: getPasaranJawa(val),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.date || !form.muadzin.trim() || !form.khatib.trim() || !form.imam.trim()) {
      await notifyWarning('Data Belum Lengkap', 'Tanggal, Muadzin, Khatib, dan Imam wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const payload: FridaySchedule = {
        id: editingItem ? editingItem.id : makeSafeId('jumat'),
        date: form.date,
        pasaran: form.pasaran.trim().slice(0, 40) || getPasaranJawa(form.date),
        muadzin: form.muadzin.trim().slice(0, 120),
        khatib: form.khatib.trim().slice(0, 120),
        imam: form.imam.trim().slice(0, 120),
      };
      await onSaveSchedule(payload, Boolean(editingItem));
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: FridaySchedule) => {
    const ok = await confirmAction({
      title: "Hapus Jadwal Jum'at?",
      text: `Jadwal Sholat Jum'at tanggal ${formatDateIndo(item.date)} akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteSchedule(item.id);
    }
  };

  const handlePrint = async () => {
    const rowsHtml = sortedSchedules
      .map((item, idx) => {
        const hariPasaran = item.pasaran || getPasaranJawa(item.date);
        return `
          <tr>
            <td class="text-center tabular">${idx + 1}</td>
            <td class="tabular">${escapeHtml(formatDateIndo(item.date))}</td>
            <td><strong>${escapeHtml(hariPasaran)}</strong></td>
            <td>${escapeHtml(item.muadzin)}</td>
            <td><strong>${escapeHtml(item.khatib)}</strong></td>
            <td class="text-green">${escapeHtml(item.imam)}</td>
          </tr>
        `;
      })
      .join('');

    await openPrintTab({
      profile,
      documentTitle: "Jadwal Petugas Sholat Jum'at",
      subtitle: 'Muadzin, Khatib & Imam Sholat Jum\'at (Pasaran Jawa)',
      bodyHtml: `
        <table>
          <thead>
            <tr>
              <th class="text-center" style="width:36px">No</th>
              <th style="width:125px">Tanggal</th>
              <th style="width:140px">Hari / Pasaran</th>
              <th>Muadzin</th>
              <th>Khatib</th>
              <th>Imam</th>
            </tr>
          </thead>
          <tbody>
            ${
              rowsHtml ||
              '<tr><td colspan="6" class="text-center">Belum ada jadwal Sholat Jum\'at tercatat.</td></tr>'
            }
          </tbody>
        </table>
      `,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-stone-900">
            Jadwal Sholat Jum&apos;at (Pasaran Jawa)
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Daftar petugas Muadzin, Khatib, dan Imam Sholat Jum&apos;at sesuai pasaran Jawa (Kliwon, Manis, Paing, Pon, Wage) di {profile.name}.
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
            <span>Tambah Jadwal</span>
          </button>
        </div>
      </div>

      {/* Upcoming Friday Spotlight */}
      {upcomingFriday && (
        <div className="bg-[#0F5132] text-white border border-[#0B3D25] rounded-xl p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-amber-200">
                Petugas Sholat Jum&apos;at Terdekat
              </div>
              <div className="font-display text-xl sm:text-2xl font-bold mt-1">
                {upcomingFriday.pasaran || getPasaranJawa(upcomingFriday.date)} ·{' '}
                {formatDateIndo(upcomingFriday.date)}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
              <div className="bg-white/10 rounded-lg px-4 py-2.5">
                <div className="text-[11px] text-emerald-200">Muadzin</div>
                <div className="font-semibold text-sm mt-0.5">{upcomingFriday.muadzin}</div>
              </div>
              <div className="bg-white/10 rounded-lg px-4 py-2.5">
                <div className="text-[11px] text-emerald-200">Khatib</div>
                <div className="font-semibold text-sm mt-0.5">{upcomingFriday.khatib}</div>
              </div>
              <div className="bg-white/10 rounded-lg px-4 py-2.5">
                <div className="text-[11px] text-emerald-200">Imam</div>
                <div className="font-semibold text-sm mt-0.5">{upcomingFriday.imam}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                <th className="py-3.5 px-4 text-center w-12">No</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Tanggal</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Hari Jum&apos;at (Pasaran Jawa)</th>
                <th className="py-3.5 px-4">Muadzin</th>
                <th className="py-3.5 px-4">Khatib</th>
                <th className="py-3.5 px-4">Imam</th>
                <th className="py-3.5 px-4 text-center w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {sortedSchedules.length > 0 ? (
                sortedSchedules.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3 px-4 text-center tabular-nums text-stone-500">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-stone-900 font-medium">
                      {formatDateIndo(item.date)}
                    </td>
                    <td className="py-3 px-4 font-medium text-stone-800 whitespace-nowrap">
                      {item.pasaran || getPasaranJawa(item.date)}
                    </td>
                    <td className="py-3 px-4 text-stone-700">{item.muadzin}</td>
                    <td className="py-3 px-4 font-semibold text-stone-900">{item.khatib}</td>
                    <td className="py-3 px-4 font-semibold text-[#0F5132]">{item.imam}</td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title="Edit jadwal"
                          className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          title="Hapus jadwal"
                          className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-stone-500">
                    <Calendar className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                    <p>Belum ada jadwal Sholat Jum&apos;at tercatat.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-lg w-full p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingItem ? "Edit Jadwal Sholat Jum'at" : "Tambah Jadwal Sholat Jum'at"}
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
                  <label className="block font-medium text-stone-700 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Hari Jum&apos;at (Pasaran Jawa)
                  </label>
                  <input
                    type="text"
                    list="pasaran-jawa-options"
                    maxLength={40}
                    value={form.pasaran}
                    onChange={(e) => setForm({ ...form, pasaran: e.target.value })}
                    placeholder="Contoh: Jum'at Kliwon"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                  <datalist id="pasaran-jawa-options">
                    {PASARAN_PRESETS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Nama Muadzin *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.muadzin}
                  onChange={(e) => setForm({ ...form, muadzin: e.target.value })}
                  placeholder="Contoh: Bpk. Ahmad Sholeh"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Nama Khatib *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.khatib}
                  onChange={(e) => setForm({ ...form, khatib: e.target.value })}
                  placeholder="Contoh: K.H. Ahmad Fauzi"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Nama Imam *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.imam}
                  onChange={(e) => setForm({ ...form, imam: e.target.value })}
                  placeholder="Contoh: Ust. Abdul Karim"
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

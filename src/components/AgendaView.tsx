import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Clock,
  Edit2,
  MapPin,
  Plus,
  Printer,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { AgendaEvent, MosqueProfile } from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { formatDateIndo } from '../utils/islamicDates';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface AgendaViewProps {
  profile: MosqueProfile;
  events: AgendaEvent[];
  onSaveEvent: (item: AgendaEvent, isEdit: boolean) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

const CATEGORIES: AgendaEvent['category'][] = [
  'Pengajian Rutin',
  'TPA / Pendidikan',
  'Kerja Bakti',
  'Santunan Sosial',
  'Rapat Takmir',
  'Hari Besar Islam',
  'Lainnya',
];

const STATUSES: AgendaEvent['status'][] = ['Mendatang', 'Berlangsung', 'Selesai'];

export const AgendaView: React.FC<AgendaViewProps> = ({
  profile,
  events,
  onSaveEvent,
  onDeleteEvent,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgendaEvent | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'Pengajian Rutin' as AgendaEvent['category'],
    date: new Date().toISOString().slice(0, 10),
    time: '19:30 WIB',
    location: 'Ruang Utama Masjid Baitul Mahmud',
    pic: '',
    status: 'Mendatang' as AgendaEvent['status'],
    description: '',
  });

  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => a.date.localeCompare(b.date));
  }, [events]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedEvents.filter((ev) => {
      if (categoryFilter !== 'Semua' && ev.category !== categoryFilter) return false;
      if (statusFilter !== 'Semua' && ev.status !== statusFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.category} ${ev.location} ${ev.pic ?? ''} ${ev.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedEvents, search, categoryFilter, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      title: '',
      category: 'Pengajian Rutin',
      date: new Date().toISOString().slice(0, 10),
      time: '19:30 WIB',
      location: 'Ruang Utama Masjid Baitul Mahmud',
      pic: '',
      status: 'Mendatang',
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: AgendaEvent) => {
    setEditing(ev);
    setForm({
      title: ev.title,
      category: ev.category,
      date: ev.date,
      time: ev.time,
      location: ev.location,
      pic: ev.pic ?? '',
      status: ev.status,
      description: ev.description ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      await notifyWarning('Judul Agenda Kosong', 'Masukkan nama kegiatan terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const payload: AgendaEvent = {
        id: editing ? editing.id : makeSafeId('agenda'),
        title: form.title.trim().slice(0, FIELD_LIMITS.AGENDA_TITLE_MAX),
        category: form.category,
        date: form.date,
        time: (form.time.trim() || '08:00 WIB').slice(0, 40),
        location: (form.location.trim() || 'Masjid Baitul Mahmud').slice(0, 150),
        pic: form.pic.trim().slice(0, 120),
        status: form.status,
        description: form.description.trim().slice(0, FIELD_LIMITS.AGENDA_DESC_MAX),
      };
      await onSaveEvent(payload, Boolean(editing));
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: AgendaEvent) => {
    const ok = await confirmAction({
      title: 'Hapus Agenda Kegiatan?',
      text: `Agenda "${ev.title}" akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) await onDeleteEvent(ev.id);
  };

  const handlePrint = () => {
    const rowsHtml = filtered
      .map(
        (ev, idx) => `
      <tr>
        <td class="center tabular">${idx + 1}</td>
        <td class="center tabular">${formatDateIndo(ev.date)}<div style="font-size:10px;color:#57534e">${escapeHtml(ev.time)}</div></td>
        <td><strong>${escapeHtml(ev.title)}</strong>${ev.description ? `<div style="font-size:10px;color:#57534e">${escapeHtml(ev.description)}</div>` : ''}</td>
        <td class="center">${escapeHtml(ev.category)}</td>
        <td>${escapeHtml(ev.location)}</td>
        <td>${escapeHtml(ev.pic || '-')}</td>
        <td class="center">${escapeHtml(ev.status)}</td>
      </tr>`,
      )
      .join('');

    void openPrintTab({
      documentTitle: 'Agenda Kegiatan & Pengajian Masjid Baitul Mahmud',
      subtitle: `Dicetak pada ${formatDateIndo(new Date().toISOString().slice(0, 10))}`,
      profile,
      landscape: true,
      bodyHtml: `
        <table>
          <thead>
            <tr>
              <th class="center" style="width:38px">No</th>
              <th class="center" style="width:135px">Tanggal &amp; Waktu</th>
              <th>Nama Kegiatan</th>
              <th class="center" style="width:120px">Kategori</th>
              <th style="width:150px">Lokasi</th>
              <th style="width:130px">Penanggung Jawab</th>
              <th class="center" style="width:95px">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="7" class="center">Belum ada agenda kegiatan.</td></tr>'}
          </tbody>
        </table>
      `,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">
            Agenda Kegiatan, Pengajian &amp; Kerja Bakti
          </h2>
          <p className="text-sm text-stone-600">
            Daftar pengajian rutin, TPA, kerja bakti, rapat takmir, santunan sosial, dan peringatan hari besar Islam.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-stone-800 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak F4</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Agenda</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul kegiatan, lokasi, atau penanggung jawab..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
        >
          <option value="Semua">Semua Kategori</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
        >
          <option value="Semua">Semua Status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-stone-500 text-sm">
          Belum ada agenda kegiatan yang sesuai pencarian.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-block px-2.5 py-1 text-xs font-bold rounded-md bg-emerald-50 text-[#0F5132] border border-emerald-200">
                    {ev.category}
                  </span>
                  <span
                    className={`inline-block px-2.5 py-1 text-xs font-bold rounded-md border ${
                      ev.status === 'Selesai'
                        ? 'bg-stone-100 text-stone-700 border-stone-300'
                        : ev.status === 'Berlangsung'
                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                          : 'bg-[#0F5132] text-white border-[#0B3D25]'
                    }`}
                  >
                    {ev.status}
                  </span>
                </div>

                <h3 className="text-base font-bold text-stone-900 mt-3 leading-snug">
                  {ev.title}
                </h3>

                {ev.description && (
                  <p className="text-xs sm:text-sm text-stone-600 mt-1.5 leading-relaxed">
                    {ev.description}
                  </p>
                )}

                <div className="mt-4 space-y-1.5 text-xs text-stone-700">
                  <div className="flex items-center gap-2">
                    <CalendarCheck2 className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                    <span className="font-semibold">{formatDateIndo(ev.date)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                    <span>{ev.time}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                    <span>{ev.location}</span>
                  </div>
                  {ev.pic && (
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                      <span>PJ: {ev.pic}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(ev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-emerald-50 hover:text-[#0F5132] rounded-lg cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(ev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg border border-stone-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0F5132] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editing ? 'Edit Agenda Kegiatan' : 'Tambah Agenda Kegiatan'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 hover:bg-white/15 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Judul Kegiatan *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Contoh: Kerja Bakti Bersih Masjid"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as AgendaEvent['category'] })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as AgendaEvent['status'] })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Waktu</label>
                  <input
                    type="text"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    placeholder="19:30 WIB / Ba'da Isya"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Lokasi</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Penanggung Jawab</label>
                  <input
                    type="text"
                    value={form.pic}
                    onChange={(e) => setForm({ ...form, pic: e.target.value })}
                    placeholder="Nama pengurus / seksi"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Keterangan / Uraian</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Rincian singkat kegiatan (opsional)..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer">
                  {saving ? 'Menyimpan...' : 'Simpan Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

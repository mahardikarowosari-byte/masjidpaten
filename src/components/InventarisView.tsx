import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Package,
  PackageCheck,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { InventoryItem, MosqueProfile } from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { formatDateIndo, formatRupiah } from '../utils/islamicDates';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface InventarisViewProps {
  profile: MosqueProfile;
  items: InventoryItem[];
  onSaveItem: (item: InventoryItem, isEdit: boolean) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
}

const CATEGORIES = [
  'Elektronik & Audio',
  'Perlengkapan Sholat',
  'Perpustakaan & TPQ',
  'Perlengkapan Sosial',
  'Furnitur & Bangunan',
  'Kebersihan & Umum',
  'Lainnya',
];

const CONDITIONS: InventoryItem['condition'][] = ['Baik', 'Perlu Perbaikan', 'Rusak'];

export const InventarisView: React.FC<InventarisViewProps> = ({
  profile,
  items,
  onSaveItem,
  onDeleteItem,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [conditionFilter, setConditionFilter] = useState('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: CATEGORIES[0],
    quantity: '1',
    unit: 'Unit',
    condition: 'Baik' as InventoryItem['condition'],
    acquiredYear: String(new Date().getFullYear()),
    location: '',
    estimatedValue: '0',
    notes: '',
  });

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => a.orderIndex - b.orderIndex || a.name.localeCompare(b.name));
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedItems.filter((item) => {
      if (categoryFilter !== 'Semua' && item.category !== categoryFilter) return false;
      if (conditionFilter !== 'Semua' && item.condition !== conditionFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.location ?? ''} ${item.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedItems, search, categoryFilter, conditionFilter]);

  const stats = useMemo(() => {
    const totalUnits = sortedItems.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    const totalValue = sortedItems.reduce((s, i) => s + (Number(i.estimatedValue) || 0), 0);
    const goodCount = sortedItems.filter((i) => i.condition === 'Baik').length;
    const issueCount = sortedItems.filter((i) => i.condition !== 'Baik').length;
    return { totalUnits, totalValue, goodCount, issueCount };
  }, [sortedItems]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: '',
      category: CATEGORIES[0],
      quantity: '1',
      unit: 'Unit',
      condition: 'Baik',
      acquiredYear: String(new Date().getFullYear()),
      location: '',
      estimatedValue: '0',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      category: item.category,
      quantity: String(item.quantity),
      unit: item.unit,
      condition: item.condition,
      acquiredYear: item.acquiredYear ?? '',
      location: item.location ?? '',
      estimatedValue: String(item.estimatedValue ?? 0),
      notes: item.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      await notifyWarning('Nama Barang Kosong', 'Masukkan nama barang inventaris terlebih dahulu.');
      return;
    }
    const qty = Math.max(0, Number(form.quantity) || 0);
    const val = Math.max(0, Number(form.estimatedValue) || 0);
    setSaving(true);
    try {
      const payload: InventoryItem = {
        id: editing ? editing.id : makeSafeId('inv'),
        name: form.name.trim().slice(0, FIELD_LIMITS.INVENTORY_NAME_MAX),
        category: form.category.trim().slice(0, FIELD_LIMITS.INVENTORY_CATEGORY_MAX),
        quantity: qty,
        unit: (form.unit.trim() || 'Unit').slice(0, FIELD_LIMITS.INVENTORY_UNIT_MAX),
        condition: form.condition,
        acquiredYear: form.acquiredYear.trim().slice(0, 20),
        location: form.location.trim().slice(0, FIELD_LIMITS.INVENTORY_LOCATION_MAX),
        estimatedValue: val,
        notes: form.notes.trim().slice(0, 300),
        orderIndex: editing
          ? editing.orderIndex
          : Math.max(0, ...items.map((i) => i.orderIndex)) + 1,
      };
      await onSaveItem(payload, Boolean(editing));
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: InventoryItem) => {
    const ok = await confirmAction({
      title: 'Hapus Barang Inventaris?',
      text: `Data "${item.name}" akan dihapus dari daftar aset masjid.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteItem(item.id);
    }
  };

  const handlePrint = () => {
    const rowsHtml = filtered
      .map(
        (item, idx) => `
      <tr>
        <td class="center tabular">${idx + 1}</td>
        <td><strong>${escapeHtml(item.name)}</strong>${item.notes ? `<div style="font-size:10px;color:#57534e">${escapeHtml(item.notes)}</div>` : ''}</td>
        <td>${escapeHtml(item.category)}</td>
        <td class="center tabular">${item.quantity} ${escapeHtml(item.unit)}</td>
        <td class="center">${escapeHtml(item.condition)}</td>
        <td class="center tabular">${escapeHtml(item.acquiredYear || '-')}</td>
        <td>${escapeHtml(item.location || '-')}</td>
        <td class="right tabular">${formatRupiah(item.estimatedValue || 0)}</td>
      </tr>`,
      )
      .join('');

    const totalFilteredValue = filtered.reduce((s, i) => s + (Number(i.estimatedValue) || 0), 0);

    void openPrintTab({
      documentTitle: 'Daftar Inventaris & Aset Masjid Baitul Mahmud',
      subtitle: `Dicetak pada ${formatDateIndo(new Date().toISOString().slice(0, 10))} · Total ${filtered.length} Jenis Barang`,
      profile,
      landscape: true,
      bodyHtml: `
        <table>
          <thead>
            <tr>
              <th class="center" style="width:40px">No</th>
              <th>Nama Barang / Aset</th>
              <th>Kategori</th>
              <th class="center" style="width:100px">Jumlah</th>
              <th class="center" style="width:115px">Kondisi</th>
              <th class="center" style="width:70px">Tahun</th>
              <th>Lokasi Simpan</th>
              <th class="right" style="width:130px">Estimasi Nilai</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="8" class="center">Belum ada data inventaris.</td></tr>'}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="7" class="right"><strong>TOTAL ESTIMASI NILAI ASET</strong></td>
              <td class="right tabular"><strong>${formatRupiah(totalFilteredValue)}</strong></td>
            </tr>
          </tfoot>
        </table>
      `,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Inventaris &amp; Aset Masjid</h2>
          <p className="text-sm text-stone-600">
            Pendataan sarana prasarana, perlengkapan ibadah, elektronik, dan aset wakaf {profile.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-stone-800 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak F4</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Barang</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Total Jenis Barang</span>
            <Package className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="text-2xl font-bold text-stone-900 mt-1.5 tabular-nums">
            {sortedItems.length} Jenis
          </div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Total Jumlah Unit</span>
            <PackageCheck className="w-4 h-4 text-[#0F5132]" />
          </div>
          <div className="text-2xl font-bold text-[#0F5132] mt-1.5 tabular-nums">
            {stats.totalUnits} Unit
          </div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-600">
            <span>Kondisi Baik / Perlu Cek</span>
            {stats.issueCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#0F5132]" />
            )}
          </div>
          <div className="text-2xl font-bold text-stone-900 mt-1.5 tabular-nums">
            {stats.goodCount} Baik · <span className="text-amber-700">{stats.issueCount} Perlu Cek</span>
          </div>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-stone-600">Estimasi Nilai Total Aset</div>
          <div className="text-2xl font-bold text-stone-900 mt-1.5 tabular-nums">
            {formatRupiah(stats.totalValue)}
          </div>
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
            placeholder="Cari nama barang, lokasi, atau catatan..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
        >
          <option value="Semua">Semua Kategori</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={conditionFilter}
          onChange={(e) => setConditionFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
        >
          <option value="Semua">Semua Kondisi</option>
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-xs font-bold text-stone-700">
                <th className="py-3 px-4 text-center w-12">No</th>
                <th className="py-3 px-4 text-left">Nama Barang / Aset</th>
                <th className="py-3 px-4 text-left">Kategori</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Jumlah</th>
                <th className="py-3 px-4 text-center">Kondisi</th>
                <th className="py-3 px-4 text-center">Tahun</th>
                <th className="py-3 px-4 text-left">Lokasi</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Estimasi Nilai</th>
                <th className="py-3 px-4 text-center w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 px-4 text-center text-stone-500">
                    Belum ada data inventaris yang sesuai pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3 px-4 text-center text-stone-600 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-stone-900">{item.name}</div>
                      {item.notes && <div className="text-xs text-stone-500 mt-0.5">{item.notes}</div>}
                    </td>
                    <td className="py-3 px-4 text-stone-700 whitespace-nowrap">{item.category}</td>
                    <td className="py-3 px-4 text-center font-semibold text-stone-900 tabular-nums whitespace-nowrap">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 text-xs font-bold rounded-md border ${
                          item.condition === 'Baik'
                            ? 'bg-emerald-50 text-[#0F5132] border-emerald-200'
                            : item.condition === 'Perlu Perbaikan'
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {item.condition}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-stone-700 tabular-nums">
                      {item.acquiredYear || '-'}
                    </td>
                    <td className="py-3 px-4 text-stone-700">{item.location || '-'}</td>
                    <td className="py-3 px-4 text-right font-semibold text-stone-900 tabular-nums whitespace-nowrap">
                      {formatRupiah(item.estimatedValue || 0)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title="Edit"
                          className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          title="Hapus"
                          className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg border border-stone-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0F5132] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editing ? 'Edit Barang Inventaris' : 'Tambah Barang Inventaris'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nama Barang / Aset *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Kipas Angin Dinding"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Kondisi</label>
                  <select
                    value={form.condition}
                    onChange={(e) =>
                      setForm({ ...form, condition: e.target.value as InventoryItem['condition'] })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Jumlah</label>
                  <input
                    type="number"
                    min={0}
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="Unit / Set"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Tahun Beli</label>
                  <input
                    type="text"
                    value={form.acquiredYear}
                    onChange={(e) => setForm({ ...form, acquiredYear: e.target.value })}
                    placeholder="2025"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Lokasi Penyimpanan</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Ruang Utama / Gudang"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Estimasi Nilai (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.estimatedValue}
                    onChange={(e) => setForm({ ...form, estimatedValue: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Keterangan tambahan (opsional)..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

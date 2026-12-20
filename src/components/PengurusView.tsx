import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Printer, Search, Trash2, Users, X } from 'lucide-react';
import type { BoardMember, MosqueProfile } from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface PengurusViewProps {
  profile: MosqueProfile;
  members: BoardMember[];
  isAdmin: boolean;
  onSaveMember: (member: BoardMember, isEdit: boolean) => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
}

const TIER_LABELS: Record<number, string> = {
  1: 'Tingkat 1 — Pelindung / Penasihat',
  2: 'Tingkat 2 — Ketua Takmir',
  3: 'Tingkat 3 — Wakil Ketua',
  4: 'Tingkat 4 — Sekretaris & Bendahara',
  5: 'Tingkat 5 — Koordinator / Anggota Seksi',
};

export const PengurusView: React.FC<PengurusViewProps> = ({
  profile,
  members,
  isAdmin,
  onSaveMember,
  onDeleteMember,
}) => {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<number | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<BoardMember | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<{
    name: string;
    roleTitle: string;
    tier: number;
    section: string;
    parentMemberId: string;
    period: string;
    duty: string;
    orderIndex: number;
    phone: string;
  }>({
    name: '',
    roleTitle: '',
    tier: 5,
    section: 'Seksi Ibadah & Dakwah',
    parentMemberId: '',
    period: '2024 - 2029',
    duty: '',
    orderIndex: 1,
    phone: '',
  });

  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => a.tier - b.tier || a.orderIndex - b.orderIndex);
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedMembers.filter((m) => {
      if (tierFilter !== 'all' && m.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.roleTitle.toLowerCase().includes(q) ||
        m.section.toLowerCase().includes(q)
      );
    });
  }, [sortedMembers, search, tierFilter]);

  const openAdd = () => {
    const nextOrder = sortedMembers.reduce((max, m) => Math.max(max, m.orderIndex), 0) + 1;
    setEditingMember(null);
    setForm({
      name: '',
      roleTitle: '',
      tier: 5,
      section: 'Seksi Ibadah & Dakwah',
      parentMemberId: sortedMembers.find((m) => m.tier === 3)?.id ?? '',
      period: '2024 - 2029',
      duty: '',
      orderIndex: nextOrder,
      phone: '',
    });
    setModalOpen(true);
  };

  const openEdit = (m: BoardMember) => {
    setEditingMember(m);
    setForm({
      name: m.name,
      roleTitle: m.roleTitle,
      tier: m.tier,
      section: m.section,
      parentMemberId: m.parentMemberId ?? '',
      period: m.period ?? '2024 - 2029',
      duty: m.duty ?? '',
      orderIndex: m.orderIndex,
      phone: m.phone ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.roleTitle.trim() || !form.section.trim()) {
      await notifyWarning('Data Belum Lengkap', 'Nama, jabatan, dan bidang wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const memberPayload: BoardMember = {
        id: editingMember ? editingMember.id : makeSafeId('pengurus'),
        name: form.name.trim().slice(0, FIELD_LIMITS.MEMBER_NAME_MAX),
        roleTitle: form.roleTitle.trim().slice(0, FIELD_LIMITS.ROLE_TITLE_MAX),
        tier: Number(form.tier) || 5,
        section: form.section.trim().slice(0, FIELD_LIMITS.SECTION_MAX),
        parentMemberId: form.parentMemberId.trim() || undefined,
        period: form.period.trim().slice(0, 60),
        duty: form.duty.trim().slice(0, FIELD_LIMITS.DUTY_MAX),
        orderIndex: Number(form.orderIndex) || 1,
        ...(isAdmin ? { phone: form.phone.trim().slice(0, 40) } : {}),
      };
      await onSaveMember(memberPayload, Boolean(editingMember));
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: BoardMember) => {
    const ok = await confirmAction({
      title: 'Hapus Pengurus?',
      text: `Data pengurus "${m.name} (${m.roleTitle})" akan dihapus dan bagan struktur akan diperbarui otomatis.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteMember(m.id);
    }
  };

  const handlePrint = async () => {
    const ketua = members.find((m) => m.tier === 2)?.name ?? 'Ketua Takmir';
    const sekretaris =
      members.find((m) => m.roleTitle.toLowerCase().includes('sekretaris'))?.name ?? 'Sekretaris Takmir';

    const rowsHtml = filteredMembers
      .map(
        (m, idx) => `
          <tr>
            <td class="text-center tabular">${idx + 1}</td>
            <td><strong>${escapeHtml(m.name)}</strong></td>
            <td class="text-green">${escapeHtml(m.roleTitle)}</td>
            <td>${escapeHtml(m.section)}</td>
            <td class="tabular">${escapeHtml(m.period || '-')}</td>
            <td>${escapeHtml(m.duty || '-')}</td>
          </tr>
        `,
      )
      .join('');

    await openPrintTab({
      profile,
      documentTitle: 'Daftar Pengurus Takmir Masjid',
      subtitle:
        tierFilter === 'all'
          ? `Total Pengurus Terdaftar: ${filteredMembers.length} Orang`
          : `Filter Tingkat ${tierFilter} · Total: ${filteredMembers.length} Orang`,
      bodyHtml: `
        <table>
          <thead>
            <tr>
              <th class="text-center" style="width:36px">No</th>
              <th>Nama Pengurus</th>
              <th>Jabatan</th>
              <th>Bidang / Seksi</th>
              <th style="width:95px">Periode</th>
              <th>Tugas Pokok</th>
            </tr>
          </thead>
          <tbody>
            ${
              rowsHtml ||
              '<tr><td colspan="6" class="text-center">Belum ada data pengurus.</td></tr>'
            }
          </tbody>
        </table>
      `,
      signatures: {
        leftTitle: 'Ketua Takmir',
        leftName: ketua,
        rightDate: 'Rowosari, ' + new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }),
        rightTitle: 'Sekretaris Takmir',
        rightName: sekretaris,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Daftar Pengurus Takmir
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Susunan pengurus aktif {profile.name}. Setiap perubahan otomatis memperbarui bagan struktur kepengurusan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Daftar</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pengurus</span>
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="no-print mt-5 pt-5 border-t border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, jabatan, atau seksi..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 1, 2, 3, 4, 5] as const).map((tierVal) => (
              <button
                key={String(tierVal)}
                type="button"
                onClick={() => setTierFilter(tierVal)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tierFilter === tierVal
                    ? 'bg-[#0F5132] text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {tierVal === 'all' ? 'Semua Tingkat' : `Tingkat ${tierVal}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden print-container">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                <th className="py-3.5 px-4 text-center w-12">No</th>
                <th className="py-3.5 px-4">Nama Pengurus</th>
                <th className="py-3.5 px-4">Jabatan</th>
                <th className="py-3.5 px-4">Bidang / Seksi</th>
                <th className="py-3.5 px-4">Periode</th>
                <th className="py-3.5 px-4">Tugas Pokok</th>
                {isAdmin && <th className="py-3.5 px-4 no-print">Kontak</th>}
                <th className="py-3.5 px-4 text-center no-print w-28">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 text-sm">
              {filteredMembers.length > 0 ? (
                filteredMembers.map((m, idx) => (
                  <tr key={m.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3 px-4 text-center tabular-nums text-stone-500">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-semibold text-stone-900">
                      {m.name}
                    </td>
                    <td className="py-3 px-4 text-[#0F5132] font-medium">
                      {m.roleTitle}
                    </td>
                    <td className="py-3 px-4 text-stone-700">
                      {m.section}
                    </td>
                    <td className="py-3 px-4 text-stone-600 tabular-nums whitespace-nowrap">
                      {m.period || '-'}
                    </td>
                    <td className="py-3 px-4 text-stone-600 max-w-xs">
                      {m.duty || '-'}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-stone-600 tabular-nums whitespace-nowrap no-print">
                        {m.phone || '-'}
                      </td>
                    )}
                    <td className="py-3 px-4 text-center no-print">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          title="Edit pengurus"
                          className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m)}
                          title="Hapus pengurus"
                          className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-stone-500">
                    <Users className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                    <p>Tidak ada data pengurus yang sesuai filter.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-stone-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingMember ? 'Edit Data Pengurus' : 'Tambah Pengurus Baru'}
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
                  <label className="block font-medium text-stone-700 mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.MEMBER_NAME_MAX}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Bpk. H. Ahmad"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Jabatan *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ROLE_TITLE_MAX}
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    placeholder="Contoh: Ketua Takmir"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Tingkat Hirarki (Untuk Bagan Otomatis) *
                  </label>
                  <select
                    value={form.tier}
                    onChange={(e) => setForm({ ...form, tier: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132] bg-white"
                  >
                    {Object.entries(TIER_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Bidang / Seksi *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.SECTION_MAX}
                    value={form.section}
                    onChange={(e) => setForm({ ...form, section: e.target.value })}
                    placeholder="Contoh: Seksi Pembangunan"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Periode Bakti</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.period}
                    onChange={(e) => setForm({ ...form, period: e.target.value })}
                    placeholder="2024 - 2029"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Nomor Urut</label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={form.orderIndex}
                    onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                {isAdmin && (
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">No. HP (Admin)</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="0812..."
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Tugas Pokok</label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.DUTY_MAX}
                  value={form.duty}
                  onChange={(e) => setForm({ ...form, duty: e.target.value })}
                  placeholder="Deskripsi singkat tanggung jawab pengurus..."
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
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

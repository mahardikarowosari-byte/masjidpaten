import React, { useMemo, useState } from 'react';
import { BookOpen, Coffee, Edit2, MoonStar, Plus, Printer, Trash2, X } from 'lucide-react';
import type { MosqueProfile, RamadhanNgaji, RamadhanTakjil } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { formatDateIndo } from '../utils/islamicDates';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface RamadhanViewProps {
  profile: MosqueProfile;
  takjilList: RamadhanTakjil[];
  ngajiList: RamadhanNgaji[];
  onSaveTakjil: (item: RamadhanTakjil, isEdit: boolean) => Promise<void>;
  onDeleteTakjil: (id: string) => Promise<void>;
  onSaveNgaji: (item: RamadhanNgaji, isEdit: boolean) => Promise<void>;
  onDeleteNgaji: (id: string) => Promise<void>;
}

function getWargaSlots(item: RamadhanTakjil): [string, string, string, string, string] {
  const hasExplicit =
    Boolean(item.warga1) ||
    Boolean(item.warga2) ||
    Boolean(item.warga3) ||
    Boolean(item.warga4) ||
    Boolean(item.warga5);

  if (hasExplicit) {
    return [
      item.warga1 ?? '',
      item.warga2 ?? '',
      item.warga3 ?? '',
      item.warga4 ?? '',
      item.warga5 ?? '',
    ];
  }

  const parts = (item.donorName ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [
    parts[0] ?? '',
    parts[1] ?? '',
    parts[2] ?? '',
    parts[3] ?? '',
    parts[4] ?? '',
  ];
}

export const RamadhanView: React.FC<RamadhanViewProps> = ({
  profile,
  takjilList,
  ngajiList,
  onSaveTakjil,
  onDeleteTakjil,
  onSaveNgaji,
  onDeleteNgaji,
}) => {
  const [subTab, setSubTab] = useState<'takjil' | 'ngaji'>('takjil');

  // Takjil Modal
  const [takjilModalOpen, setTakjilModalOpen] = useState(false);
  const [editingTakjil, setEditingTakjil] = useState<RamadhanTakjil | null>(null);
  const [takjilForm, setTakjilForm] = useState({
    ramadhanDay: 1,
    date: new Date().toISOString().slice(0, 10),
    warga1: '',
    warga2: '',
    warga3: '',
    warga4: '',
    warga5: '',
  });
  const [savingTakjil, setSavingTakjil] = useState(false);

  // Ngaji Modal
  const [ngajiModalOpen, setNgajiModalOpen] = useState(false);
  const [editingNgaji, setEditingNgaji] = useState<RamadhanNgaji | null>(null);
  const [ngajiForm, setNgajiForm] = useState({
    ramadhanDay: 1,
    date: new Date().toISOString().slice(0, 10),
    activityType: 'Kultum Tarawih & Tadarus',
    time: "19:30 WIB (Ba'da Isya)",
    leaderName: '',
    topic: '',
    notes: '',
  });
  const [savingNgaji, setSavingNgaji] = useState(false);

  const sortedTakjil = useMemo(() => {
    return [...takjilList].sort(
      (a, b) => a.ramadhanDay - b.ramadhanDay || a.orderIndex - b.orderIndex,
    );
  }, [takjilList]);

  const sortedNgaji = useMemo(() => {
    return [...ngajiList].sort(
      (a, b) => a.ramadhanDay - b.ramadhanDay || a.orderIndex - b.orderIndex,
    );
  }, [ngajiList]);

  // --- Takjil Handlers ---
  const openAddTakjil = () => {
    const nextDay = Math.min(30, sortedTakjil.length + 1);
    setEditingTakjil(null);
    setTakjilForm({
      ramadhanDay: nextDay,
      date: new Date().toISOString().slice(0, 10),
      warga1: '',
      warga2: '',
      warga3: '',
      warga4: '',
      warga5: '',
    });
    setTakjilModalOpen(true);
  };

  const openEditTakjil = (item: RamadhanTakjil) => {
    const [w1, w2, w3, w4, w5] = getWargaSlots(item);
    setEditingTakjil(item);
    setTakjilForm({
      ramadhanDay: item.ramadhanDay,
      date: item.date,
      warga1: w1,
      warga2: w2,
      warga3: w3,
      warga4: w4,
      warga5: w5,
    });
    setTakjilModalOpen(true);
  };

  const handleSubmitTakjil = async (e: React.FormEvent) => {
    e.preventDefault();
    const wList = [
      takjilForm.warga1.trim().slice(0, 120),
      takjilForm.warga2.trim().slice(0, 120),
      takjilForm.warga3.trim().slice(0, 120),
      takjilForm.warga4.trim().slice(0, 120),
      takjilForm.warga5.trim().slice(0, 120),
    ];
    const combinedSummary = wList.filter(Boolean).join(', ').slice(0, 150);

    if (!takjilForm.date || combinedSummary.length < 2) {
      await notifyWarning(
        'Data Belum Lengkap',
        'Tanggal dan minimal satu nama warga penyedia takjil wajib diisi.',
      );
      return;
    }

    setSavingTakjil(true);
    try {
      const payload: RamadhanTakjil = {
        id: editingTakjil ? editingTakjil.id : makeSafeId('takjil'),
        ramadhanDay: Math.max(1, Math.min(30, Number(takjilForm.ramadhanDay) || 1)),
        date: takjilForm.date,
        donorName: combinedSummary,
        warga1: wList[0],
        warga2: wList[1],
        warga3: wList[2],
        warga4: wList[3],
        warga5: wList[4],
        orderIndex: editingTakjil
          ? editingTakjil.orderIndex
          : Number(takjilForm.ramadhanDay) || sortedTakjil.length + 1,
      };
      await onSaveTakjil(payload, Boolean(editingTakjil));
      setTakjilModalOpen(false);
    } finally {
      setSavingTakjil(false);
    }
  };

  const handleDeleteTakjil = async (item: RamadhanTakjil) => {
    const ok = await confirmAction({
      title: 'Hapus Jadwal Takjil?',
      text: `Jadwal Takjil ${item.ramadhanDay} Ramadhan (${formatDateIndo(item.date)}) akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteTakjil(item.id);
    }
  };

  // --- Ngaji Handlers ---
  const openAddNgaji = () => {
    const nextDay = Math.min(30, sortedNgaji.length + 1);
    setEditingNgaji(null);
    setNgajiForm({
      ramadhanDay: nextDay,
      date: new Date().toISOString().slice(0, 10),
      activityType: 'Ngaji Ramadhan',
      time: '',
      leaderName: '',
      topic: '',
      notes: '',
    });
    setNgajiModalOpen(true);
  };

  const openEditNgaji = (item: RamadhanNgaji) => {
    setEditingNgaji(item);
    setNgajiForm({
      ramadhanDay: item.ramadhanDay,
      date: item.date,
      activityType: item.activityType || 'Ngaji Ramadhan',
      time: item.time ?? '',
      leaderName: item.leaderName,
      topic: item.topic ?? '',
      notes: item.notes ?? '',
    });
    setNgajiModalOpen(true);
  };

  const handleSubmitNgaji = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ngajiForm.leaderName.trim() || !ngajiForm.date) {
      await notifyWarning(
        'Data Belum Lengkap',
        'Tanggal dan nama Ustadz/Pembimbing wajib diisi.',
      );
      return;
    }
    setSavingNgaji(true);
    try {
      const payload: RamadhanNgaji = {
        id: editingNgaji ? editingNgaji.id : makeSafeId('ngaji'),
        ramadhanDay: Math.max(1, Math.min(30, Number(ngajiForm.ramadhanDay) || 1)),
        date: ngajiForm.date,
        activityType: (ngajiForm.activityType || 'Ngaji Ramadhan').trim().slice(0, 100),
        time: ngajiForm.time.trim().slice(0, 40),
        leaderName: ngajiForm.leaderName.trim().slice(0, 150),
        topic: ngajiForm.topic.trim().slice(0, 200),
        notes: ngajiForm.notes.trim().slice(0, 300),
        orderIndex: editingNgaji
          ? editingNgaji.orderIndex
          : Number(ngajiForm.ramadhanDay) || sortedNgaji.length + 1,
      };
      await onSaveNgaji(payload, Boolean(editingNgaji));
      setNgajiModalOpen(false);
    } finally {
      setSavingNgaji(false);
    }
  };

  const handleDeleteNgaji = async (item: RamadhanNgaji) => {
    const ok = await confirmAction({
      title: 'Hapus Jadwal Ngaji?',
      text: `Jadwal Ngaji ${item.ramadhanDay} Ramadhan (${item.leaderName}) akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) {
      await onDeleteNgaji(item.id);
    }
  };

  // --- Print to about:blank New Tab ---
  const handlePrint = async () => {
    if (subTab === 'takjil') {
      const rowsHtml = sortedTakjil
        .map((item, i) => {
          const [w1, w2, w3, w4, w5] = getWargaSlots(item);
          return `
          <tr>
            <td class="text-center tabular">${i + 1}</td>
            <td class="text-center tabular"><strong>${item.ramadhanDay} Ramadhan</strong></td>
            <td class="tabular">${escapeHtml(formatDateIndo(item.date))}</td>
            <td>${escapeHtml(w1 || '-')}</td>
            <td>${escapeHtml(w2 || '-')}</td>
            <td>${escapeHtml(w3 || '-')}</td>
            <td>${escapeHtml(w4 || '-')}</td>
            <td>${escapeHtml(w5 || '-')}</td>
          </tr>`;
        })
        .join('');

      await openPrintTab({
        profile,
        documentTitle: 'Jadwal Takjil Berbuka Puasa Ramadhan',
        subtitle: `Panitia Amaliyah Ramadhan · ${profile.name}`,
        landscape: true,
        bodyHtml: `
          <table>
            <thead>
              <tr>
                <th rowspan="2" class="text-center" style="width:34px;vertical-align:middle;">No</th>
                <th rowspan="2" class="text-center" style="width:105px;vertical-align:middle;">Ramadhan</th>
                <th rowspan="2" style="width:120px;vertical-align:middle;">Tanggal</th>
                <th colspan="5" class="text-center">Nama Warga</th>
              </tr>
              <tr>
                <th class="text-center">1</th>
                <th class="text-center">2</th>
                <th class="text-center">3</th>
                <th class="text-center">4</th>
                <th class="text-center">5</th>
              </tr>
            </thead>
            <tbody>
              ${
                rowsHtml ||
                '<tr><td colspan="8" class="text-center">Belum ada jadwal takjil Ramadhan tercatat.</td></tr>'
              }
            </tbody>
          </table>
        `,
      });
    } else {
      const rowsHtml = sortedNgaji
        .map(
          (item, i) => `
          <tr>
            <td class="text-center tabular">${i + 1}</td>
            <td class="text-center tabular"><strong>${item.ramadhanDay} Ramadhan</strong></td>
            <td class="tabular">${escapeHtml(formatDateIndo(item.date))}</td>
            <td><strong>${escapeHtml(item.leaderName)}</strong></td>
          </tr>`,
        )
        .join('');

      await openPrintTab({
        profile,
        documentTitle: 'Jadwal Ngaji Ramadhan',
        subtitle: `Panitia Amaliyah Ramadhan · ${profile.name}`,
        bodyHtml: `
          <table>
            <thead>
              <tr>
                <th class="text-center" style="width:44px">No</th>
                <th class="text-center" style="width:130px">Ramadhan</th>
                <th style="width:155px">Tanggal</th>
                <th>Ustadz / Pembimbing</th>
              </tr>
            </thead>
            <tbody>
              ${
                rowsHtml ||
                '<tr><td colspan="4" class="text-center">Belum ada jadwal ngaji Ramadhan tercatat.</td></tr>'
              }
            </tbody>
          </table>
        `,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Menu Switch */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#0F5132] flex items-center gap-1.5">
              <MoonStar className="w-4 h-4" />
              <span>Amaliyah Ramadhan · {profile.name}</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-stone-900 mt-1">
              Jadwal Takjil &amp; Ngaji Ramadhan
            </h2>
            <p className="text-sm text-stone-600 mt-0.5">
              Pengaturan jadwal takjil warga (5 petugas per hari) serta jadwal ngaji, tadarus, dan kultum selama bulan Ramadhan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak {subTab === 'takjil' ? 'Jadwal Takjil' : 'Jadwal Ngaji'}</span>
            </button>
            <button
              type="button"
              onClick={subTab === 'takjil' ? openAddTakjil : openAddNgaji}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{subTab === 'takjil' ? 'Tambah Jadwal Takjil' : 'Tambah Jadwal Ngaji'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs inside Ramadhan Menu */}
        <div className="mt-5 pt-4 border-t border-stone-200 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('takjil')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'takjil'
                ? 'bg-[#0F5132] text-white'
                : 'bg-[#FAF9F5] text-stone-700 border border-stone-200 hover:bg-stone-100'
            }`}
          >
            <Coffee className="w-4 h-4" />
            <span>Jadwal Takjil Ramadhan ({sortedTakjil.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('ngaji')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'ngaji'
                ? 'bg-[#0F5132] text-white'
                : 'bg-[#FAF9F5] text-stone-700 border border-stone-200 hover:bg-stone-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Jadwal Ngaji Ramadhan ({sortedNgaji.length})</span>
          </button>
        </div>
      </div>

      {/* Table Content */}
      {subTab === 'takjil' ? (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                  <th rowSpan={2} className="py-3 px-3 text-center w-12 border-r border-stone-200">
                    No
                  </th>
                  <th
                    rowSpan={2}
                    className="py-3 px-3 text-center whitespace-nowrap border-r border-stone-200"
                  >
                    Ramadhan
                  </th>
                  <th
                    rowSpan={2}
                    className="py-3 px-4 whitespace-nowrap border-r border-stone-200"
                  >
                    Tanggal
                  </th>
                  <th
                    colSpan={5}
                    className="py-2 px-4 text-center border-b border-r border-stone-200 bg-emerald-50/70 text-[#0F5132]"
                  >
                    Nama Warga (5 Kolom Baris ke Samping)
                  </th>
                  <th rowSpan={2} className="py-3 px-3 text-center w-24">
                    Aksi
                  </th>
                </tr>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-600">
                  <th className="py-2 px-3 text-center border-r border-stone-200">Warga 1</th>
                  <th className="py-2 px-3 text-center border-r border-stone-200">Warga 2</th>
                  <th className="py-2 px-3 text-center border-r border-stone-200">Warga 3</th>
                  <th className="py-2 px-3 text-center border-r border-stone-200">Warga 4</th>
                  <th className="py-2 px-3 text-center border-r border-stone-200">Warga 5</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {sortedTakjil.length > 0 ? (
                  sortedTakjil.map((item, idx) => {
                    const [w1, w2, w3, w4, w5] = getWargaSlots(item);
                    return (
                      <tr key={item.id} className="hover:bg-stone-50/80 transition-colors">
                        <td className="py-3 px-3 text-center tabular-nums text-stone-500 border-r border-stone-200">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3 text-center font-semibold text-[#0F5132] whitespace-nowrap border-r border-stone-200">
                          {item.ramadhanDay} Ramadhan
                        </td>
                        <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-stone-700 border-r border-stone-200">
                          {formatDateIndo(item.date)}
                        </td>
                        <td className="py-3 px-3 font-medium text-stone-900 border-r border-stone-200">
                          {w1 || '-'}
                        </td>
                        <td className="py-3 px-3 font-medium text-stone-900 border-r border-stone-200">
                          {w2 || '-'}
                        </td>
                        <td className="py-3 px-3 font-medium text-stone-900 border-r border-stone-200">
                          {w3 || '-'}
                        </td>
                        <td className="py-3 px-3 font-medium text-stone-900 border-r border-stone-200">
                          {w4 || '-'}
                        </td>
                        <td className="py-3 px-3 font-medium text-stone-900 border-r border-stone-200">
                          {w5 || '-'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTakjil(item)}
                              title="Edit jadwal takjil"
                              className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTakjil(item)}
                              title="Hapus jadwal takjil"
                              className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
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
                    <td colSpan={9} className="py-12 text-center text-stone-500">
                      Belum ada jadwal takjil Ramadhan tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-700">
                  <th className="py-3.5 px-4 text-center w-14">No</th>
                  <th className="py-3.5 px-4 text-center whitespace-nowrap w-40">Ramadhan</th>
                  <th className="py-3.5 px-4 whitespace-nowrap w-48">Tanggal</th>
                  <th className="py-3.5 px-4">Ustadz / Pembimbing</th>
                  <th className="py-3.5 px-4 text-center w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {sortedNgaji.length > 0 ? (
                  sortedNgaji.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-stone-50/80 transition-colors">
                      <td className="py-3 px-4 text-center tabular-nums text-stone-500">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-[#0F5132] whitespace-nowrap">
                        {item.ramadhanDay} Ramadhan
                      </td>
                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap text-stone-700">
                        {formatDateIndo(item.date)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-stone-900">{item.leaderName}</td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditNgaji(item)}
                            title="Edit jadwal ngaji"
                            className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNgaji(item)}
                            title="Hapus jadwal ngaji"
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
                    <td colSpan={5} className="py-12 text-center text-stone-500">
                      Belum ada jadwal ngaji Ramadhan tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Takjil (5 Kolom Nama Warga) */}
      {takjilModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingTakjil ? 'Edit Jadwal Takjil Ramadhan' : 'Tambah Jadwal Takjil Ramadhan'}
              </h3>
              <button
                type="button"
                onClick={() => setTakjilModalOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTakjil} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Hari Ramadhan ke- (1–30) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={30}
                    value={takjilForm.ramadhanDay}
                    onChange={(e) =>
                      setTakjilForm({ ...takjilForm, ramadhanDay: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={takjilForm.date}
                    onChange={(e) => setTakjilForm({ ...takjilForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="border-t border-stone-200 pt-4">
                <div className="font-semibold text-stone-900 mb-3">
                  Daftar Nama Warga Penyedia Takjil (5 Kolom ke Samping)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Nama Warga 1 *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={takjilForm.warga1}
                      onChange={(e) => setTakjilForm({ ...takjilForm, warga1: e.target.value })}
                      placeholder="Contoh: Bpk. H. M. Shodiq"
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Nama Warga 2
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={takjilForm.warga2}
                      onChange={(e) => setTakjilForm({ ...takjilForm, warga2: e.target.value })}
                      placeholder="Contoh: Bpk. H. Zaenal Abidin"
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Nama Warga 3
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={takjilForm.warga3}
                      onChange={(e) => setTakjilForm({ ...takjilForm, warga3: e.target.value })}
                      placeholder="Contoh: Bpk. Sutrisno"
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Nama Warga 4
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={takjilForm.warga4}
                      onChange={(e) => setTakjilForm({ ...takjilForm, warga4: e.target.value })}
                      placeholder="Contoh: Bpk. Nur Khamid"
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Nama Warga 5
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={takjilForm.warga5}
                      onChange={(e) => setTakjilForm({ ...takjilForm, warga5: e.target.value })}
                      placeholder="Contoh: Bpk. Karyono"
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setTakjilModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTakjil}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingTakjil ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ngaji */}
      {ngajiModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-lg w-full p-4 sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3.5 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {editingNgaji ? 'Edit Jadwal Ngaji Ramadhan' : 'Tambah Jadwal Ngaji Ramadhan'}
              </h3>
              <button
                type="button"
                onClick={() => setNgajiModalOpen(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNgaji} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Hari Ramadhan ke- (1–30) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={30}
                    value={ngajiForm.ramadhanDay}
                    onChange={(e) =>
                      setNgajiForm({ ...ngajiForm, ramadhanDay: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={ngajiForm.date}
                    onChange={(e) => setNgajiForm({ ...ngajiForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Ustadz / Pembimbing *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={ngajiForm.leaderName}
                  onChange={(e) => setNgajiForm({ ...ngajiForm, leaderName: e.target.value })}
                  placeholder="Contoh: K.H. Ahmad Fauzi"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setNgajiModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNgaji}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingNgaji ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

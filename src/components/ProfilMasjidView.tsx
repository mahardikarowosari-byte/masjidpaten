import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Mail,
  MapPin,
  Network,
  PackageCheck,
  Phone,
  Users,
  X,
} from 'lucide-react';
import type { BoardMember, InventoryItem, MosqueProfile } from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { notifyWarning } from '../utils/alerts';
import { PengurusView } from './PengurusView';
import { StrukturKepengurusanView } from './StrukturKepengurusanView';
import { InventarisView } from './InventarisView';

export type ProfilSubTab = 'umum' | 'pengurus' | 'struktur' | 'inventaris';

interface ProfilMasjidViewProps {
  profile: MosqueProfile;
  onSaveProfile: (updated: MosqueProfile) => Promise<void>;
  boardMembers: BoardMember[];
  boardCount: number;
  kasSaldo: number;
  isAdmin: boolean;
  onSaveMember: (member: BoardMember, isEdit: boolean) => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
  inventoryItems: InventoryItem[];
  onSaveInventoryItem: (item: InventoryItem, isEdit: boolean) => Promise<void>;
  onDeleteInventoryItem: (id: string) => Promise<void>;
  activeSubTab: ProfilSubTab;
  onChangeSubTab: (sub: ProfilSubTab) => void;
}

const SUB_TABS: {
  id: ProfilSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'umum', label: 'Profil Umum', icon: Building2 },
  { id: 'pengurus', label: 'Pengurus', icon: Users },
  { id: 'struktur', label: 'Struktur Kepengurusan', icon: Network },
  { id: 'inventaris', label: 'Inventaris', icon: PackageCheck },
];

export const ProfilMasjidView: React.FC<ProfilMasjidViewProps> = ({
  profile,
  onSaveProfile,
  boardMembers,
  boardCount,
  isAdmin,
  onSaveMember,
  onDeleteMember,
  inventoryItems,
  onSaveInventoryItem,
  onDeleteInventoryItem,
  activeSubTab,
  onChangeSubTab,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<MosqueProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [profile.heroPhotoDataUrl]);

  const openEdit = () => {
    setForm(profile);
    setIsEditing(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.address.trim()) {
      await notifyWarning('Data Belum Lengkap', 'Nama masjid dan alamat wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        ...form,
        name: form.name.trim().slice(0, FIELD_LIMITS.MOSQUE_NAME_MAX),
        address: form.address.trim().slice(0, FIELD_LIMITS.ADDRESS_MAX),
      });
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const facilityList = (profile.facilities ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar grouping Profil Umum, Pengurus, Struktur Kepengurusan & Inventaris */}
      <div className="no-print bg-white border border-stone-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Profil Masjid
            </h2>
            <p className="text-sm text-stone-600 mt-0.5">
              Identitas masjid, daftar pengurus, struktur kepengurusan, serta inventaris &amp; aset dalam satu menu terpadu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SUB_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSubTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeSubTab(item.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0F5132] text-white border-[#0F5132]'
                      : 'bg-[#FAF9F5] text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeSubTab === 'umum' && (
        <div className="space-y-8">
      {/* Hero Banner Split */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <p className="font-arabic text-xl text-[#0F5132] mb-2">
              بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
            </p>
            <div className="text-xs font-medium text-stone-500 mb-2">
              Profil Resmi Masjid · Dk. Paten · Kab. Batang
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-stone-900 tracking-tight text-balance">
              {profile.name}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-stone-600 flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#0F5132] shrink-0 mt-1" />
              <span>{profile.address}</span>
            </p>

            <p className="mt-5 text-sm sm:text-[15px] text-stone-700 leading-relaxed max-w-2xl">
              {profile.history}
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div>
                <div className="text-xs text-stone-500">Tahun Berdiri</div>
                <div className="font-semibold text-stone-900 tabular-nums">
                  {profile.foundedYear || '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-500">Luas Tanah</div>
                <div className="font-semibold text-stone-900">
                  {profile.landArea || '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-500">Daya Tampung</div>
                <div className="font-semibold text-stone-900">
                  {profile.capacity || '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-500">Pengurus Aktif</div>
                <div className="font-semibold text-stone-900 tabular-nums">
                  {boardCount} Orang
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={openEdit}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Profil Masjid</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[260px] bg-emerald-950">
          {!imgError ? (
            <img
              src={
                profile.heroPhotoDataUrl ||
                '/src/assets/images/masjid_baitul_mahmud_hero_1797563142783.jpg'
              }
              alt="Tampak depan Masjid Baitul Mahmud Dk. Paten Ds. Rowosari Kec. Limpung Kab. Batang"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-emerald-100 islamic-lattice-bg">
              <Building2 className="w-12 h-12 mb-3 text-amber-300" />
              <div className="font-display text-lg font-semibold">{profile.name}</div>
              <div className="text-xs text-emerald-200 mt-1">{profile.address}</div>
            </div>
          )}
        </div>
      </section>

      {/* Visi, Misi & Fasilitas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-display text-xl font-semibold text-stone-900 mb-2">
              Visi Masjid
            </h3>
            <p className="text-sm sm:text-[15px] text-stone-700 leading-relaxed">
              {profile.vision || '-'}
            </p>
          </div>

          <div className="border-t border-stone-200 pt-6">
            <h3 className="font-display text-xl font-semibold text-stone-900 mb-3">
              Misi Kemakmuran Masjid
            </h3>
            <div className="text-sm sm:text-[15px] text-stone-700 leading-relaxed whitespace-pre-line">
              {profile.mission || '-'}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div>
            <h3 className="font-display text-xl font-semibold text-stone-900 mb-3">
              Sarana & Fasilitas Ibadah
            </h3>
            <ul className="space-y-2.5 text-sm text-stone-700">
              {facilityList.length > 0 ? (
                facilityList.map((fac, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#0F5132] shrink-0 mt-0.5" />
                    <span>{fac}</span>
                  </li>
                ))
              ) : (
                <li className="text-stone-500">Belum ada data fasilitas.</li>
              )}
            </ul>
          </div>

          <div className="border-t border-stone-200 pt-5 space-y-2.5 text-sm">
            <div className="font-semibold text-stone-900">Kontak Sekretariat Takmir</div>
            <div className="flex items-center gap-2 text-stone-700">
              <Building2 className="w-4 h-4 text-[#0F5132] shrink-0" />
              <span>Luas Bangunan: {profile.buildingArea || '-'}</span>
            </div>
            <div className="flex items-center gap-2 text-stone-700">
              <Phone className="w-4 h-4 text-[#0F5132] shrink-0" />
              <span className="tabular-nums">{profile.phone || '-'}</span>
            </div>
            <div className="flex items-center gap-2 text-stone-700">
              <Mail className="w-4 h-4 text-[#0F5132] shrink-0" />
              <span>{profile.email || '-'}</span>
            </div>
            <div className="flex items-center gap-2 text-stone-700">
              <Users className="w-4 h-4 text-[#0F5132] shrink-0" />
              <span>Kapasitas: {profile.capacity || '-'}</span>
            </div>
          </div>
        </div>
      </div>
        </div>
      )}

      {activeSubTab === 'pengurus' && (
        <PengurusView
          profile={profile}
          members={boardMembers}
          isAdmin={isAdmin}
          onSaveMember={onSaveMember}
          onDeleteMember={onDeleteMember}
        />
      )}

      {activeSubTab === 'struktur' && (
        <StrukturKepengurusanView
          profile={profile}
          members={boardMembers}
          onGoToPengurus={() => onChangeSubTab('pengurus')}
        />
      )}

      {activeSubTab === 'inventaris' && (
        <InventarisView
          profile={profile}
          items={inventoryItems}
          onSaveItem={onSaveInventoryItem}
          onDeleteItem={onDeleteInventoryItem}
        />
      )}

      {/* Edit Modal */}
      {isEditing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4 mb-5">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Edit Profil Masjid
              </h3>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Nama Masjid</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.MOSQUE_NAME_MAX}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Tahun Berdiri</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.foundedYear ?? ''}
                    onChange={(e) => setForm({ ...form, foundedYear: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Alamat Lengkap</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ADDRESS_MAX}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Luas Tanah</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.landArea ?? ''}
                    onChange={(e) => setForm({ ...form, landArea: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Luas Bangunan</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.buildingArea ?? ''}
                    onChange={(e) => setForm({ ...form, buildingArea: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Kapasitas Jamaah</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.capacity ?? ''}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Telepon / WhatsApp Takmir</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.phone ?? ''}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Email Sekretariat</label>
                  <input
                    type="email"
                    maxLength={120}
                    value={form.email ?? ''}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Sejarah Singkat</label>
                <textarea
                  rows={3}
                  maxLength={3000}
                  value={form.history ?? ''}
                  onChange={(e) => setForm({ ...form, history: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Visi</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.vision ?? ''}
                  onChange={(e) => setForm({ ...form, vision: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Misi (pisahkan dengan baris baru)</label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={form.mission ?? ''}
                  onChange={(e) => setForm({ ...form, mission: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Fasilitas (pisahkan dengan koma)
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={form.facilities ?? ''}
                  onChange={(e) => setForm({ ...form, facilities: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

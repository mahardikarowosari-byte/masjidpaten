import React, { useState } from 'react';
import { Calendar, CalendarHeart, MoonStar } from 'lucide-react';
import type {
  EidSchedule,
  FridaySchedule,
  MosqueProfile,
  RamadhanNgaji,
  RamadhanTakjil,
} from '../types/mosque';
import { JadwalJumatView } from './JadwalJumatView';
import { JadwalHariRayaView } from './JadwalHariRayaView';
import { RamadhanView } from './RamadhanView';

interface JadwalMasjidViewProps {
  profile: MosqueProfile;
  fridaySchedules: FridaySchedule[];
  eidSchedules: EidSchedule[];
  takjilList: RamadhanTakjil[];
  ngajiList: RamadhanNgaji[];
  onSaveFridaySchedule: (s: FridaySchedule, isEdit: boolean) => Promise<void>;
  onDeleteFridaySchedule: (id: string) => Promise<void>;
  onSaveEidSchedule: (s: EidSchedule, isEdit: boolean) => Promise<void>;
  onDeleteEidSchedule: (id: string) => Promise<void>;
  onSaveTakjil: (item: RamadhanTakjil, isEdit: boolean) => Promise<void>;
  onDeleteTakjil: (id: string) => Promise<void>;
  onSaveNgaji: (item: RamadhanNgaji, isEdit: boolean) => Promise<void>;
  onDeleteNgaji: (id: string) => Promise<void>;
}

type JadwalSubTab = 'jumat' | 'hari-raya' | 'ramadhan';

const SUB_TABS: {
  id: JadwalSubTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'jumat',
    label: "Jadwal Jum'at",
    desc: 'Imam, Khatib, Muadzin & Pasaran Jawa',
    icon: Calendar,
  },
  {
    id: 'hari-raya',
    label: 'Idul Fitri & Idul Adha',
    desc: 'Petugas & Pelaksanaan Sholat Hari Raya',
    icon: CalendarHeart,
  },
  {
    id: 'ramadhan',
    label: 'Ramadhan',
    desc: 'Jadwal Takjil 5 Warga & Ngaji Ramadhan',
    icon: MoonStar,
  },
];

export const JadwalMasjidView: React.FC<JadwalMasjidViewProps> = ({
  profile,
  fridaySchedules,
  eidSchedules,
  takjilList,
  ngajiList,
  onSaveFridaySchedule,
  onDeleteFridaySchedule,
  onSaveEidSchedule,
  onDeleteEidSchedule,
  onSaveTakjil,
  onDeleteTakjil,
  onSaveNgaji,
  onDeleteNgaji,
}) => {
  const [subTab, setSubTab] = useState<JadwalSubTab>('jumat');

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar grouping Jum'at, Idul Fitri & Adha, and Ramadhan */}
      <div className="no-print bg-white border border-stone-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Jadwal Masjid
            </h2>
            <p className="text-sm text-stone-600 mt-0.5">
              Kelola jadwal Sholat Jum&apos;at, Sholat Idul Fitri &amp; Idul Adha, serta kegiatan Ramadhan dalam satu menu terpadu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SUB_TABS.map((item) => {
              const Icon = item.icon;
              const isActive = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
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

      {/* Active sub-view */}
      {subTab === 'jumat' && (
        <JadwalJumatView
          profile={profile}
          schedules={fridaySchedules}
          onSaveSchedule={onSaveFridaySchedule}
          onDeleteSchedule={onDeleteFridaySchedule}
        />
      )}

      {subTab === 'hari-raya' && (
        <JadwalHariRayaView
          profile={profile}
          schedules={eidSchedules}
          onSaveSchedule={onSaveEidSchedule}
          onDeleteSchedule={onDeleteEidSchedule}
        />
      )}

      {subTab === 'ramadhan' && (
        <RamadhanView
          profile={profile}
          takjilList={takjilList}
          ngajiList={ngajiList}
          onSaveTakjil={onSaveTakjil}
          onDeleteTakjil={onDeleteTakjil}
          onSaveNgaji={onSaveNgaji}
          onDeleteNgaji={onDeleteNgaji}
        />
      )}
    </div>
  );
};

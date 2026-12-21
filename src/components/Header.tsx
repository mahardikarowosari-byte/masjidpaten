import React, { useEffect, useState } from 'react';
import {
  Building2,
  CalendarCheck2,
  CalendarDays,
  Clock,
  HandHeart,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Settings,
  Tv,
  Wallet,
} from 'lucide-react';
import type { MenuTab, MosqueProfile } from '../types/mosque';
import { formatHijriDate, formatNationalDate } from '../utils/islamicDates';
import { MosqueLogo } from './MosqueLogo';
import { InstallAppButton } from './InstallAppButton';

interface HeaderProps {
  profile: MosqueProfile;
  activeTab: MenuTab;
  onSelectTab: (tab: MenuTab) => void;
  onLogout?: () => void;
}

const NAV_ITEMS: { id: MenuTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dasbor', label: 'Dasbor', icon: LayoutDashboard },
  { id: 'profil', label: 'Profil Masjid', icon: Building2 },
  { id: 'keuangan', label: 'Keuangan', icon: Wallet },
  { id: 'jadwal-sholat', label: 'Jadwal Sholat', icon: Clock },
  { id: 'jadwal-masjid', label: 'Jadwal Masjid', icon: CalendarDays },
  { id: 'zakat-qurban', label: 'Zakat & Qurban', icon: HandHeart },
  { id: 'agenda', label: 'Agenda', icon: CalendarCheck2 },
  { id: 'layar-tv', label: 'Layar TV', icon: Tv },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

export const Header: React.FC<HeaderProps> = ({
  profile,
  activeTab,
  onSelectTab,
  onLogout,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const national = formatNationalDate(now);
  const hijri = formatHijriDate(now);

  const runningEnabled = profile.runningTextEnabled ?? true;
  const runningText =
    profile.runningText?.trim() ||
    'Selamat datang di Masjid Baitul Mahmud Dk. Paten Ds. Rowosari Kec. Limpung Kab. Batang.';
  const runningColor = profile.runningTextColor || '#FEF3C7';
  const runningBg = profile.runningTextBgColor || '#0B3D25';
  const runningDuration = Math.min(120, Math.max(8, Number(profile.runningTextSpeed ?? 28)));

  return (
    <header className="no-print bg-white border-b border-stone-200 sticky top-0 z-30">
      {/* Islamic Emerald Top Accent Ribbon (Full Width) */}
      <div className="islamic-lattice-bg text-stone-100 border-b border-amber-500/30">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Pojok Kiri: Logo Masjid + Nama Masjid */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="shrink-0 rounded-xl p-1 bg-white/95 border border-amber-300/60">
              <MosqueLogo logoDataUrl={profile.logoDataUrl} className="w-10 h-10 sm:w-14 sm:h-14" />
            </div>

            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white leading-tight">
                {profile.name}
              </h1>
              <p className="text-[11px] sm:text-sm text-emerald-100/90 mt-0.5 leading-snug">
                {profile.address}
              </p>
            </div>
          </div>

          {/* Pojok Kanan: Hari, Tanggal Nasional, Tanggal Hijriyah, Jam Realtime */}
          <div className="flex items-center justify-between md:justify-end gap-3 sm:gap-6 min-w-0 border-t border-white/10 pt-2 md:border-t-0 md:pt-0">
            <div className="text-left md:text-right">
              <div className="text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                {national.fullDate}
              </div>
              <div className="text-xs text-amber-200/95 font-medium whitespace-nowrap mt-0.5">
                {hijri}
              </div>
            </div>
            <div className="h-9 w-px bg-white/20 hidden sm:block" aria-hidden="true" />
            <div className="text-right">
              <div className="font-mono-tabular text-lg sm:text-xl font-semibold text-white tracking-tight whitespace-nowrap">
                {national.timeStr}
              </div>
              <div className="text-[11px] text-emerald-200/85 whitespace-nowrap">
                Waktu Setempat · Limpung
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Bar (Full Width with Log out button) */}
      <div className="bg-white border-b border-stone-200">
        <div className="w-full px-2 sm:px-5 lg:px-6 flex items-center gap-2 sm:gap-3">
          <nav
            aria-label="Menu Utama"
            className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto py-2 no-scrollbar flex-1 min-w-0 snap-x"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 snap-start cursor-pointer ${
                    isActive
                      ? 'bg-[#0F5132] text-white'
                      : 'text-stone-700 hover:text-[#0F5132] hover:bg-stone-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <InstallAppButton />

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Keluar dari website"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden min-[420px]:inline">Keluar</span>
            </button>
          )}
        </div>
      </div>

      {/* Running Text Bar di bawah Header */}
      {runningEnabled && runningText && (
        <div
          className="running-text-wrapper w-full overflow-hidden border-b border-black/10 flex items-center"
          style={{ backgroundColor: runningBg, color: runningColor }}
        >
          <div
            className="shrink-0 z-10 px-3 py-1.5 flex items-center gap-1.5 border-r border-white/15 font-semibold text-xs uppercase tracking-wide"
            style={{ backgroundColor: runningBg }}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Informasi</span>
          </div>
          <div className="flex-1 overflow-hidden py-1.5">
            <div
              className="running-text-track text-xs sm:text-sm font-medium"
              style={{ animationDuration: `${runningDuration}s` }}
            >
              <span className="px-10">{runningText}</span>
              <span className="px-10" aria-hidden="true">
                {runningText}
              </span>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

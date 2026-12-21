import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ImagePlus,
  LogIn,
  Maximize2,
  Megaphone,
  Minimize2,
  MoonStar,
  MoreVertical,
  PauseCircle,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AgendaEvent,
  EidSchedule,
  FinanceLedger,
  FinanceTransaction,
  FridaySchedule,
  MosqueProfile,
  PrayerConfig,
  RamadhanNgaji,
  RamadhanTakjil,
} from '../types/mosque';
import {
  calculatePrayerTimes,
  formatDateIndo,
  formatHijriDate,
  formatNationalDate,
  formatRupiah,
  getPasaranJawa,
} from '../utils/islamicDates';
import { MosqueLogo } from './MosqueLogo';
import { formatShortCountdown, type PrayerReminderState } from '../hooks/usePrayerReminder';

interface DisplayTvViewProps {
  profile: MosqueProfile;
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  fridaySchedules: FridaySchedule[];
  eidSchedules?: EidSchedule[];
  ramadhanTakjil?: RamadhanTakjil[];
  ramadhanNgaji?: RamadhanNgaji[];
  agendaEvents: AgendaEvent[];
  prayerConfig: PrayerConfig;
  reminderState?: PrayerReminderState;
  onUploadTvBg: (file: File) => Promise<void>;
  onResetTvBg: () => Promise<void>;
  onExit: () => void;
  landingMode?: boolean;
  onOpenLogin?: () => void;
}

const PRAYER_SLOTS: {
  key: 'imsak' | 'subuh' | 'terbit' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';
  label: string;
  isFardhu: boolean;
}[] = [
  { key: 'imsak', label: 'Imsak', isFardhu: false },
  { key: 'subuh', label: 'Subuh', isFardhu: true },
  { key: 'terbit', label: 'Syuruq', isFardhu: false },
  { key: 'dzuhur', label: 'Dzuhur', isFardhu: true },
  { key: 'ashar', label: 'Ashar', isFardhu: true },
  { key: 'maghrib', label: 'Maghrib', isFardhu: true },
  { key: 'isya', label: 'Isya', isFardhu: true },
];

function parseTimeToSeconds(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v) || 0);
  return h * 3600 + m * 60;
}

function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getLocalDateKey(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

type TvScheduleSlide = 'jumat' | 'ramadhan' | 'eid';

export const DisplayTvView: React.FC<DisplayTvViewProps> = ({
  profile,
  ledgers,
  transactionsByLedger,
  fridaySchedules,
  eidSchedules = [],
  ramadhanTakjil = [],
  ramadhanNgaji = [],
  agendaEvents,
  prayerConfig,
  reminderState,
  onUploadTvBg,
  onResetTvBg,
  onExit,
  landingMode = false,
  onOpenLogin,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (landingMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (controlsOpen) {
          setControlsOpen(false);
        } else if (!document.fullscreenElement) {
          onExit();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controlsOpen, onExit, landingMode]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser may restrict fullscreen in embedded preview
    }
  };

  const handleBgChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await onUploadTvBg(file);
    }
  };

  const national = formatNationalDate(now);
  const hijri = formatHijriDate(now);
  const todayStr = getLocalDateKey(now);

  const prayerTimes = useMemo(
    () => calculatePrayerTimes(now, prayerConfig),
    [now.toDateString(), prayerConfig],
  );

  // Next prayer countdown
  const nextPrayerInfo = useMemo(() => {
    const currentSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const fardhu = PRAYER_SLOTS.filter((s) => s.isFardhu);
    for (const slot of fardhu) {
      const targetSec = parseTimeToSeconds(prayerTimes[slot.key]);
      if (targetSec > currentSec) {
        return {
          key: slot.key,
          label: slot.label,
          time: prayerTimes[slot.key],
          remaining: targetSec - currentSec,
        };
      }
    }
    const subuhSec = parseTimeToSeconds(prayerTimes.subuh);
    return {
      key: 'subuh' as const,
      label: 'Subuh',
      time: prayerTimes.subuh,
      remaining: 86400 - currentSec + subuhSec,
    };
  }, [now, prayerTimes]);

  const upcomingFriday = useMemo(() => {
    const sorted = [...fridaySchedules].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.find((s) => s.date >= todayStr) ?? sorted[sorted.length - 1];
  }, [fridaySchedules, todayStr]);

  const upcomingTakjil = useMemo(() => {
    const sorted = [...ramadhanTakjil].sort(
      (a, b) => a.date.localeCompare(b.date) || a.ramadhanDay - b.ramadhanDay,
    );
    return sorted.find((t) => t.date >= todayStr) ?? null;
  }, [ramadhanTakjil, todayStr]);

  const upcomingNgaji = useMemo(() => {
    const sorted = [...ramadhanNgaji].sort(
      (a, b) => a.date.localeCompare(b.date) || a.ramadhanDay - b.ramadhanDay,
    );
    return sorted.find((n) => n.date >= todayStr) ?? null;
  }, [ramadhanNgaji, todayStr]);

  const upcomingEid = useMemo(() => {
    const sorted = [...eidSchedules].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.find((e) => e.date >= todayStr) ?? null;
  }, [eidSchedules, todayStr]);

  const tvSlides = useMemo<TvScheduleSlide[]>(() => {
    const list: TvScheduleSlide[] = ['jumat'];
    if (upcomingTakjil || upcomingNgaji) {
      list.push('ramadhan');
    }
    if (upcomingEid) {
      list.push('eid');
    }
    return list;
  }, [upcomingTakjil, upcomingNgaji, upcomingEid]);

  useEffect(() => {
    if (tvSlides.length <= 1) {
      setSlideIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % tvSlides.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [tvSlides.length]);

  const activeSlide: TvScheduleSlide = tvSlides[slideIdx % tvSlides.length] ?? 'jumat';

  const financeTotals = useMemo(() => {
    const sorted = [...ledgers].sort((a, b) => a.orderIndex - b.orderIndex);
    let totalAll = 0;
    const rows = sorted.map((l) => {
      const txs = transactionsByLedger[l.id] ?? [];
      const bal = txs.reduce((s, t) => s + (Number(t.income) || 0) - (Number(t.expense) || 0), 0);
      totalAll += bal;
      return { id: l.id, title: l.title, balance: bal };
    });
    return { kasBalance: totalAll, totalAll, rows };
  }, [ledgers, transactionsByLedger]);

  const upcomingAgenda = useMemo(() => {
    return [...agendaEvents]
      .filter((e) => e.status !== 'Selesai')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3);
  }, [agendaEvents]);

  const runningText =
    profile.runningText?.trim() ||
    'Selamat datang di Masjid Baitul Mahmud Dk. Paten Ds. Rowosari Kec. Limpung Kab. Batang. Luruskan dan rapatkan shaf sebelum sholat dimulai.';
  const runningColor = profile.runningTextColor || '#FEF3C7';
  const runningBg = profile.runningTextBgColor || '#0F5132';
  const runningDuration = Math.min(120, Math.max(8, Number(profile.runningTextSpeed ?? 28)));
  const hasCustomBg = Boolean(profile.tvBgPhotoDataUrl);

  return (
    <div className="display-tv-root fixed inset-0 z-50 bg-gradient-to-br from-[#ECFDF5] via-[#F7FBF8] to-[#FEF9E7] text-stone-950 flex flex-col overflow-y-auto lg:overflow-hidden">
      {/* Sharp, unblurred Background Photo Layer auto-fitted to full screen */}
      {hasCustomBg && (
        <img
          src={profile.tvBgPhotoDataUrl}
          alt="Latar Belakang Layar TV Masjid"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />
      )}

      {/* Subtle Fresh Decorative Accents only when no custom photo is uploaded */}
      {!hasCustomBg && (
        <>
          <div
            aria-hidden="true"
            className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-emerald-200/45 blur-3xl pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-amber-200/45 blur-3xl pointer-events-none"
          />
        </>
      )}

      {/* Hidden file input for TV background */}
      {!landingMode && (
        <input
          ref={bgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void handleBgChange(e)}
          className="hidden"
        />
      )}

      {/* Discreet minimized controls trigger (invisible until hovered/focused or opened) */}
      <div className="fixed top-2 right-2 z-40 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setControlsOpen((prev) => !prev)}
          aria-label={landingMode ? 'Buka Menu Login' : 'Buka Kontrol Layar TV'}
          title={
            landingMode
              ? 'Akses Pengurus'
              : 'Kontrol Layar TV (atau tekan Esc untuk kembali)'
          }
          className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-opacity cursor-pointer ${
            controlsOpen
              ? 'opacity-100 bg-[#0F5132] text-white shadow-lg border border-white/70'
              : 'opacity-0 hover:opacity-90 focus:opacity-90 bg-stone-900/55 text-white border border-white/50'
          }`}
        >
          {controlsOpen ? <X className="w-4 h-4" /> : <MoreVertical className="w-4 h-4" />}
        </button>

        {controlsOpen && (
          <div className="mt-2 w-52 rounded-xl bg-white/95 border border-stone-200 shadow-2xl p-2 flex flex-col gap-1.5 backdrop-blur-sm">
            {landingMode ? (
              <>
                {onOpenLogin && (
                  <button
                    type="button"
                    onClick={() => {
                      setControlsOpen(false);
                      onOpenLogin();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Login</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setControlsOpen(false);
                    bgInputRef.current?.click();
                  }}
                  className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-bold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 shrink-0" />
                  <span>Ganti Background</span>
                </button>
                {hasCustomBg && (
                  <button
                    type="button"
                    onClick={() => {
                      setControlsOpen(false);
                      void onResetTvBg();
                    }}
                    className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-bold text-stone-800 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Hapus Background</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setControlsOpen(false);
                    void toggleFullscreen();
                  }}
                  className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-bold text-amber-950 bg-amber-200 hover:bg-amber-300 border border-amber-300 rounded-lg transition-colors cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Maximize2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setControlsOpen(false);
                    onExit();
                  }}
                  className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-bold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Kembali ke Menu</span>
                </button>
                <div className="px-2 pt-1 text-[10px] font-medium text-stone-500 text-center">
                  Arahkan kursor ke pojok kanan atas atau tekan Esc
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Top Bar (Clean Broadcast View — large day & date beside mosque name, no visible Login button) */}
      <div
        className={`relative z-10 border-b px-4 sm:px-7 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-4 sm:gap-6 shrink-0 ${
          hasCustomBg
            ? 'bg-white/45 border-white/60 shadow-sm'
            : 'bg-white/90 border-emerald-600/25 shadow-sm'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="rounded-xl p-1.5 bg-white/90 border border-emerald-300/70 shrink-0 shadow-xs">
            <MosqueLogo logoDataUrl={profile.logoDataUrl} className="w-10 h-10 sm:w-11 sm:h-11" />
          </div>
          <div className="min-w-0">
            <h1
              className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#073B23] leading-tight"
              style={hasCustomBg ? { textShadow: '0 1px 10px rgba(255,255,255,0.95), 0 0 3px rgba(255,255,255,0.95)' } : undefined}
            >
              {profile.name}
            </h1>
            <p
              className="text-[11px] sm:text-sm font-bold text-stone-900 leading-snug"
              style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95), 0 0 2px rgba(255,255,255,0.95)' } : undefined}
            >
              {profile.address}
            </p>
          </div>
        </div>

        <div
          className="text-left sm:text-right shrink-0 sm:pl-6 sm:border-l sm:border-emerald-900/15"
          style={hasCustomBg ? { textShadow: '0 1px 10px rgba(255,255,255,0.95), 0 0 3px rgba(255,255,255,0.95)' } : undefined}
        >
          <div className="text-base sm:text-2xl font-extrabold tracking-tight text-[#052E1B] leading-tight">
            {national.fullDate}
          </div>
          <div className="text-sm sm:text-base font-extrabold text-amber-900 whitespace-nowrap mt-0.5">
            {hijri}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="tv-main relative z-10 flex-none lg:flex-1 px-3 sm:px-6 py-3 sm:py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start lg:items-stretch lg:min-h-0">
        {/* Left: Crisp Giant Clock + Next Prayer Countdown */}
        <div
          className={`lg:col-span-5 flex flex-col justify-start lg:justify-center items-center text-center rounded-2xl p-4 sm:p-5 border-2 shadow-lg lg:min-h-0 lg:overflow-hidden ${
            hasCustomBg
              ? 'bg-white/40 border-white/75'
              : 'bg-white/92 border-emerald-600/20'
          }`}
        >
          <p
            className="font-arabic text-2xl sm:text-[clamp(1.25rem,3.2vh,1.875rem)] text-[#063620] mb-1.5 font-bold"
            style={hasCustomBg ? { textShadow: '0 1px 12px rgba(255,255,255,0.98), 0 0 4px rgba(255,255,255,0.98)' } : undefined}
          >
            بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
          </p>
          <div
            className="tv-clock text-5xl sm:text-[clamp(3rem,10vh,6rem)] font-extrabold tracking-tight tabular-nums text-[#052E1B] leading-none"
            style={hasCustomBg ? { textShadow: '0 2px 14px rgba(255,255,255,0.98), 0 0 4px rgba(255,255,255,0.98)' } : undefined}
          >
            {national.timeStr}
          </div>
          <div
            className="text-xs sm:text-sm font-extrabold text-stone-950 mt-2.5 tracking-wide uppercase leading-snug"
            style={hasCustomBg ? { textShadow: '0 1px 10px rgba(255,255,255,0.98), 0 0 3px rgba(255,255,255,0.98)' } : undefined}
          >
            <div>DUKUH PATEN DESA ROWOSARI</div>
            <div>KECAMATAN LIMPUNG KABUPATEN BATANG JAWA TENGAH</div>
          </div>

          <div className="w-full max-w-md mt-4 bg-[#0F5132]/85 text-white border-2 border-amber-300/80 rounded-2xl px-5 py-3 shadow-md">
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-amber-200 uppercase tracking-wider">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Menuju Waktu {nextPrayerInfo.label} ({nextPrayerInfo.time})</span>
            </div>
            <div className="text-4xl sm:text-[clamp(2rem,6vh,3rem)] font-extrabold text-white tabular-nums mt-1.5 tracking-wider">
              {formatCountdown(nextPrayerInfo.remaining)}
            </div>
          </div>

          {reminderState && !reminderState.audioUnlocked && (
            <button
              type="button"
              onClick={() => void reminderState.unlockAudio()}
              className="w-full max-w-md mt-3 rounded-xl px-4 py-2.5 bg-amber-50/95 hover:bg-amber-100 border-2 border-amber-400 text-amber-950 shadow-sm flex items-center justify-center gap-2 text-xs font-extrabold transition-colors cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#0F5132] shrink-0 animate-bounce" />
              <span>Klik di sini sekali agar suara otomatis Tarhim &amp; Adzan di TV aktif</span>
            </button>
          )}

          {reminderState && reminderState.phase === 'playing' && (
            <div className="w-full max-w-md mt-3 rounded-xl px-4 py-2.5 bg-amber-100/95 border border-amber-400 text-amber-950 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-2 text-left">
              <div className="flex items-center gap-2.5 min-w-0">
                <BellRing className="w-4 h-4 text-[#0F5132] shrink-0 animate-pulse" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">
                    {reminderState.dismissed
                      ? `Pengingat ${reminderState.prayerLabel} Dijeda`
                      : `Peringatan Menjelang ${reminderState.prayerLabel} (${reminderState.prayerTime})`}
                  </div>
                  <div className="text-[11px] font-semibold text-amber-900 truncate">
                    {reminderState.pauseMinutesBefore > 0
                      ? `Jeda tenang dalam ${formatShortCountdown(reminderState.secondsUntilPause)} · ${reminderState.audioSourceLabel}`
                      : reminderState.audioSourceLabel}
                  </div>
                </div>
              </div>
              <div className="shrink-0">
                {reminderState.autoplayBlocked || reminderState.dismissed ? (
                  <button
                    type="button"
                    onClick={() => void reminderState.retryPlayCurrentWindow()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-[#0F5132] text-white rounded-md hover:bg-[#0B3D25] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Putar Audio</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => reminderState.dismissCurrentWindow()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-white/90 text-amber-950 border border-amber-300 rounded-md hover:bg-white cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Hentikan</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {reminderState && reminderState.phase === 'paused' && (
            <div className="w-full max-w-md mt-3 rounded-xl px-4 py-2.5 bg-emerald-950/90 border border-amber-300/80 text-white shadow-sm flex items-center justify-center gap-2.5">
              <PauseCircle className="w-4 h-4 text-amber-300 shrink-0" />
              <div className="text-xs font-bold tracking-wide">
                Waktu Jeda Menuju Adzan {reminderState.prayerLabel} ·{' '}
                <span className="tabular-nums text-amber-300">
                  {formatShortCountdown(reminderState.secondsUntilAdzan)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Transparent Info Panels (Rotating Schedule + Finance + Agenda) */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start lg:content-stretch lg:min-h-0">
          {/* Rotating Card: Sholat Jum'at / Program Ramadhan / Sholat Hari Raya */}
          <div
            className={`rounded-2xl p-4 flex flex-col justify-between border shadow-md lg:min-h-0 lg:overflow-hidden ${
              hasCustomBg ? 'bg-white/40 border-white/75' : 'bg-white/92 border-emerald-600/20'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex items-center gap-2 text-[#063620] text-sm font-extrabold uppercase tracking-wide min-w-0"
                  style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
                >
                  {activeSlide === 'jumat' && <CalendarDays className="w-4 h-4 shrink-0" />}
                  {activeSlide === 'ramadhan' && <MoonStar className="w-4 h-4 shrink-0" />}
                  {activeSlide === 'eid' && <Sparkles className="w-4 h-4 shrink-0" />}
                  <span className="truncate">
                    {activeSlide === 'jumat'
                      ? "Jadwal Sholat Jum'at"
                      : activeSlide === 'ramadhan'
                        ? 'Program Ramadhan'
                        : 'Jadwal Sholat Hari Raya'}
                  </span>
                </div>

                {tvSlides.length > 1 && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setSlideIdx((prev) => (prev - 1 + tvSlides.length) % tvSlides.length)
                      }
                      aria-label="Slide sebelumnya"
                      className="w-6 h-6 rounded-md bg-white/80 hover:bg-white text-[#063620] border border-emerald-300/80 inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1 px-1">
                      {tvSlides.map((slideKey, idx) => (
                        <button
                          key={slideKey}
                          type="button"
                          onClick={() => setSlideIdx(idx)}
                          aria-label={`Pilih slide ${slideKey}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            activeSlide === slideKey
                              ? 'w-4 bg-[#0F5132]'
                              : 'w-1.5 bg-emerald-900/30 hover:bg-emerald-900/50'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((prev) => (prev + 1) % tvSlides.length)}
                      aria-label="Slide berikutnya"
                      className="w-6 h-6 rounded-md bg-white/80 hover:bg-white text-[#063620] border border-emerald-300/80 inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {activeSlide === 'jumat' && (
                <>
                  {upcomingFriday ? (
                    <>
                      <div
                        className="text-lg sm:text-xl font-extrabold text-stone-950 mt-2"
                        style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
                      >
                        {upcomingFriday.pasaran || getPasaranJawa(upcomingFriday.date)}
                      </div>
                      <div
                        className="text-sm font-bold text-[#064E3B]"
                        style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
                      >
                        {formatDateIndo(upcomingFriday.date)}
                      </div>
                      <div className="mt-3 space-y-1.5 text-sm">
                        <div className="flex justify-between gap-2 bg-white/70 border border-white/80 rounded-lg px-3 py-1.5">
                          <span className="text-stone-800 font-bold">Muadzin</span>
                          <span className="font-extrabold text-stone-950 text-right">
                            {upcomingFriday.muadzin}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 bg-white/70 border border-white/80 rounded-lg px-3 py-1.5">
                          <span className="text-stone-800 font-bold">Khatib</span>
                          <span className="font-extrabold text-stone-950 text-right">
                            {upcomingFriday.khatib}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2 bg-amber-100/80 border border-amber-300 rounded-lg px-3 py-1.5">
                          <span className="text-amber-950 font-bold">Imam</span>
                          <span className="font-extrabold text-[#063620] text-right">
                            {upcomingFriday.imam}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm font-semibold text-stone-900 mt-3">
                      Jadwal Jum&apos;at belum tersedia.
                    </p>
                  )}
                </>
              )}

              {activeSlide === 'ramadhan' && (
                <div className="mt-3 space-y-2.5 text-sm">
                  {upcomingTakjil && (
                    <div className="bg-amber-50/90 border border-amber-300/90 rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase text-amber-900">
                          Jadwal Takjil · Ramadhan Hari ke-{upcomingTakjil.ramadhanDay}
                        </span>
                        <span className="text-[11px] font-bold text-[#064E3B] shrink-0">
                          {formatDateIndo(upcomingTakjil.date)}
                        </span>
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-stone-950 mt-1.5 leading-snug">
                        {[
                          upcomingTakjil.warga1,
                          upcomingTakjil.warga2,
                          upcomingTakjil.warga3,
                          upcomingTakjil.warga4,
                          upcomingTakjil.warga5,
                        ]
                          .map((w) => (w ?? '').trim())
                          .filter(Boolean)
                          .join(' · ') || upcomingTakjil.donorName}
                      </div>
                      {upcomingTakjil.menu && (
                        <div className="text-[11px] font-semibold text-stone-700 mt-1">
                          Menu: {upcomingTakjil.menu}
                          {upcomingTakjil.portions ? ` (${upcomingTakjil.portions})` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  {upcomingNgaji && (
                    <div className="bg-white/80 border border-emerald-200 rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase text-[#064E3B]">
                          {upcomingNgaji.activityType} · Hari ke-{upcomingNgaji.ramadhanDay}
                        </span>
                        <span className="text-[11px] font-bold text-stone-700 shrink-0">
                          {formatDateIndo(upcomingNgaji.date)}
                          {upcomingNgaji.time ? ` · ${upcomingNgaji.time}` : ''}
                        </span>
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-stone-950 mt-1">
                        Imam / Pengisi: {upcomingNgaji.leaderName}
                      </div>
                      {upcomingNgaji.topic && (
                        <div className="text-[11px] font-semibold text-stone-700 mt-0.5 line-clamp-2">
                          {upcomingNgaji.topic}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeSlide === 'eid' && upcomingEid && (
                <>
                  <div
                    className="text-lg sm:text-xl font-extrabold text-stone-950 mt-2"
                    style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
                  >
                    Sholat {upcomingEid.holidayType} {upcomingEid.hijriYear}
                  </div>
                  <div
                    className="text-sm font-bold text-[#064E3B]"
                    style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
                  >
                    {formatDateIndo(upcomingEid.date)} · Pukul {upcomingEid.time} WIB
                  </div>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-2 bg-amber-100/80 border border-amber-300 rounded-lg px-3 py-1.5">
                      <span className="text-amber-950 font-bold">Imam</span>
                      <span className="font-extrabold text-[#063620] text-right">
                        {upcomingEid.imam}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 bg-white/70 border border-white/80 rounded-lg px-3 py-1.5">
                      <span className="text-stone-800 font-bold">Khatib</span>
                      <span className="font-extrabold text-stone-950 text-right">
                        {upcomingEid.khatib}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 bg-white/70 border border-white/80 rounded-lg px-3 py-1.5">
                      <span className="text-stone-800 font-bold">Bilal</span>
                      <span className="font-extrabold text-stone-950 text-right">
                        {upcomingEid.bilal}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Laporan Saldo Keuangan */}
          <div
            className={`rounded-2xl p-4 flex flex-col justify-between border shadow-md lg:min-h-0 lg:overflow-hidden ${
              hasCustomBg ? 'bg-white/40 border-white/75' : 'bg-white/92 border-emerald-600/20'
            }`}
          >
            <div>
              <div
                className="flex items-center gap-2 text-[#063620] text-sm font-extrabold uppercase tracking-wide"
                style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
              >
                <Wallet className="w-4 h-4 shrink-0" />
                <span>Informasi Saldo Kas</span>
              </div>
              <div className="mt-2.5 bg-white/75 border border-emerald-300/80 rounded-xl px-3 py-2.5">
                <div className="text-xs text-[#064E3B] font-extrabold">Saldo Kas Masjid</div>
                <div className="text-2xl sm:text-[clamp(1.375rem,3.6vh,1.875rem)] font-extrabold text-[#063620] tabular-nums mt-0.5">
                  {formatRupiah(financeTotals.kasBalance)}
                </div>
              </div>
              <div className="mt-2 space-y-1 text-[13px] leading-snug">
                {financeTotals.rows.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 bg-white/60 rounded-lg px-2.5 py-1"
                  >
                    <span className="text-stone-900 font-bold truncate">{r.title}</span>
                    <span
                      className={`font-extrabold tabular-nums shrink-0 ${
                        r.balance < 0 ? 'text-red-700' : 'text-stone-950'
                      }`}
                    >
                      {formatRupiah(r.balance)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-emerald-900/20 flex items-center justify-between bg-white/65 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm">
              <span className="text-stone-900 font-extrabold">Total Gabungan</span>
              <span className="font-extrabold text-[#063620] tabular-nums">
                {formatRupiah(financeTotals.totalAll)}
              </span>
            </div>
          </div>

          {/* Agenda Mendatang */}
          <div
            className={`sm:col-span-2 rounded-2xl p-4 border shadow-md lg:min-h-0 lg:overflow-hidden ${
              hasCustomBg ? 'bg-white/40 border-white/75' : 'bg-white/92 border-emerald-600/20'
            }`}
          >
            <div
              className="flex items-center gap-2 text-[#063620] text-sm font-extrabold uppercase tracking-wide mb-2"
              style={hasCustomBg ? { textShadow: '0 1px 8px rgba(255,255,255,0.95)' } : undefined}
            >
              <CalendarCheck2 className="w-4 h-4 shrink-0" />
              <span>Agenda &amp; Kegiatan Mendatang</span>
            </div>
            {upcomingAgenda.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {upcomingAgenda.map((ev) => (
                  <div
                    key={ev.id}
                    className="bg-white/70 border border-white/85 rounded-xl p-3"
                  >
                    <div className="text-[11px] font-extrabold text-amber-900 uppercase">
                      {ev.category}
                    </div>
                    <div className="text-sm font-extrabold text-stone-950 mt-1 line-clamp-2">
                      {ev.title}
                    </div>
                    <div className="text-xs font-bold text-[#064E3B] mt-1.5">
                      {formatDateIndo(ev.date)} · {ev.time}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm font-semibold text-stone-900">Belum ada agenda mendatang yang tercatat.</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Prayer Times Strip */}
      <div className="relative z-10 px-4 sm:px-6 pb-3 shrink-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {PRAYER_SLOTS.map((slot) => {
            const isNext = nextPrayerInfo.key === slot.key;
            return (
              <div
                key={slot.key}
                className={`rounded-xl px-3 py-2 text-center border-2 transition-all shadow-md last:col-span-2 sm:last:col-span-1 ${
                  isNext
                    ? 'bg-[#0F5132]/90 text-white border-amber-300 lg:scale-[1.03]'
                    : hasCustomBg
                      ? 'bg-white/55 text-stone-950 border-white/80'
                      : 'bg-white/95 text-stone-900 border-emerald-600/20'
                }`}
              >
                <div
                  className={`text-xs font-extrabold uppercase tracking-wide ${
                    isNext ? 'text-amber-300' : 'text-[#064E3B]'
                  }`}
                >
                  {slot.label}
                </div>
                <div
                  className={`text-2xl sm:text-[clamp(1.375rem,3.8vh,1.875rem)] font-extrabold tabular-nums mt-0.5 leading-tight ${
                    isNext ? 'text-white' : 'text-[#052E1B]'
                  }`}
                >
                  {prayerTimes[slot.key]}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Running Text Bar */}
      <div
        className="relative z-10 running-text-wrapper w-full overflow-hidden border-t-2 border-amber-400/70 flex items-center shrink-0"
        style={{ backgroundColor: runningBg, color: runningColor }}
      >
        <div
          className="shrink-0 z-10 px-4 py-2 flex items-center gap-2 border-r border-white/20 font-bold text-xs sm:text-sm uppercase tracking-wider"
          style={{ backgroundColor: runningBg }}
        >
          <Megaphone className="w-4 h-4" />
          <span>Info Masjid</span>
        </div>
        <div className="flex-1 overflow-hidden py-2">
          <div
            className="running-text-track text-base sm:text-lg font-semibold"
            style={{ animationDuration: `${runningDuration}s` }}
          >
            <span className="px-12">{runningText}</span>
            <span className="px-12" aria-hidden="true">
              {runningText}
            </span>
          </div>
        </div>
      </div>
      {/* Fullscreen Mode Layar Adzan & Hitung Mundur Iqomah */}
      {reminderState?.tvAlert && reminderState.tvAlert.stage !== 'none' && (
        <div
          className={`tv-alert fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10 transition-colors ${
            reminderState.tvAlert.stage === 'adzan'
              ? 'bg-gradient-to-br from-[#073B23] via-[#0F5132] to-[#052E1B] text-white'
              : reminderState.tvAlert.stage === 'iqomah'
                ? 'bg-gradient-to-br from-[#042415] via-[#063620] to-[#0A2E1F] text-white'
                : 'bg-gradient-to-br from-[#021A0F] via-[#052E1B] to-[#02120B] text-white'
          }`}
        >
          {/* Top Strip */}
          <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-4 pr-10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="rounded-xl p-1.5 bg-white/95 shrink-0">
                <MosqueLogo logoDataUrl={profile.logoDataUrl} className="w-10 h-10 sm:w-12 sm:h-12" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-2xl font-extrabold truncate">{profile.name}</div>
                <div className="text-xs sm:text-sm text-emerald-100/85 truncate">{national.fullDate} · {hijri}</div>
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <div className="text-2xl sm:text-4xl font-extrabold tabular-nums text-amber-300">
                {national.timeStr}
              </div>
              <button
                type="button"
                onClick={() => reminderState.tvAlert.dismissAlert()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/25 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          {/* Center Hero Alert */}
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-6">
            {reminderState.tvAlert.stage === 'adzan' && (
              <>
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-300/20 border border-amber-300/60 text-amber-200 text-xs sm:text-sm font-extrabold uppercase tracking-[0.2em]">
                  <BellRing className="w-4 h-4 animate-pulse" />
                  <span>Waktu Sholat Telah Tiba</span>
                </div>
                <h2 className="text-3xl sm:text-6xl font-extrabold tracking-tight mt-5 leading-tight">
                  TELAH MASUK WAKTU SHOLAT{' '}
                  <span className="text-amber-300 uppercase">
                    {reminderState.tvAlert.prayerLabel}
                  </span>
                </h2>
                <div className="text-5xl sm:text-7xl font-extrabold tabular-nums text-white mt-4">
                  {reminderState.tvAlert.prayerTime} <span className="text-2xl sm:text-3xl text-emerald-200">WIB</span>
                </div>
                {reminderState.tvAlert.iqomahTotalSec > 0 && (
                  <div className="mt-8 rounded-2xl bg-black/25 border border-amber-300/40 px-7 py-4">
                    <div className="text-xs sm:text-sm font-bold uppercase tracking-widest text-amber-200">
                      Menuju Hitung Mundur Iqomah
                    </div>
                    <div className="text-3xl sm:text-5xl font-extrabold tabular-nums text-amber-300 mt-1">
                      {formatShortCountdown(reminderState.tvAlert.remainingSec)}
                    </div>
                  </div>
                )}
              </>
            )}

            {reminderState.tvAlert.stage === 'iqomah' && (
              <>
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-300/20 border border-amber-300/60 text-amber-200 text-xs sm:text-sm font-extrabold uppercase tracking-[0.2em]">
                  <Clock className="w-4 h-4" />
                  <span>Persiapan Sholat Berjamaah</span>
                </div>
                <h2 className="text-2xl sm:text-5xl font-extrabold tracking-tight mt-5">
                  MENUJU IQOMAH SHOLAT{' '}
                  <span className="text-amber-300 uppercase">
                    {reminderState.tvAlert.prayerLabel}
                  </span>
                </h2>
                <div className="mt-6 rounded-3xl bg-black/30 border-2 border-amber-300/70 px-10 sm:px-16 py-6 sm:py-8 shadow-2xl">
                  <div className="text-7xl sm:text-9xl font-extrabold tabular-nums tracking-wider text-amber-300 leading-none">
                    {formatShortCountdown(reminderState.tvAlert.remainingSec)}
                  </div>
                </div>
              </>
            )}

            {reminderState.tvAlert.stage === 'sholat' && (
              <>
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-300/20 border border-emerald-300/60 text-emerald-200 text-xs sm:text-sm font-extrabold uppercase tracking-[0.2em]">
                  <span>Iqomah · Luruskan Shaf</span>
                </div>
                <div className="font-arabic text-4xl sm:text-6xl font-bold text-amber-300 mt-6">
                  أَقِيمُوا الصَّلَاةَ وَسَوُّوا الصُّفُوفَ
                </div>
                <h2 className="text-3xl sm:text-6xl font-extrabold tracking-tight mt-5">
                  SAATNYA SHOLAT{' '}
                  <span className="text-amber-300 uppercase">
                    {reminderState.tvAlert.prayerLabel}
                  </span>{' '}
                  BERJAMAAH
                </h2>
                <div className="mt-6 text-xs sm:text-sm font-semibold text-emerald-200/80 tabular-nums">
                  Kembali ke tampilan jam dalam {reminderState.tvAlert.remainingSec} detik
                </div>
              </>
            )}
          </div>

          {/* Bottom Jamaah Reminder */}
          <div className="rounded-2xl bg-black/25 border border-white/15 px-6 py-4 text-center">
            <p className="text-sm sm:text-xl font-bold text-amber-100">
              {reminderState.tvAlert.reminderText}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

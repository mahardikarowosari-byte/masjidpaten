import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Clock,
  Download,
  Image as ImageIcon,
  Link2,
  Lock,
  MapPin,
  Megaphone,
  Music,
  Play,
  RotateCcw,
  Save,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  FardhuPrayerKey,
  MosqueProfile,
  PrayerConfig,
  ReminderPrayerKey,
} from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { MosqueLogo } from './MosqueLogo';
import { InstallAppButton } from './InstallAppButton';
import { notifySuccess, notifyWarning } from '../utils/alerts';
import { fetchPinStatus, isValidFourDigitPin, saveNewPin, verifyPin } from '../utils/pinAuth';
import {
  FARDHU_PRAYER_OPTIONS,
  REMINDER_PRAYER_OPTIONS,
  type PrayerReminderState,
} from '../hooks/usePrayerReminder';
import {
  clearPrayerAudioForSlot,
  exportPrayerAudioBundle,
  formatAudioSize,
  importPrayerAudioBundle,
  savePrayerAudioForSlot,
  sharedPrayerAudioPlayer,
} from '../utils/prayerAudioStore';

interface PengaturanViewProps {
  profile: MosqueProfile;
  prayerConfig: PrayerConfig;
  reminderState: PrayerReminderState;
  onUploadLogo: (file: File) => Promise<void>;
  onResetLogo: () => Promise<void>;
  onUploadHeroPhoto: (file: File) => Promise<void>;
  onResetHeroPhoto: () => Promise<void>;
  onUploadTvBg: (file: File) => Promise<void>;
  onResetTvBg: () => Promise<void>;
  onSavePrayerConfig: (config: PrayerConfig) => Promise<void>;
  onSaveProfile: (updated: MosqueProfile) => Promise<void>;
  onBackupJson: () => Promise<void>;
  onRestoreJson: (file: File) => Promise<void>;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  profile,
  prayerConfig,
  reminderState,
  onUploadLogo,
  onResetLogo,
  onUploadHeroPhoto,
  onResetHeroPhoto,
  onUploadTvBg,
  onResetTvBg,
  onSavePrayerConfig,
  onSaveProfile,
  onBackupJson,
  onRestoreJson,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const tvBgInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const audioBundleImportRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetKeyRef = useRef<ReminderPrayerKey | null>(null);

  const [prayerForm, setPrayerForm] = useState<PrayerConfig>(prayerConfig);
  const [savingPrayer, setSavingPrayer] = useState(false);

  const [reminderEnabled, setReminderEnabled] = useState<boolean>(
    prayerConfig.reminderEnabled ?? true,
  );
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState<number>(
    prayerConfig.reminderMinutesBefore ?? 6,
  );
  const [reminderPauseMinutesBefore, setReminderPauseMinutesBefore] = useState<number>(
    prayerConfig.reminderPauseMinutesBefore ?? 1,
  );
  const [reminderPrayers, setReminderPrayers] = useState<ReminderPrayerKey[]>(
    prayerConfig.reminderPrayers ?? ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'],
  );
  const [reminderAudioNames, setReminderAudioNames] = useState<
    Partial<Record<ReminderPrayerKey, string>>
  >(prayerConfig.reminderAudioNames ?? {});
  const [reminderAudioUrls, setReminderAudioUrls] = useState<
    Partial<Record<ReminderPrayerKey, string>>
  >(prayerConfig.reminderAudioUrls ?? {});
  const [reminderVolume, setReminderVolume] = useState<number>(
    prayerConfig.reminderVolume ?? 85,
  );
  const [reminderLoop, setReminderLoop] = useState<boolean>(
    prayerConfig.reminderLoop ?? true,
  );
  const [adzanDisplayMinutes, setAdzanDisplayMinutes] = useState<number>(
    prayerConfig.adzanDisplayMinutes ?? 3,
  );
  const [iqomahEnabled, setIqomahEnabled] = useState<boolean>(
    prayerConfig.iqomahEnabled ?? true,
  );
  const [iqomahWaitMinutes, setIqomahWaitMinutes] = useState<Partial<Record<FardhuPrayerKey, number>>>(
    prayerConfig.iqomahWaitMinutes ?? {
      subuh: 12,
      dzuhur: 10,
      ashar: 10,
      maghrib: 7,
      isya: 10,
    },
  );
  const [iqomahReminderText, setIqomahReminderText] = useState<string>(
    prayerConfig.iqomahReminderText ??
      'Mohon matikan atau heningkan nada dering HP. Luruskan dan rapatkan shaf sebelum sholat berjamaah dimulai.',
  );
  const [savingReminder, setSavingReminder] = useState(false);

  const [runningEnabled, setRunningEnabled] = useState<boolean>(
    profile.runningTextEnabled ?? true,
  );
  const [runningText, setRunningText] = useState<string>(profile.runningText ?? '');
  const [runningTextColor, setRunningTextColor] = useState<string>(
    profile.runningTextColor || '#FEF3C7',
  );
  const [runningTextBgColor, setRunningTextBgColor] = useState<string>(
    profile.runningTextBgColor || '#0B3D25',
  );
  const [runningTextSpeed, setRunningTextSpeed] = useState<number>(
    Math.min(120, Math.max(8, Number(profile.runningTextSpeed ?? 28))),
  );
  const [savingRunning, setSavingRunning] = useState(false);

  const [pinConfigured, setPinConfigured] = useState<boolean>(true);
  useEffect(() => {
    void fetchPinStatus()
      .then((st) => setPinConfigured(st.configured))
      .catch(() => undefined);
  }, []);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    setPrayerForm(prayerConfig);
    setReminderEnabled(prayerConfig.reminderEnabled ?? true);
    setReminderMinutesBefore(prayerConfig.reminderMinutesBefore ?? 6);
    setReminderPauseMinutesBefore(prayerConfig.reminderPauseMinutesBefore ?? 1);
    setReminderPrayers(
      prayerConfig.reminderPrayers ?? ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'],
    );
    setReminderAudioNames(prayerConfig.reminderAudioNames ?? {});
    setReminderAudioUrls(prayerConfig.reminderAudioUrls ?? {});
    setReminderVolume(prayerConfig.reminderVolume ?? 85);
    setReminderLoop(prayerConfig.reminderLoop ?? true);
    setAdzanDisplayMinutes(prayerConfig.adzanDisplayMinutes ?? 3);
    setIqomahEnabled(prayerConfig.iqomahEnabled ?? true);
    setIqomahWaitMinutes(
      prayerConfig.iqomahWaitMinutes ?? {
        subuh: 12,
        dzuhur: 10,
        ashar: 10,
        maghrib: 7,
        isya: 10,
      },
    );
    setIqomahReminderText(
      prayerConfig.iqomahReminderText ??
        'Mohon matikan atau heningkan nada dering HP. Luruskan dan rapatkan shaf sebelum sholat berjamaah dimulai.',
    );
  }, [prayerConfig]);

  useEffect(() => {
    setRunningEnabled(profile.runningTextEnabled ?? true);
    setRunningText(profile.runningText ?? '');
    setRunningTextColor(profile.runningTextColor || '#FEF3C7');
    setRunningTextBgColor(profile.runningTextBgColor || '#0B3D25');
    setRunningTextSpeed(Math.min(120, Math.max(8, Number(profile.runningTextSpeed ?? 28))));
  }, [profile]);

  const handleLogoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await onUploadLogo(file);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await onUploadHeroPhoto(file);
    }
  };

  const handleRestoreSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await onRestoreJson(file);
    }
  };

  const handleTvBgSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await onUploadTvBg(file);
    }
  };

  const handleSaveRunningText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (runningEnabled && !runningText.trim()) {
      await notifyWarning(
        'Teks Kosong',
        'Masukkan isi teks informasi untuk ditampilkan pada running teks.',
      );
      return;
    }
    setSavingRunning(true);
    try {
      await onSaveProfile({
        ...profile,
        runningTextEnabled: runningEnabled,
        runningText: runningText.trim().slice(0, FIELD_LIMITS.RUNNING_TEXT_MAX),
        runningTextColor,
        runningTextBgColor,
        runningTextSpeed: Math.min(120, Math.max(8, Number(runningTextSpeed))),
      });
    } finally {
      setSavingRunning(false);
    }
  };

  const handleSavePrayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prayerForm.locationName.trim()) {
      await notifyWarning('Nama Lokasi Kosong', 'Masukkan nama wilayah untuk jadwal sholat.');
      return;
    }
    setSavingPrayer(true);
    try {
      await onSavePrayerConfig({
        ...prayerConfig,
        ...prayerForm,
        locationName: prayerForm.locationName.trim(),
        latitude: Number(prayerForm.latitude),
        longitude: Number(prayerForm.longitude),
        timezoneOffset: Number(prayerForm.timezoneOffset),
        ihtiyatMinutes: Number(prayerForm.ihtiyatMinutes),
      });
    } finally {
      setSavingPrayer(false);
    }
  };

  const toggleReminderPrayer = (key: ReminderPrayerKey) => {
    setReminderPrayers((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const openUploadForPrayer = (key: ReminderPrayerKey) => {
    uploadTargetKeyRef.current = key;
    audioInputRef.current?.click();
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetKey = uploadTargetKeyRef.current;
    e.target.value = '';
    uploadTargetKeyRef.current = null;
    if (!file || !targetKey) return;

    const slotLabel =
      REMINDER_PRAYER_OPTIONS.find((o) => o.key === targetKey)?.label ?? targetKey;
    try {
      const saved = await savePrayerAudioForSlot(targetKey, file);
      setReminderAudioNames((prev) => ({ ...prev, [targetKey]: saved.name }));
      await notifySuccess(
        `Audio ${slotLabel} Tersimpan`,
        `File "${saved.name}" (${formatAudioSize(saved.size)}) siap untuk waktu sholat ${slotLabel}. Klik "Simpan Pengaturan Pengingat Sholat" bila mengubah durasi atau daftar waktu aktif.`,
      );
    } catch (err) {
      await notifyWarning(
        'Audio Tidak Valid',
        err instanceof Error ? err.message : 'Pastikan file berformat audio (MP3/WAV/OGG/M4A).',
      );
    }
  };

  const handleClearPrayerAudio = async (key: ReminderPrayerKey) => {
    if (reminderState.phase === 'testing' && reminderState.testingPrayerKey === key) {
      reminderState.stopTestAudio();
    }
    const slotLabel = REMINDER_PRAYER_OPTIONS.find((o) => o.key === key)?.label ?? key;
    await clearPrayerAudioForSlot(key);
    setReminderAudioNames((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    await notifySuccess(
      `Audio ${slotLabel} Dihapus`,
      `Waktu sholat ${slotLabel} kini menggunakan nada bawaan khusus ${slotLabel}.`,
    );
  };

  const handleExportAudioBundle = async () => {
    try {
      const res = await exportPrayerAudioBundle();
      await notifySuccess(
        'Paket Audio Diekspor',
        `${res.count} file audio berhasil dikemas menjadi file JSON untuk dipindahkan ke perangkat TV lain.`,
      );
    } catch (err) {
      await notifyWarning(
        'Belum Ada Audio Diunggah',
        err instanceof Error ? err.message : 'Unggah minimal satu file audio terlebih dahulu.',
      );
    }
  };

  const handleImportAudioBundle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await importPrayerAudioBundle(file);
      setReminderAudioNames((prev) => ({ ...prev, ...res.namesByPrayer }));
      await notifySuccess(
        'Paket Audio Berhasil Diimpor',
        `${res.count} file audio waktu sholat kini terpasang dan siap diputar di perangkat ini.`,
      );
    } catch (err) {
      await notifyWarning(
        'Impor Paket Audio Gagal',
        err instanceof Error ? err.message : 'Pastikan file berasal dari fitur Ekspor Paket Audio.',
      );
    }
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.min(30, Math.max(1, Math.round(Number(reminderMinutesBefore) || 6)));
    const pause = Math.min(15, Math.max(0, Math.round(Number(reminderPauseMinutesBefore) || 0)));
    if (pause >= mins) {
      await notifyWarning(
        'Durasi Jeda Tidak Sesuai',
        'Waktu jeda sebelum adzan harus lebih kecil dari waktu mulai peringatan (misalnya mulai 6 menit, jeda 1 menit).',
      );
      return;
    }
    if (reminderEnabled && reminderPrayers.length === 0) {
      await notifyWarning(
        'Pilih Minimal Satu Waktu Sholat',
        'Centang minimal satu waktu sholat yang akan diberi peringatan sebelum adzan.',
      );
      return;
    }

    const sanitizedNames: Partial<Record<ReminderPrayerKey, string>> = {};
    const sanitizedUrls: Partial<Record<ReminderPrayerKey, string>> = {};
    for (const opt of REMINDER_PRAYER_OPTIONS) {
      const val = reminderAudioNames[opt.key]?.trim();
      if (val) {
        sanitizedNames[opt.key] = val.slice(0, FIELD_LIMITS.REMINDER_AUDIO_NAME_MAX);
      }
      const rawUrl = reminderAudioUrls[opt.key]?.trim();
      if (rawUrl) {
        if (!/^https?:\/\//i.test(rawUrl)) {
          await notifyWarning(
            `Link Audio ${opt.label} Tidak Valid`,
            'Link audio online harus diawali dengan https:// atau http://.',
          );
          return;
        }
        sanitizedUrls[opt.key] = rawUrl.slice(0, FIELD_LIMITS.REMINDER_AUDIO_URL_MAX);
      }
    }

    const cleanWaits: Partial<Record<FardhuPrayerKey, number>> = {};
    for (const fk of FARDHU_PRAYER_OPTIONS) {
      const rawWait = iqomahWaitMinutes[fk.key] ?? fk.defaultWaitMin;
      cleanWaits[fk.key] = Math.min(30, Math.max(1, Math.round(Number(rawWait) || fk.defaultWaitMin)));
    }

    setSavingReminder(true);
    try {
      await onSavePrayerConfig({
        ...prayerConfig,
        reminderEnabled,
        reminderMinutesBefore: mins,
        reminderPauseMinutesBefore: pause,
        reminderPrayers,
        reminderAudioNames: sanitizedNames,
        reminderAudioUrls: sanitizedUrls,
        reminderVolume: Math.min(100, Math.max(0, Math.round(Number(reminderVolume)))),
        reminderLoop,
        adzanDisplayMinutes: Math.min(
          10,
          Math.max(1, Math.round(Number(adzanDisplayMinutes) || 3)),
        ),
        iqomahEnabled,
        iqomahWaitMinutes: cleanWaits,
        iqomahReminderText: iqomahReminderText
          .trim()
          .slice(0, FIELD_LIMITS.IQOMAH_REMINDER_TEXT_MAX),
      });
    } finally {
      setSavingReminder(false);
    }
  };

  const speedLabel =
    runningTextSpeed <= 18
      ? 'Sangat Cepat'
      : runningTextSpeed <= 28
        ? 'Cepat / Normal'
        : runningTextSpeed <= 45
          ? 'Sedang'
          : 'Lambat';

  const activeHeroSrc =
    profile.heroPhotoDataUrl ||
    '/src/assets/images/masjid_baitul_mahmud_hero_1797563142783.jpg';

  return (
    <div className="space-y-6">
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <h2 className="font-display text-2xl font-bold text-stone-900">
          Pengaturan Tampilan &amp; Aplikasi Masjid
        </h2>
        <p className="text-sm text-stone-600 mt-1">
          Kelola logo header masjid, foto halaman Profil Masjid, running teks informasi, serta koordinat jadwal sholat.
        </p>
      </div>

      <InstallAppButton variant="card" />

      {/* Pengaturan Running Teks */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#0F5132]" />
            <div>
              <h3 className="font-display text-lg font-semibold text-stone-900">
                Running Teks Informasi (Di Bawah Header)
              </h3>
              <p className="text-xs text-stone-600">
                Atur isi pengumuman berjalan, warna teks, warna latar, serta kecepatan gerak.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-stone-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={runningEnabled}
              onChange={(e) => setRunningEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#0F5132] rounded cursor-pointer"
            />
            <span>{runningEnabled ? 'Tampilkan' : 'Sembunyikan'}</span>
          </label>
        </div>

        <form onSubmit={handleSaveRunningText} className="space-y-4 text-sm">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-medium text-stone-700">Isi Teks Berjalan</label>
              <span className="text-xs text-stone-500 tabular-nums">
                {runningText.length}/{FIELD_LIMITS.RUNNING_TEXT_MAX} karakter
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.RUNNING_TEXT_MAX}
              value={runningText}
              onChange={(e) => setRunningText(e.target.value)}
              placeholder="Contoh: Selamat datang di Masjid Baitul Mahmud Dk. Paten..."
              className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Warna Teks</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={runningTextColor}
                  onChange={(e) => setRunningTextColor(e.target.value)}
                  className="w-11 h-10 p-1 border border-stone-300 rounded-lg cursor-pointer bg-white"
                />
                <input
                  type="text"
                  maxLength={20}
                  value={runningTextColor}
                  onChange={(e) => setRunningTextColor(e.target.value)}
                  className="flex-1 px-3 py-2 font-mono-tabular uppercase border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-stone-700 mb-1">Warna Latar</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={runningTextBgColor}
                  onChange={(e) => setRunningTextBgColor(e.target.value)}
                  className="w-11 h-10 p-1 border border-stone-300 rounded-lg cursor-pointer bg-white"
                />
                <input
                  type="text"
                  maxLength={20}
                  value={runningTextBgColor}
                  onChange={(e) => setRunningTextBgColor(e.target.value)}
                  className="flex-1 px-3 py-2 font-mono-tabular uppercase border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-stone-700">
                  Kecepatan Gerak ({speedLabel})
                </label>
                <span className="text-xs text-stone-500 font-mono-tabular">
                  {runningTextSpeed} detik / putaran
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-stone-500 shrink-0">Cepat</span>
                <input
                  type="range"
                  min={8}
                  max={80}
                  step={1}
                  value={runningTextSpeed}
                  onChange={(e) => setRunningTextSpeed(Number(e.target.value))}
                  className="w-full accent-[#0F5132] cursor-pointer"
                />
                <span className="text-xs text-stone-500 shrink-0">Lambat</span>
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="pt-1">
            <div className="text-xs font-medium text-stone-500 mb-1.5">
              Pratinjau Langsung (arahkan kursor untuk menjeda):
            </div>
            <div
              className="running-text-wrapper w-full overflow-hidden rounded-lg border border-stone-300 flex items-center"
              style={{
                backgroundColor: runningTextBgColor,
                color: runningTextColor,
                opacity: runningEnabled ? 1 : 0.45,
              }}
            >
              <div
                className="shrink-0 z-10 px-3 py-1.5 flex items-center gap-1.5 border-r border-white/15 font-semibold text-xs uppercase tracking-wide"
                style={{ backgroundColor: runningTextBgColor }}
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Informasi</span>
              </div>
              <div className="flex-1 overflow-hidden py-1.5">
                <div
                  className="running-text-track text-xs sm:text-sm font-medium"
                  style={{ animationDuration: `${runningTextSpeed}s` }}
                >
                  <span className="px-10">
                    {runningText.trim() || 'Pratinjau teks berjalan Masjid Baitul Mahmud'}
                  </span>
                  <span className="px-10" aria-hidden="true">
                    {runningText.trim() || 'Pratinjau teks berjalan Masjid Baitul Mahmud'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-stone-200">
            <button
              type="submit"
              disabled={savingRunning}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingRunning ? 'Menyimpan...' : 'Simpan Pengaturan Running Teks'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Logo & Foto Profil Masjid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Ganti Logo Header */}
        <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-stone-900">
              Logo Masjid (Pojok Kiri Header)
            </h3>
            <p className="text-xs text-stone-600 mt-1">
              Logo ini tampil di pojok kiri atas header aplikasi. Disarankan gambar persegi (PNG/JPG/WEBP).
            </p>

            <div className="mt-5 flex items-center gap-5 p-4 bg-[#FAF9F5] border border-stone-200 rounded-xl">
              <div className="p-2 bg-white border border-stone-200 rounded-xl shrink-0">
                <MosqueLogo logoDataUrl={profile.logoDataUrl} className="w-20 h-20" />
              </div>
              <div className="text-xs text-stone-600 space-y-1">
                <div className="font-semibold text-stone-900 text-sm">
                  {profile.logoDataUrl ? 'Logo Kustom Terpasang' : 'Menggunakan Logo Bawaan'}
                </div>
                <p>Gambar otomatis dikompresi agar ringan dan tersinkronisasi ke database masjid.</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Ganti Logo Masjid</span>
            </button>
            {profile.logoDataUrl && (
              <button
                type="button"
                onClick={onResetLogo}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Kembalikan Logo Bawaan</span>
              </button>
            )}
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoSelect}
              className="hidden"
            />
          </div>
        </div>

        {/* Card 2: Ganti Foto Profil Masjid */}
        <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-stone-900">
              Foto Halaman Profil Masjid
            </h3>
            <p className="text-xs text-stone-600 mt-1">
              Foto utama bangunan {profile.name} yang ditampilkan pada menu Profil Masjid. Disarankan foto landscape (16:9 atau 4:3).
            </p>

            <div className="mt-5 relative h-44 w-full rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
              <img
                src={activeHeroSrc}
                alt="Pratinjau Foto Masjid Baitul Mahmud"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-stone-600">
              <ImageIcon className="w-3.5 h-3.5 text-[#0F5132]" />
              <span>
                {profile.heroPhotoDataUrl
                  ? 'Menggunakan foto masjid unggahan pengurus'
                  : 'Menggunakan foto ilustrasi masjid bawaan'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Foto Masjid</span>
            </button>
            {profile.heroPhotoDataUrl && (
              <button
                type="button"
                onClick={onResetHeroPhoto}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Kembalikan Foto Bawaan</span>
              </button>
            )}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Card 3: Background Layar TV */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center gap-6">
        <div className="md:w-72 h-36 rounded-xl overflow-hidden border border-emerald-200 shrink-0 relative bg-gradient-to-br from-[#ECFDF5] via-[#F7FBF8] to-[#FEF9E7] flex items-center justify-center">
          {profile.tvBgPhotoDataUrl ? (
            <>
              <img
                src={profile.tvBgPhotoDataUrl}
                alt="Pratinjau Background Layar TV"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-white/35 flex items-center justify-center">
                <span className="px-3 py-1 bg-white/90 text-[#0F5132] text-xs font-bold rounded-md border border-emerald-200">
                  Background Kustom Aktif
                </span>
              </div>
            </>
          ) : (
            <div className="text-center px-4">
              <ImageIcon className="w-7 h-7 text-[#0F5132] mx-auto mb-1" />
              <span className="text-xs font-bold text-[#0F5132]">
                Tema Cerah Hijau Mint Bawaan
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-stone-900">
              Gambar Background Mode Layar TV
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
              Upload foto masjid atau gambar latar pemandangan Islami untuk ditampilkan di belakang panel informasi Mode Layar TV. Lapisan pelindung cerah otomatis menjaga semua teks tetap tajam dan terbaca jelas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={tvBgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleTvBgSelect(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => tvBgInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Background TV</span>
            </button>
            {profile.tvBgPhotoDataUrl && (
              <button
                type="button"
                onClick={() => void onResetTvBg()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Gunakan Tema Cerah Bawaan</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pengaturan Lokasi & Metode Jadwal Sholat */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="w-5 h-5 text-[#0F5132]" />
          <h3 className="font-display text-lg font-semibold text-stone-900">
            Pengaturan Koordinat &amp; Hisab Jadwal Sholat
          </h3>
        </div>

        <form onSubmit={handleSavePrayer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-sm items-end">
          <div className="lg:col-span-2">
            <label className="block font-medium text-stone-700 mb-1">Wilayah / Lokasi</label>
            <input
              type="text"
              required
              value={prayerForm.locationName}
              onChange={(e) => setPrayerForm({ ...prayerForm, locationName: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            />
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Latitude</label>
            <input
              type="number"
              step="0.0001"
              value={prayerForm.latitude}
              onChange={(e) => setPrayerForm({ ...prayerForm, latitude: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            />
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Longitude</label>
            <input
              type="number"
              step="0.0001"
              value={prayerForm.longitude}
              onChange={(e) => setPrayerForm({ ...prayerForm, longitude: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            />
          </div>

          <div>
            <label className="block font-medium text-stone-700 mb-1">Metode &amp; Ihtiyat</label>
            <div className="flex gap-2">
              <select
                value={prayerForm.method}
                onChange={(e) => setPrayerForm({ ...prayerForm, method: e.target.value })}
                className="flex-1 px-2.5 py-2 border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              >
                <option value="Kemenag RI">Kemenag RI</option>
                <option value="MWL">MWL</option>
              </select>
              <input
                type="number"
                min={-15}
                max={15}
                title="Ihtiyat (menit)"
                value={prayerForm.ihtiyatMinutes}
                onChange={(e) =>
                  setPrayerForm({ ...prayerForm, ihtiyatMinutes: Number(e.target.value) })
                }
                className="w-16 px-2 py-2 font-mono-tabular border border-stone-300 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              />
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPrayer}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingPrayer ? 'Menyimpan...' : 'Simpan Pengaturan Sholat'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Peringatan & Audio Sebelum Sholat (Sholawat Tarhim) */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div className="flex items-start gap-2.5">
            <BellRing className="w-5 h-5 text-[#0F5132] mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display text-lg font-semibold text-stone-900">
                Peringatan &amp; Audio Sebelum Waktu Sholat (Tarhim)
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Putar otomatis Sholawat Tarhim atau audio pilihan beberapa menit sebelum waktu sholat tiba, lalu berhenti memberi jeda tenang sebelum adzan.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-stone-800 cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#0F5132] rounded cursor-pointer"
            />
            <span>{reminderEnabled ? 'Pengingat Aktif' : 'Nonaktif'}</span>
          </label>
        </div>

        <form onSubmit={handleSaveReminder} className="space-y-5 text-sm">
          {/* Timing & Pause Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#FAF9F5] border border-stone-200">
              <label className="block font-semibold text-stone-800 mb-1">
                Mulai Audio (Menit Sebelum Sholat)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={reminderMinutesBefore}
                  onChange={(e) => setReminderMinutesBefore(Number(e.target.value))}
                  className="w-24 px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
                <span className="text-xs text-stone-600">menit sebelum adzan (bawaan: 6 menit)</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF9F5] border border-stone-200">
              <label className="block font-semibold text-stone-800 mb-1">
                Waktu Jeda Tenang Menuju Adzan
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={reminderPauseMinutesBefore}
                  onChange={(e) => setReminderPauseMinutesBefore(Number(e.target.value))}
                  className="w-24 px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
                <span className="text-xs text-stone-600">
                  menit sebelum adzan (bawaan: 1 menit jeda)
                </span>
              </div>
            </div>
          </div>

          <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#064E3B] leading-relaxed">
            <strong>Alur Otomatis:</strong> Pada{' '}
            <span className="font-bold">{Math.max(1, reminderMinutesBefore)} menit</span> sebelum
            waktu sholat terpilih, audio berbunyi. Saat tersisa{' '}
            <span className="font-bold">{Math.max(0, reminderPauseMinutesBefore)} menit</span>{' '}
            menjelang waktu sholat, audio otomatis berhenti untuk jeda tenang hingga tepat waktu
            sholat tiba.
          </div>

          {/* Per-Prayer Notification Toggle & Individual Audio Upload + Cloud URL */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2.5">
              <div>
                <label className="font-semibold text-stone-800 block">
                  Suara &amp; Waktu Sholat (Upload File atau Link Audio Online Tiap Waktu)
                </label>
                <span className="text-xs text-stone-500">
                  File upload disimpan lokal di browser ini (bisa dipindahkan ke perangkat TV lewat Ekspor/Impor Paket Audio), sedangkan Link Audio Online otomatis tersinkron ke semua perangkat.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={audioBundleImportRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleImportAudioBundle(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => audioBundleImportRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Impor Paket Audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportAudioBundle()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor Paket Audio</span>
                </button>
              </div>
            </div>

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
              onChange={(e) => void handleAudioUpload(e)}
              className="hidden"
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {REMINDER_PRAYER_OPTIONS.map((opt) => {
                const checked = reminderPrayers.includes(opt.key);
                const slotAudio = reminderState.audiosByPrayer[opt.key];
                const recordedName = reminderAudioNames[opt.key];
                const remoteUrl = reminderAudioUrls[opt.key] ?? '';
                const isThisTesting =
                  reminderState.phase === 'testing' &&
                  reminderState.testingPrayerKey === opt.key;

                return (
                  <div
                    key={opt.key}
                    className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                      checked
                        ? 'bg-[#FAF9F5] border-emerald-300'
                        : 'bg-stone-50/70 border-stone-200 opacity-80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleReminderPrayer(opt.key)}
                          className="mt-1 w-4 h-4 accent-[#0F5132] rounded cursor-pointer shrink-0"
                          aria-label={`Aktifkan pengingat ${opt.label}`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-stone-900 text-sm">
                              {opt.label}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                checked
                                  ? 'bg-emerald-100 text-[#064E3B]'
                                  : 'bg-stone-200 text-stone-600'
                              }`}
                            >
                              {checked ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>

                          <div className="mt-1 flex items-center gap-1.5 text-xs text-stone-600 truncate">
                            <Music className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                            {slotAudio ? (
                              <span className="truncate font-semibold text-[#0F5132]">
                                {slotAudio.name} ({formatAudioSize(slotAudio.size)})
                              </span>
                            ) : remoteUrl.trim() ? (
                              <span className="truncate font-semibold text-[#0F5132]">
                                Audio Online Aktif (Sinkron Cloud)
                              </span>
                            ) : recordedName ? (
                              <span
                                className="truncate text-amber-700"
                                title="Impor Paket Audio atau upload ulang file di perangkat/browser ini jika ingin memutarnya di sini"
                              >
                                {recordedName} (belum diimpor di browser ini)
                              </span>
                            ) : (
                              <span className="truncate text-stone-500">
                                Nada Bawaan Khusus {opt.label}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => openUploadForPrayer(opt.key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{slotAudio ? 'Ganti' : 'Upload'}</span>
                        </button>

                        {isThisTesting ? (
                          <button
                            type="button"
                            onClick={() => reminderState.stopTestAudio()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" />
                            <span>Stop</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void reminderState.startTestAudio(opt.key, reminderVolume, false)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Uji</span>
                          </button>
                        )}

                        {(slotAudio || recordedName) && (
                          <button
                            type="button"
                            onClick={() => void handleClearPrayerAudio(opt.key)}
                            title={`Hapus audio upload ${opt.label}`}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-6 sm:pl-0">
                      <Link2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <input
                        type="url"
                        maxLength={FIELD_LIMITS.REMINDER_AUDIO_URL_MAX}
                        value={remoteUrl}
                        onChange={(e) =>
                          setReminderAudioUrls((prev) => ({
                            ...prev,
                            [opt.key]: e.target.value,
                          }))
                        }
                        placeholder={`Link audio online ${opt.label} (opsional: https://.../tarhim.mp3)`}
                        className="w-full px-2.5 py-1 text-xs border border-stone-200 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-[#0F5132]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Shared Playback Controls */}
          <div className="p-4 rounded-xl bg-[#FAF9F5] border border-stone-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="inline-flex items-center gap-1.5 font-medium text-stone-700">
                    <Volume2 className="w-4 h-4 text-[#0F5132]" />
                    <span>Volume Audio</span>
                  </label>
                  <span className="text-xs font-mono-tabular font-semibold text-stone-700">
                    {reminderVolume}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={reminderVolume}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setReminderVolume(val);
                    sharedPrayerAudioPlayer.setVolume(val);
                  }}
                  className="w-full accent-[#0F5132] cursor-pointer"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-stone-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reminderLoop}
                  onChange={(e) => {
                    setReminderLoop(e.target.checked);
                    sharedPrayerAudioPlayer.setLoop(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#0F5132] rounded cursor-pointer"
                />
                <span>Putar berulang otomatis hingga masuk waktu jeda</span>
              </label>
            </div>
          </div>

          {/* Mode Layar Adzan & Hitung Mundur Iqomah di Jam TV */}
          <div className="p-4 rounded-xl bg-[#FAF9F5] border border-stone-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0F5132]" />
                <div>
                  <div className="font-semibold text-stone-900">
                    Mode Adzan &amp; Hitung Mundur Iqomah (Layar TV)
                  </div>
                  <div className="text-xs text-stone-600">
                    Saat waktu sholat tiba, Layar TV menampilkan pengumuman Adzan diikuti hitung mundur Iqomah otomatis.
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-stone-800 cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={iqomahEnabled}
                  onChange={(e) => setIqomahEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#0F5132] rounded cursor-pointer"
                />
                <span>{iqomahEnabled ? 'Iqomah Aktif' : 'Hanya Tampilan Adzan'}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Lama Layar Adzan (Menit)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={adzanDisplayMinutes}
                  onChange={(e) => setAdzanDisplayMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>

              {FARDHU_PRAYER_OPTIONS.map((fk) => (
                <div key={fk.key}>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Jeda Iqomah {fk.label} (Mnt)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    disabled={!iqomahEnabled}
                    value={iqomahWaitMinutes[fk.key] ?? fk.defaultWaitMin}
                    onChange={(e) =>
                      setIqomahWaitMinutes((prev) => ({
                        ...prev,
                        [fk.key]: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 font-mono-tabular border border-stone-300 rounded-lg bg-white disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Pesan Pengingat Jamaah Saat Adzan &amp; Iqomah
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.IQOMAH_REMINDER_TEXT_MAX}
                value={iqomahReminderText}
                onChange={(e) => setIqomahReminderText(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-stone-200">
            <button
              type="submit"
              disabled={savingReminder}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingReminder ? 'Menyimpan...' : 'Simpan Pengaturan Pengingat Sholat'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Backup & Restore Data JSON */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg shrink-0">
            <Download className="w-5 h-5 text-[#0F5132]" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-stone-900">
              Backup &amp; Restore Data Masjid (JSON)
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
              Unduh salinan lengkap seluruh data profil, pengurus, keuangan, jadwal sholat/Jum&apos;at/Hari Raya/Ramadhan, inventaris, zakat, qurban, dan agenda dalam format <span className="font-semibold text-stone-800">.json</span>, atau pulihkan data dari file backup sebelumnya.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleRestoreSelect(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Restore / Impor JSON</span>
          </button>
          <button
            type="button"
            onClick={() => void onBackupJson()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Backup JSON</span>
          </button>
        </div>
      </div>

      {/* Pengaturan PIN Login 4 Angka */}
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg shrink-0">
            <Lock className="w-5 h-5 text-[#0F5132]" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-stone-900">
              PIN Login Halaman Depan (4 Angka)
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
              {pinConfigured
                ? 'Ubah 4 angka PIN yang digunakan untuk masuk dari tampilan Jam TV.'
                : 'Belum ada PIN tersimpan di server. Buat 4 angka PIN baru untuk mengamankan akses masuk.'}
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (pinConfigured) {
              if (!isValidFourDigitPin(currentPin)) {
                await notifyWarning('PIN Lama Tidak Valid', 'Masukkan 4 angka PIN lama dengan benar.');
                return;
              }
              const ok = await verifyPin(currentPin);
              if (!ok) {
                await notifyWarning('PIN Lama Salah', 'PIN lama yang Anda masukkan tidak sesuai.');
                return;
              }
            }
            if (!isValidFourDigitPin(newPin)) {
              await notifyWarning('PIN Baru Tidak Valid', 'PIN baru harus terdiri dari tepat 4 angka.');
              return;
            }
            if (newPin !== confirmPin) {
              await notifyWarning('Konfirmasi Tidak Cocok', 'PIN baru dan konfirmasi PIN harus sama.');
              return;
            }
            setSavingPin(true);
            try {
              await saveNewPin(newPin);
              setPinConfigured(true);
              setCurrentPin('');
              setNewPin('');
              setConfirmPin('');
              await notifySuccess('PIN Diperbarui', 'PIN 4 angka berhasil disimpan di server dan berlaku di semua perangkat.');
            } finally {
              setSavingPin(false);
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4 items-end text-sm"
        >
          {pinConfigured && (
            <div>
              <label className="block font-medium text-stone-700 mb-1">PIN Lama</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132] tabular-nums tracking-[0.25em]"
              />
            </div>
          )}
          <div>
            <label className="block font-medium text-stone-700 mb-1">PIN Baru (4 Angka)</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132] tabular-nums tracking-[0.25em]"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Ulangi PIN Baru</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132] tabular-nums tracking-[0.25em]"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={savingPin}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingPin ? 'Menyimpan...' : 'Simpan PIN'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import type { ReminderPrayerKey } from '../types/mosque';

const DB_NAME = 'mbm_prayer_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'audio_files';
const LEGACY_CUSTOM_KEY = 'tarhim_custom';
const PRAYER_KEYS: ReminderPrayerKey[] = ['imsak', 'subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];

export const MAX_REMINDER_AUDIO_BYTES = 30 * 1024 * 1024; // 30 MB

export interface StoredPrayerAudio {
  id: string;
  prayerKey?: ReminderPrayerKey;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  updatedAt: number;
}

function getSlotStorageId(prayerKey: ReminderPrayerKey): string {
  return `tarhim_prayer_${prayerKey}`;
}

type AudioChangeListener = () => void;
const listeners = new Set<AudioChangeListener>();
const unlockListeners = new Set<(unlocked: boolean) => void>();

export function subscribePrayerAudioChange(cb: AudioChangeListener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function subscribeAudioUnlockChange(cb: (unlocked: boolean) => void): () => void {
  unlockListeners.add(cb);
  return () => {
    unlockListeners.delete(cb);
  };
}

function notifyAudioChanged(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  });
}

function notifyUnlockChanged(unlocked: boolean): void {
  unlockListeners.forEach((cb) => {
    try {
      cb(unlocked);
    } catch {
      // ignore subscriber errors
    }
  });
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser ini tidak mendukung IndexedDB untuk menyimpan file audio.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Gagal membuka penyimpanan audio lokal browser.'));
  });
}

export function isSupportedAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) return true;
  return /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i.test(file.name);
}

export async function savePrayerAudioForSlot(
  prayerKey: ReminderPrayerKey,
  file: File | Blob,
  explicitName?: string,
  explicitType?: string,
): Promise<StoredPrayerAudio> {
  if (file instanceof File && !isSupportedAudioFile(file)) {
    throw new Error('Format file harus berupa audio (MP3, WAV, OGG, M4A, AAC, atau FLAC).');
  }
  if (file.size > MAX_REMINDER_AUDIO_BYTES) {
    throw new Error('Ukuran file audio terlalu besar. Maksimal 30 MB.');
  }

  const db = await openAudioDb();
  const record: StoredPrayerAudio = {
    id: getSlotStorageId(prayerKey),
    prayerKey,
    name: explicitName || (file instanceof File ? file.name : `${prayerKey}.mp3`),
    type: explicitType || file.type || 'audio/mpeg',
    size: file.size,
    blob: file,
    updatedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      notifyAudioChanged();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Gagal menyimpan file audio ke browser.'));
    };
  });
}

export async function loadAllPrayerAudios(): Promise<{
  byPrayer: Partial<Record<ReminderPrayerKey, StoredPrayerAudio>>;
  legacy: StoredPrayerAudio | null;
}> {
  if (typeof indexedDB === 'undefined') {
    return { byPrayer: {}, legacy: null };
  }
  try {
    const db = await openAudioDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        const rows = (req.result as StoredPrayerAudio[] | undefined) ?? [];
        const byPrayer: Partial<Record<ReminderPrayerKey, StoredPrayerAudio>> = {};
        let legacy: StoredPrayerAudio | null = null;
        for (const row of rows) {
          if (row.id === LEGACY_CUSTOM_KEY) {
            legacy = row;
            continue;
          }
          const matchedKey = PRAYER_KEYS.find((k) => row.id === getSlotStorageId(k));
          if (matchedKey) {
            byPrayer[matchedKey] = { ...row, prayerKey: matchedKey };
          }
        }
        resolve({ byPrayer, legacy });
      };
      req.onerror = () => {
        db.close();
        resolve({ byPrayer: {}, legacy: null });
      };
    });
  } catch {
    return { byPrayer: {}, legacy: null };
  }
}

export async function clearPrayerAudioForSlot(prayerKey: ReminderPrayerKey): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(getSlotStorageId(prayerKey));
    tx.oncomplete = () => {
      db.close();
      notifyAudioChanged();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Gagal menghapus audio tersimpan.'));
    };
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca file audio.'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string, fallbackType: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  if (!blob.type && fallbackType) {
    return new Blob([blob], { type: fallbackType });
  }
  return blob;
}

export interface PrayerAudioBundlePayload {
  app: string;
  type: 'prayer-audio-bundle-v1';
  exportedAt: string;
  audios: Partial<
    Record<
      ReminderPrayerKey,
      {
        name: string;
        mimeType: string;
        size: number;
        dataUrl: string;
      }
    >
  >;
}

export async function exportPrayerAudioBundle(): Promise<{ count: number }> {
  const { byPrayer } = await loadAllPrayerAudios();
  const keys = Object.keys(byPrayer) as ReminderPrayerKey[];
  if (keys.length === 0) {
    throw new Error('Belum ada file audio kustom yang diunggah di perangkat ini untuk diekspor.');
  }

  const audios: PrayerAudioBundlePayload['audios'] = {};
  for (const key of keys) {
    const item = byPrayer[key];
    if (!item) continue;
    audios[key] = {
      name: item.name,
      mimeType: item.type || 'audio/mpeg',
      size: item.size,
      dataUrl: await blobToDataUrl(item.blob),
    };
  }

  const payload: PrayerAudioBundlePayload = {
    app: 'Masjid Baitul Mahmud',
    type: 'prayer-audio-bundle-v1',
    exportedAt: new Date().toISOString(),
    audios,
  };

  const jsonBlob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const url = URL.createObjectURL(jsonBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `paket-audio-sholat-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { count: keys.length };
}

export async function importPrayerAudioBundle(file: File): Promise<{
  count: number;
  namesByPrayer: Partial<Record<ReminderPrayerKey, string>>;
}> {
  const text = await file.text();
  let parsed: Partial<PrayerAudioBundlePayload>;
  try {
    parsed = JSON.parse(text) as Partial<PrayerAudioBundlePayload>;
  } catch {
    throw new Error('File paket audio tidak valid (bukan format JSON yang benar).');
  }
  if (parsed.type !== 'prayer-audio-bundle-v1' || !parsed.audios || typeof parsed.audios !== 'object') {
    throw new Error('Format file paket audio tidak dikenali.');
  }

  let count = 0;
  const namesByPrayer: Partial<Record<ReminderPrayerKey, string>> = {};
  for (const key of PRAYER_KEYS) {
    const entry = parsed.audios[key];
    if (!entry || typeof entry.dataUrl !== 'string' || !entry.dataUrl.startsWith('data:')) {
      continue;
    }
    const blob = await dataUrlToBlob(entry.dataUrl, entry.mimeType || 'audio/mpeg');
    const saved = await savePrayerAudioForSlot(
      key,
      blob,
      entry.name || `${key}.mp3`,
      entry.mimeType || blob.type || 'audio/mpeg',
    );
    namesByPrayer[key] = saved.name;
    count += 1;
  }

  if (count === 0) {
    throw new Error('Tidak ada data audio yang dapat dipulihkan dari file paket ini.');
  }
  return { count, namesByPrayer };
}

export function formatAudioSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const BUILTIN_CHIME_PATTERNS: Record<
  ReminderPrayerKey,
  { freq: number; delay: number; dur: number; wave?: OscillatorType }[]
> = {
  imsak: [
    { freq: 440.0, delay: 0.0, dur: 1.2, wave: 'sine' },
    { freq: 554.37, delay: 0.35, dur: 1.3, wave: 'sine' },
    { freq: 659.25, delay: 0.7, dur: 1.5, wave: 'sine' },
    { freq: 880.0, delay: 1.1, dur: 2.0, wave: 'sine' },
  ],
  subuh: [
    { freq: 392.0, delay: 0.0, dur: 1.5, wave: 'sine' },
    { freq: 493.88, delay: 0.5, dur: 1.5, wave: 'sine' },
    { freq: 587.33, delay: 1.0, dur: 1.7, wave: 'sine' },
    { freq: 783.99, delay: 1.6, dur: 2.3, wave: 'triangle' },
  ],
  dzuhur: [
    { freq: 523.25, delay: 0.0, dur: 1.3, wave: 'sine' },
    { freq: 659.25, delay: 0.42, dur: 1.3, wave: 'sine' },
    { freq: 783.99, delay: 0.84, dur: 1.5, wave: 'sine' },
    { freq: 1046.5, delay: 1.35, dur: 2.1, wave: 'sine' },
  ],
  ashar: [
    { freq: 493.88, delay: 0.0, dur: 1.4, wave: 'sine' },
    { freq: 659.25, delay: 0.45, dur: 1.4, wave: 'sine' },
    { freq: 739.99, delay: 0.92, dur: 1.6, wave: 'sine' },
    { freq: 987.77, delay: 1.45, dur: 2.1, wave: 'sine' },
  ],
  maghrib: [
    { freq: 440.0, delay: 0.0, dur: 1.5, wave: 'sine' },
    { freq: 523.25, delay: 0.48, dur: 1.5, wave: 'sine' },
    { freq: 659.25, delay: 0.96, dur: 1.7, wave: 'sine' },
    { freq: 880.0, delay: 1.5, dur: 2.3, wave: 'triangle' },
  ],
  isya: [
    { freq: 349.23, delay: 0.0, dur: 1.6, wave: 'sine' },
    { freq: 440.0, delay: 0.52, dur: 1.6, wave: 'sine' },
    { freq: 523.25, delay: 1.04, dur: 1.8, wave: 'sine' },
    { freq: 698.46, delay: 1.65, dur: 2.4, wave: 'sine' },
  ],
};

// --- Playback Engine ---

export class PrayerAudioPlayer {
  private audioEl: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private audioCtx: AudioContext | null = null;
  private chimeIntervalId: number | null = null;
  private fadeTimeoutId: number | null = null;
  private activeKind: 'none' | 'custom' | 'chime' = 'none';
  private currentVolume = 0.85;
  private loopEnabled = true;
  private unlocked = false;
  private onEndedCallback: (() => void) | null = null;

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public async unlock(): Promise<boolean> {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!this.audioCtx || this.audioCtx.state === 'closed') {
          this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume();
        }
        if (this.audioCtx.state === 'running') {
          // Play an inaudible 1-sample silent buffer to firmly unlock browser media autoplay
          const buffer = this.audioCtx.createBuffer(1, 1, 22050);
          const source = this.audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioCtx.destination);
          source.start(0);
          if (!this.unlocked) {
            this.unlocked = true;
            notifyUnlockChanged(true);
          }
          return true;
        }
      }
    } catch {
      // ignore unlock errors
    }
    return this.unlocked;
  }

  public setVolume(volumePercent: number): void {
    const clamped = Math.min(1, Math.max(0, volumePercent / 100));
    this.currentVolume = clamped;
    if (this.audioEl) {
      this.audioEl.volume = clamped;
    }
  }

  public setLoop(loop: boolean): void {
    this.loopEnabled = loop;
    if (this.audioEl) {
      this.audioEl.loop = loop;
    }
  }

  public isPlaying(): boolean {
    if (this.activeKind === 'custom' && this.audioEl) {
      return !this.audioEl.paused && !this.audioEl.ended;
    }
    return this.activeKind === 'chime';
  }

  public async playCustomBlob(
    blob: Blob,
    options: { volumePercent: number; loop: boolean; onEnded?: () => void },
  ): Promise<{ blocked: boolean }> {
    const url = URL.createObjectURL(blob);
    return this.playAudioSource(url, true, options);
  }

  public async playRemoteUrl(
    url: string,
    options: { volumePercent: number; loop: boolean; onEnded?: () => void },
  ): Promise<{ blocked: boolean }> {
    return this.playAudioSource(url, false, options);
  }

  private async playAudioSource(
    src: string,
    isObjectUrl: boolean,
    options: { volumePercent: number; loop: boolean; onEnded?: () => void },
  ): Promise<{ blocked: boolean }> {
    this.stopImmediate();
    this.setVolume(options.volumePercent);
    this.loopEnabled = options.loop;
    this.onEndedCallback = options.onEnded ?? null;

    if (isObjectUrl) {
      this.objectUrl = src;
    }
    const audio = new Audio(src);
    audio.loop = options.loop;
    audio.volume = this.currentVolume;
    audio.onended = () => {
      if (!this.loopEnabled) {
        this.activeKind = 'none';
        this.onEndedCallback?.();
      }
    };
    this.audioEl = audio;
    this.activeKind = 'custom';

    try {
      await audio.play();
      if (!this.unlocked) {
        this.unlocked = true;
        notifyUnlockChanged(true);
      }
      return { blocked: false };
    } catch {
      this.activeKind = 'none';
      return { blocked: true };
    }
  }

  public async playBuiltinChime(options: {
    prayerKey?: ReminderPrayerKey;
    volumePercent: number;
    loop: boolean;
    onEnded?: () => void;
  }): Promise<{ blocked: boolean }> {
    this.stopImmediate();
    this.setVolume(options.volumePercent);
    this.loopEnabled = options.loop;
    this.onEndedCallback = options.onEnded ?? null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { blocked: true };
    }

    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      if (this.audioCtx.state !== 'running') {
        return { blocked: true };
      }
    } catch {
      return { blocked: true };
    }

    if (!this.unlocked) {
      this.unlocked = true;
      notifyUnlockChanged(true);
    }

    const prayerKey = options.prayerKey ?? 'dzuhur';
    this.activeKind = 'chime';
    this.triggerChimePhrase(prayerKey);

    if (options.loop) {
      this.chimeIntervalId = window.setInterval(() => {
        if (this.activeKind === 'chime') {
          this.triggerChimePhrase(prayerKey);
        }
      }, 6500);
    } else {
      this.fadeTimeoutId = window.setTimeout(() => {
        if (this.activeKind === 'chime') {
          this.stopImmediate();
          this.onEndedCallback?.();
        }
      }, 4200);
    }

    return { blocked: false };
  }

  public async playSignalChime(kind: 'adzan' | 'iqomah', volumePercent: number): Promise<void> {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      if (this.audioCtx.state !== 'running') return;

      const vol = Math.min(1, Math.max(0.05, volumePercent / 100));
      const masterGain = this.audioCtx.createGain();
      masterGain.gain.value = vol * 0.4;
      masterGain.connect(this.audioCtx.destination);

      const tones =
        kind === 'adzan'
          ? [
              { freq: 587.33, delay: 0.0, dur: 1.4 },
              { freq: 880.0, delay: 0.45, dur: 2.0 },
            ]
          : [
              { freq: 659.25, delay: 0.0, dur: 0.9 },
              { freq: 659.25, delay: 0.5, dur: 0.9 },
              { freq: 987.77, delay: 1.0, dur: 1.6 },
            ];

      const now = this.audioCtx.currentTime;
      for (const t of tones) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(t.freq, now + t.delay);
        gain.gain.setValueAtTime(0.0001, now + t.delay);
        gain.gain.exponentialRampToValueAtTime(0.75, now + t.delay + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + t.delay + t.dur);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now + t.delay);
        osc.stop(now + t.delay + t.dur + 0.05);
      }
    } catch {
      // ignore if autoplay blocked
    }
  }

  private triggerChimePhrase(prayerKey: ReminderPrayerKey): void {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return;

    const notes = BUILTIN_CHIME_PATTERNS[prayerKey] ?? BUILTIN_CHIME_PATTERNS.dzuhur;

    const masterGain = ctx.createGain();
    masterGain.gain.value = Math.max(0.02, this.currentVolume * 0.35);
    masterGain.connect(ctx.destination);

    const now = ctx.currentTime;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.wave ?? 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);

      gain.gain.setValueAtTime(0.0001, now + n.delay);
      gain.gain.exponentialRampToValueAtTime(0.65, now + n.delay + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.dur + 0.05);
    }
  }

  public stopWithFade(fadeMs = 1200): void {
    if (this.activeKind === 'none') return;
    if (this.activeKind === 'custom' && this.audioEl && fadeMs > 0) {
      const el = this.audioEl;
      const startVol = el.volume;
      const steps = 10;
      let step = 0;
      if (this.fadeTimeoutId !== null) {
        window.clearTimeout(this.fadeTimeoutId);
      }
      const tick = () => {
        step += 1;
        if (this.audioEl !== el) return;
        const ratio = Math.max(0, 1 - step / steps);
        el.volume = startVol * ratio;
        if (step >= steps) {
          this.stopImmediate();
        } else {
          this.fadeTimeoutId = window.setTimeout(tick, Math.round(fadeMs / steps));
        }
      };
      this.fadeTimeoutId = window.setTimeout(tick, Math.round(fadeMs / steps));
      return;
    }
    this.stopImmediate();
  }

  public stopImmediate(): void {
    if (this.fadeTimeoutId !== null) {
      window.clearTimeout(this.fadeTimeoutId);
      this.fadeTimeoutId = null;
    }
    if (this.chimeIntervalId !== null) {
      window.clearInterval(this.chimeIntervalId);
      this.chimeIntervalId = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
        this.audioEl.onended = null;
      } catch {
        // ignore
      }
      this.audioEl = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.activeKind = 'none';
    this.onEndedCallback = null;
  }
}

export const sharedPrayerAudioPlayer = new PrayerAudioPlayer();

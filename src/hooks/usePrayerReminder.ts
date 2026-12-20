import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FardhuPrayerKey, PrayerConfig, ReminderPrayerKey } from '../types/mosque';
import { calculatePrayerTimes } from '../utils/islamicDates';
import {
  loadAllPrayerAudios,
  sharedPrayerAudioPlayer,
  subscribeAudioUnlockChange,
  subscribePrayerAudioChange,
  type StoredPrayerAudio,
} from '../utils/prayerAudioStore';

export const REMINDER_PRAYER_OPTIONS: {
  key: ReminderPrayerKey;
  label: string;
  defaultChecked: boolean;
}[] = [
  { key: 'imsak', label: 'Imsak', defaultChecked: false },
  { key: 'subuh', label: 'Subuh', defaultChecked: true },
  { key: 'dzuhur', label: 'Dzuhur', defaultChecked: true },
  { key: 'ashar', label: 'Ashar', defaultChecked: true },
  { key: 'maghrib', label: 'Maghrib', defaultChecked: true },
  { key: 'isya', label: 'Isya', defaultChecked: true },
];

export const FARDHU_PRAYER_OPTIONS: {
  key: FardhuPrayerKey;
  label: string;
  defaultWaitMin: number;
}[] = [
  { key: 'subuh', label: 'Subuh', defaultWaitMin: 12 },
  { key: 'dzuhur', label: 'Dzuhur', defaultWaitMin: 10 },
  { key: 'ashar', label: 'Ashar', defaultWaitMin: 10 },
  { key: 'maghrib', label: 'Maghrib', defaultWaitMin: 7 },
  { key: 'isya', label: 'Isya', defaultWaitMin: 10 },
];

export type PrayerReminderPhase = 'idle' | 'playing' | 'paused' | 'testing';
export type TvAlertStage = 'none' | 'adzan' | 'iqomah' | 'sholat';

export interface TvPrayerAlertState {
  stage: TvAlertStage;
  prayerKey: FardhuPrayerKey | null;
  prayerLabel: string;
  prayerTime: string;
  remainingSec: number;
  iqomahTotalSec: number;
  reminderText: string;
  dismissAlert: () => void;
}

export interface PrayerReminderState {
  phase: PrayerReminderPhase;
  prayerKey: ReminderPrayerKey | null;
  testingPrayerKey: ReminderPrayerKey | null;
  prayerLabel: string;
  prayerTime: string;
  secondsUntilAdzan: number;
  secondsUntilPause: number;
  minutesBefore: number;
  pauseMinutesBefore: number;
  audiosByPrayer: Partial<Record<ReminderPrayerKey, StoredPrayerAudio>>;
  audioSourceLabel: string;
  audioUnlocked: boolean;
  autoplayBlocked: boolean;
  dismissed: boolean;
  tvAlert: TvPrayerAlertState;
  unlockAudio: () => Promise<boolean>;
  dismissCurrentWindow: () => void;
  retryPlayCurrentWindow: () => Promise<void>;
  startTestAudio: (
    prayerKey: ReminderPrayerKey,
    overrideVolume?: number,
    overrideLoop?: boolean,
  ) => Promise<{ blocked: boolean }>;
  stopTestAudio: () => void;
}

function parseTimeToSeconds(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v) || 0);
  return h * 3600 + m * 60;
}

function getLocalDateKey(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function usePrayerReminder(prayerConfig: PrayerConfig): PrayerReminderState {
  const [now, setNow] = useState<Date>(() => new Date());
  const [audiosByPrayer, setAudiosByPrayer] = useState<
    Partial<Record<ReminderPrayerKey, StoredPrayerAudio>>
  >({});
  const [legacyAudio, setLegacyAudio] = useState<StoredPrayerAudio | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() =>
    sharedPrayerAudioPlayer.isUnlocked(),
  );
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [testingPrayerKey, setTestingPrayerKey] = useState<ReminderPrayerKey | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState(0);

  const dismissedWindowsRef = useRef<Set<string>>(new Set());
  const dismissedAlertWindowsRef = useRef<Set<string>>(new Set());
  const activePlayingWindowRef = useRef<string | null>(null);
  const blockedWindowRef = useRef<string | null>(null);
  const playedSignalRef = useRef<Set<string>>(new Set());

  const refreshAudios = useCallback(async () => {
    const loaded = await loadAllPrayerAudios();
    setAudiosByPrayer(loaded.byPrayer);
    setLegacyAudio(loaded.legacy);
  }, []);

  useEffect(() => {
    void refreshAudios();
    return subscribePrayerAudioChange(() => {
      void refreshAudios();
    });
  }, [refreshAudios]);

  useEffect(() => {
    return subscribeAudioUnlockChange((val) => {
      setAudioUnlocked(val);
    });
  }, []);

  // 1-second clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Unlock browser audio on first user interaction anywhere on the page
  useEffect(() => {
    const onInteract = () => {
      void sharedPrayerAudioPlayer.unlock();
    };
    window.addEventListener('pointerdown', onInteract, { passive: true });
    window.addEventListener('keydown', onInteract, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('keydown', onInteract);
    };
  }, []);

  const enabled = prayerConfig.reminderEnabled ?? true;
  const minutesBefore = Math.min(
    30,
    Math.max(1, Math.round(Number(prayerConfig.reminderMinutesBefore ?? 6) || 6)),
  );
  const rawPause = Math.min(
    15,
    Math.max(0, Math.round(Number(prayerConfig.reminderPauseMinutesBefore ?? 1))),
  );
  const pauseMinutesBefore =
    rawPause >= minutesBefore ? Math.max(0, minutesBefore - 1) : rawPause;

  const selectedPrayers = useMemo(() => {
    const list =
      prayerConfig.reminderPrayers ?? ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
    return new Set<ReminderPrayerKey>(list);
  }, [prayerConfig.reminderPrayers]);

  const volumePercent = Math.min(
    100,
    Math.max(0, Math.round(Number(prayerConfig.reminderVolume ?? 85))),
  );
  const loopEnabled = prayerConfig.reminderLoop ?? true;

  const adzanDisplayMinutes = Math.min(
    10,
    Math.max(1, Math.round(Number(prayerConfig.adzanDisplayMinutes ?? 3) || 3)),
  );
  const iqomahEnabled = prayerConfig.iqomahEnabled ?? true;
  const iqomahReminderText =
    prayerConfig.iqomahReminderText?.trim() ||
    'Mohon matikan atau heningkan nada dering HP. Luruskan dan rapatkan shaf sebelum sholat berjamaah dimulai.';

  useEffect(() => {
    sharedPrayerAudioPlayer.setVolume(volumePercent);
    sharedPrayerAudioPlayer.setLoop(loopEnabled);
  }, [volumePercent, loopEnabled]);

  const localDateKey = getLocalDateKey(now);
  const prayerTimes = useMemo(
    () => calculatePrayerTimes(now, prayerConfig),
    [localDateKey, prayerConfig],
  );

  // Pre-prayer window match (T - 6m .. T)
  const windowMatch = useMemo(() => {
    if (!enabled || selectedPrayers.size === 0) return null;

    const currentSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    for (const slot of REMINDER_PRAYER_OPTIONS) {
      if (!selectedPrayers.has(slot.key)) continue;
      const timeStr = prayerTimes[slot.key];
      const prayerSec = parseTimeToSeconds(timeStr);
      const startSec = prayerSec - minutesBefore * 60;
      const pauseSec = prayerSec - pauseMinutesBefore * 60;

      if (currentSec >= startSec && currentSec < prayerSec) {
        const windowId = `${localDateKey}:${slot.key}:${timeStr}`;
        const inPause = pauseMinutesBefore > 0 && currentSec >= pauseSec;
        return {
          windowId,
          prayerKey: slot.key,
          prayerLabel: slot.label,
          prayerTime: timeStr,
          secondsUntilAdzan: prayerSec - currentSec,
          secondsUntilPause: Math.max(0, pauseSec - currentSec),
          inPause,
        };
      }
    }
    return null;
  }, [
    enabled,
    selectedPrayers,
    now,
    prayerTimes,
    minutesBefore,
    pauseMinutesBefore,
    localDateKey,
  ]);

  // Post-prayer Adzan -> Iqomah -> Sholat TV alert window (T .. T + adzan + iqomah + 30s)
  const alertMatch = useMemo(() => {
    const currentSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const adzanSec = adzanDisplayMinutes * 60;
    const sholatBannerSec = 30;

    for (const fSlot of FARDHU_PRAYER_OPTIONS) {
      const timeStr = prayerTimes[fSlot.key];
      const prayerSec = parseTimeToSeconds(timeStr);
      const waitMin = Math.min(
        30,
        Math.max(
          1,
          Math.round(
            Number(prayerConfig.iqomahWaitMinutes?.[fSlot.key] ?? fSlot.defaultWaitMin),
          ),
        ),
      );
      const iqomahSec = iqomahEnabled ? waitMin * 60 : 0;
      const totalWindowSec = adzanSec + (iqomahEnabled ? iqomahSec + sholatBannerSec : 0);

      if (currentSec >= prayerSec && currentSec < prayerSec + totalWindowSec) {
        const elapsed = currentSec - prayerSec;
        const alertId = `alert:${localDateKey}:${fSlot.key}:${timeStr}`;
        if (dismissedAlertWindowsRef.current.has(alertId)) {
          return null;
        }
        if (elapsed < adzanSec) {
          return {
            alertId,
            stage: 'adzan' as const,
            prayerKey: fSlot.key,
            prayerLabel: fSlot.label,
            prayerTime: timeStr,
            remainingSec: adzanSec - elapsed,
            iqomahTotalSec: iqomahSec,
          };
        }
        if (iqomahEnabled && elapsed < adzanSec + iqomahSec) {
          return {
            alertId,
            stage: 'iqomah' as const,
            prayerKey: fSlot.key,
            prayerLabel: fSlot.label,
            prayerTime: timeStr,
            remainingSec: adzanSec + iqomahSec - elapsed,
            iqomahTotalSec: iqomahSec,
          };
        }
        if (iqomahEnabled) {
          return {
            alertId,
            stage: 'sholat' as const,
            prayerKey: fSlot.key,
            prayerLabel: fSlot.label,
            prayerTime: timeStr,
            remainingSec: totalWindowSec - elapsed,
            iqomahTotalSec: iqomahSec,
          };
        }
      }
    }
    return null;
  }, [
    now,
    prayerTimes,
    adzanDisplayMinutes,
    iqomahEnabled,
    prayerConfig.iqomahWaitMinutes,
    localDateKey,
    dismissedVersion,
  ]);

  // Play gentle 1x signal chime on entering Adzan or Sholat (Iqomah finish)
  useEffect(() => {
    if (!alertMatch) return;
    if (alertMatch.stage === 'adzan') {
      const sigKey = `${alertMatch.alertId}:adzan`;
      if (!playedSignalRef.current.has(sigKey)) {
        playedSignalRef.current.add(sigKey);
        void sharedPrayerAudioPlayer.playSignalChime('adzan', volumePercent);
      }
    } else if (alertMatch.stage === 'sholat') {
      const sigKey = `${alertMatch.alertId}:sholat`;
      if (!playedSignalRef.current.has(sigKey)) {
        playedSignalRef.current.add(sigKey);
        void sharedPrayerAudioPlayer.playSignalChime('iqomah', volumePercent);
      }
    }
  }, [alertMatch, volumePercent]);

  const resolveAudioSourceForPrayer = useCallback(
    (
      prayerKey: ReminderPrayerKey,
    ): { kind: 'blob'; blob: Blob; label: string } | { kind: 'url'; url: string; label: string } | null => {
      const slotAudio = audiosByPrayer[prayerKey];
      if (slotAudio?.blob) {
        return { kind: 'blob', blob: slotAudio.blob, label: slotAudio.name };
      }
      const remoteUrl = prayerConfig.reminderAudioUrls?.[prayerKey]?.trim();
      if (remoteUrl && /^https?:\/\//i.test(remoteUrl)) {
        const fileNamePart = remoteUrl.split('/').pop()?.split('?')[0] || 'Audio Online';
        return { kind: 'url', url: remoteUrl, label: fileNamePart };
      }
      if (Object.keys(audiosByPrayer).length === 0 && legacyAudio?.blob && prayerConfig.reminderAudioName) {
        return { kind: 'blob', blob: legacyAudio.blob, label: legacyAudio.name };
      }
      return null;
    },
    [audiosByPrayer, legacyAudio, prayerConfig.reminderAudioName, prayerConfig.reminderAudioUrls],
  );

  const playAudioForPrayer = useCallback(
    async (
      prayerKey: ReminderPrayerKey,
      vol = volumePercent,
      loop = loopEnabled,
      onEnded?: () => void,
    ): Promise<{ blocked: boolean }> => {
      const source = resolveAudioSourceForPrayer(prayerKey);
      if (source?.kind === 'blob') {
        return sharedPrayerAudioPlayer.playCustomBlob(source.blob, {
          volumePercent: vol,
          loop,
          onEnded,
        });
      }
      if (source?.kind === 'url') {
        const remoteRes = await sharedPrayerAudioPlayer.playRemoteUrl(source.url, {
          volumePercent: vol,
          loop,
          onEnded,
        });
        if (!remoteRes.blocked) return remoteRes;
        // If remote URL fails or is blocked, still try gentle chime or surface block
        return remoteRes;
      }
      return sharedPrayerAudioPlayer.playBuiltinChime({
        prayerKey,
        volumePercent: vol,
        loop,
        onEnded,
      });
    },
    [resolveAudioSourceForPrayer, volumePercent, loopEnabled],
  );

  // Orchestrate automatic start at T - minutesBefore and stop at T - pauseMinutesBefore
  useEffect(() => {
    if (!windowMatch) {
      if (activePlayingWindowRef.current !== null) {
        sharedPrayerAudioPlayer.stopWithFade(900);
        activePlayingWindowRef.current = null;
      }
      blockedWindowRef.current = null;
      setAutoplayBlocked(false);
      return;
    }

    const { windowId, inPause, prayerKey } = windowMatch;

    if (inPause) {
      if (activePlayingWindowRef.current !== null) {
        sharedPrayerAudioPlayer.stopWithFade(1200);
        activePlayingWindowRef.current = null;
      }
      blockedWindowRef.current = null;
      setAutoplayBlocked(false);
      return;
    }

    const isDismissed = dismissedWindowsRef.current.has(windowId);
    if (isDismissed) {
      if (activePlayingWindowRef.current === windowId) {
        sharedPrayerAudioPlayer.stopImmediate();
        activePlayingWindowRef.current = null;
      }
      return;
    }

    if (
      activePlayingWindowRef.current !== windowId &&
      blockedWindowRef.current !== windowId
    ) {
      setTestingPrayerKey(null);
      activePlayingWindowRef.current = windowId;
      void playAudioForPrayer(prayerKey, volumePercent, loopEnabled, () => {
        dismissedWindowsRef.current.add(windowId);
        activePlayingWindowRef.current = null;
        setDismissedVersion((v) => v + 1);
      }).then((res) => {
        if (res.blocked) {
          activePlayingWindowRef.current = null;
          blockedWindowRef.current = windowId;
          setAutoplayBlocked(true);
        } else {
          blockedWindowRef.current = null;
          setAutoplayBlocked(false);
        }
      });
    }
  }, [windowMatch, playAudioForPrayer, volumePercent, loopEnabled, dismissedVersion]);

  useEffect(() => {
    return () => {
      sharedPrayerAudioPlayer.stopImmediate();
    };
  }, []);

  const unlockAudio = useCallback(async () => {
    return sharedPrayerAudioPlayer.unlock();
  }, []);

  const dismissCurrentWindow = useCallback(() => {
    if (windowMatch) {
      dismissedWindowsRef.current.add(windowMatch.windowId);
      setDismissedVersion((v) => v + 1);
    }
    activePlayingWindowRef.current = null;
    blockedWindowRef.current = null;
    setAutoplayBlocked(false);
    setTestingPrayerKey(null);
    sharedPrayerAudioPlayer.stopImmediate();
  }, [windowMatch]);

  const dismissAlert = useCallback(() => {
    if (alertMatch) {
      dismissedAlertWindowsRef.current.add(alertMatch.alertId);
      setDismissedVersion((v) => v + 1);
    }
  }, [alertMatch]);

  const retryPlayCurrentWindow = useCallback(async () => {
    if (!windowMatch || windowMatch.inPause) return;
    dismissedWindowsRef.current.delete(windowMatch.windowId);
    blockedWindowRef.current = null;
    activePlayingWindowRef.current = windowMatch.windowId;
    setDismissedVersion((v) => v + 1);
    const res = await playAudioForPrayer(
      windowMatch.prayerKey,
      volumePercent,
      loopEnabled,
      () => {
        dismissedWindowsRef.current.add(windowMatch.windowId);
        activePlayingWindowRef.current = null;
        setDismissedVersion((v) => v + 1);
      },
    );
    if (res.blocked) {
      activePlayingWindowRef.current = null;
      blockedWindowRef.current = windowMatch.windowId;
      setAutoplayBlocked(true);
    } else {
      setAutoplayBlocked(false);
    }
  }, [windowMatch, playAudioForPrayer, volumePercent, loopEnabled]);

  const startTestAudio = useCallback(
    async (
      prayerKey: ReminderPrayerKey,
      overrideVolume?: number,
      overrideLoop?: boolean,
    ) => {
      setTestingPrayerKey(prayerKey);
      const res = await playAudioForPrayer(
        prayerKey,
        overrideVolume ?? volumePercent,
        overrideLoop ?? false,
        () => {
          setTestingPrayerKey(null);
        },
      );
      if (res.blocked) {
        setTestingPrayerKey(null);
      }
      return res;
    },
    [playAudioForPrayer, volumePercent],
  );

  const stopTestAudio = useCallback(() => {
    setTestingPrayerKey(null);
    if (!windowMatch || windowMatch.inPause) {
      sharedPrayerAudioPlayer.stopImmediate();
    }
  }, [windowMatch]);

  const isDismissed = windowMatch
    ? dismissedWindowsRef.current.has(windowMatch.windowId)
    : false;

  const phase: PrayerReminderPhase = windowMatch
    ? windowMatch.inPause
      ? 'paused'
      : 'playing'
    : testingPrayerKey
      ? 'testing'
      : 'idle';

  const activeKey = windowMatch?.prayerKey ?? testingPrayerKey;
  let audioSourceLabel = 'Nada Pengingat Bawaan Masjid';
  if (activeKey) {
    const label =
      REMINDER_PRAYER_OPTIONS.find((o) => o.key === activeKey)?.label ?? activeKey;
    const localFile = audiosByPrayer[activeKey];
    const remoteUrl = prayerConfig.reminderAudioUrls?.[activeKey]?.trim();
    const cloudName = prayerConfig.reminderAudioNames?.[activeKey];
    if (localFile?.name) {
      audioSourceLabel = localFile.name;
    } else if (remoteUrl) {
      audioSourceLabel = `Audio Online (${label})`;
    } else if (cloudName) {
      audioSourceLabel = `${cloudName} (Belum diimpor di perangkat ini — Nada ${label} aktif)`;
    } else {
      audioSourceLabel = `Nada Bawaan Khusus ${label}`;
    }
  }

  return {
    phase,
    prayerKey: windowMatch?.prayerKey ?? null,
    testingPrayerKey,
    prayerLabel: windowMatch?.prayerLabel ?? '',
    prayerTime: windowMatch?.prayerTime ?? '',
    secondsUntilAdzan: windowMatch?.secondsUntilAdzan ?? 0,
    secondsUntilPause: windowMatch?.secondsUntilPause ?? 0,
    minutesBefore,
    pauseMinutesBefore,
    audiosByPrayer,
    audioSourceLabel,
    audioUnlocked,
    autoplayBlocked,
    dismissed: isDismissed,
    tvAlert: {
      stage: alertMatch?.stage ?? 'none',
      prayerKey: alertMatch?.prayerKey ?? null,
      prayerLabel: alertMatch?.prayerLabel ?? '',
      prayerTime: alertMatch?.prayerTime ?? '',
      remainingSec: alertMatch?.remainingSec ?? 0,
      iqomahTotalSec: alertMatch?.iqomahTotalSec ?? 0,
      reminderText: iqomahReminderText,
      dismissAlert,
    },
    unlockAudio,
    dismissCurrentWindow,
    retryPlayCurrentWindow,
    startTestAudio,
    stopTestAudio,
  };
}

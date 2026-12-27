import type { PrayerNotificationPrefs, PrayerReminderKey, PrayerTimingsMap } from '../types';
import { cleanTimeString, parseTimeToSeconds } from './prayerUtils';

export const DEFAULT_PRAYER_NOTIFICATION_PREFS: PrayerNotificationPrefs = {
  enabled: false,
  minutesBefore: 0,
  prayers: {
    Fajr: true,
    Dhuhr: true,
    Asr: true,
    Maghrib: true,
    Isha: true,
  },
};

export const PRAYER_REMINDER_LABELS: Record<PrayerReminderKey, string> = {
  Fajr: 'Fajr',
  Dhuhr: 'Dhuhr',
  Asr: 'Asr',
  Maghrib: 'Maghrib',
  Isha: 'Isha',
};

const STORAGE_KEY = 'moibako_prayer_notifications_v1';
const FIRED_KEY = 'moibako_prayer_notifications_fired_v1';

export function sanitizePrayerNotificationPrefs(
  raw: Partial<PrayerNotificationPrefs> | null | undefined,
): PrayerNotificationPrefs {
  const validOffsets = [0, 5, 10, 15, 30] as const;
  const offset = validOffsets.includes(raw?.minutesBefore as 0 | 5 | 10 | 15 | 30)
    ? (raw!.minutesBefore as 0 | 5 | 10 | 15 | 30)
    : 0;
  return {
    enabled: Boolean(raw?.enabled),
    minutesBefore: offset,
    prayers: {
      Fajr: raw?.prayers?.Fajr ?? true,
      Dhuhr: raw?.prayers?.Dhuhr ?? true,
      Asr: raw?.prayers?.Asr ?? true,
      Maghrib: raw?.prayers?.Maghrib ?? true,
      Isha: raw?.prayers?.Isha ?? true,
    },
  };
}

export function loadPrayerNotificationPrefs(): PrayerNotificationPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PRAYER_NOTIFICATION_PREFS;
    return sanitizePrayerNotificationPrefs(JSON.parse(raw) as Partial<PrayerNotificationPrefs>);
  } catch {
    return DEFAULT_PRAYER_NOTIFICATION_PREFS;
  }
}

export function savePrayerNotificationPrefs(prefs: PrayerNotificationPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizePrayerNotificationPrefs(prefs)));
  } catch {
    // Ignore storage quota issues
  }
}

export interface DuePrayerReminder {
  key: PrayerReminderKey;
  label: string;
  prayerTime: string;
  triggerKey: string;
  minutesBefore: number;
}

/**
 * Pure check returning any prayer reminder that should fire right now (within a 60s window).
 */
export function findDuePrayerReminder(
  timings: PrayerTimingsMap,
  prefs: PrayerNotificationPrefs,
  now: Date,
  alreadyFiredKeys: Set<string>,
): DuePrayerReminder | null {
  if (!prefs.enabled) return null;
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const keys: PrayerReminderKey[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

  for (const key of keys) {
    if (!prefs.prayers[key]) continue;
    const prayerTime = cleanTimeString(timings[key]);
    const targetSec = parseTimeToSeconds(prayerTime) - prefs.minutesBefore * 60;
    const diff = nowSeconds - targetSec;
    if (diff >= 0 && diff < 60) {
      const triggerKey = `${dateKey}_${key}_${prefs.minutesBefore}`;
      if (!alreadyFiredKeys.has(triggerKey)) {
        return {
          key,
          label: PRAYER_REMINDER_LABELS[key],
          prayerTime,
          triggerKey,
          minutesBefore: prefs.minutesBefore,
        };
      }
    }
  }
  return null;
}

export function loadFiredReminderKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(FIRED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function markReminderFired(triggerKey: string): void {
  const set = loadFiredReminderKeys();
  set.add(triggerKey);
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify(Array.from(set).slice(-40)));
  } catch {
    // Ignore storage issues
  }
}

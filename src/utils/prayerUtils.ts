import type { PrayerTimingsMap } from '../types';

export interface PrayerScheduleItem {
  key: 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
  label: string;
  arabicLabel: string;
  time: string;
  isObligatory: boolean;
}

export interface NextPrayerInfo {
  key: 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
  label: string;
  arabicLabel: string;
  time: string;
  secondsRemaining: number;
  isTomorrow: boolean;
}

export function cleanTimeString(raw: string): string {
  const match = raw.match(/(\d{1,2}:\d{2})/);
  return match ? match[1].padStart(5, '0') : '00:00';
}

export function parseTimeToSeconds(timeStr: string): number {
  const cleaned = cleanTimeString(timeStr);
  const [hStr, mStr] = cleaned.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 3600 + m * 60;
}

export function buildPrayerSchedule(timings: PrayerTimingsMap): PrayerScheduleItem[] {
  return [
    { key: 'Fajr', label: 'Fajr', arabicLabel: 'الفجر', time: cleanTimeString(timings.Fajr), isObligatory: true },
    { key: 'Sunrise', label: 'Chourouq', arabicLabel: 'الشروق', time: cleanTimeString(timings.Sunrise), isObligatory: false },
    { key: 'Dhuhr', label: 'Dhuhr', arabicLabel: 'الظهر', time: cleanTimeString(timings.Dhuhr), isObligatory: true },
    { key: 'Asr', label: 'Asr', arabicLabel: 'العصر', time: cleanTimeString(timings.Asr), isObligatory: true },
    { key: 'Maghrib', label: 'Maghrib', arabicLabel: 'المغرب', time: cleanTimeString(timings.Maghrib), isObligatory: true },
    { key: 'Isha', label: 'Isha', arabicLabel: 'العشاء', time: cleanTimeString(timings.Isha), isObligatory: true },
  ];
}

export function findNextPrayer(timings: PrayerTimingsMap, now: Date = new Date()): NextPrayerInfo {
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const obligatory: Array<{ key: NextPrayerInfo['key']; label: string; arabicLabel: string; time: string }> = [
    { key: 'Fajr', label: 'Fajr', arabicLabel: 'الفجر', time: cleanTimeString(timings.Fajr) },
    { key: 'Dhuhr', label: 'Dhuhr', arabicLabel: 'الظهر', time: cleanTimeString(timings.Dhuhr) },
    { key: 'Asr', label: 'Asr', arabicLabel: 'العصر', time: cleanTimeString(timings.Asr) },
    { key: 'Maghrib', label: 'Maghrib', arabicLabel: 'المغرب', time: cleanTimeString(timings.Maghrib) },
    { key: 'Isha', label: 'Isha', arabicLabel: 'العشاء', time: cleanTimeString(timings.Isha) },
  ];

  for (const item of obligatory) {
    const targetSec = parseTimeToSeconds(item.time);
    if (targetSec > nowSeconds) {
      return {
        ...item,
        secondsRemaining: targetSec - nowSeconds,
        isTomorrow: false,
      };
    }
  }

  const fajr = obligatory[0];
  const fajrTomorrowSec = 86400 - nowSeconds + parseTimeToSeconds(fajr.time);
  return {
    ...fajr,
    secondsRemaining: fajrTomorrowSec,
    isTomorrow: true,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

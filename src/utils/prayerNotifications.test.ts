import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRAYER_NOTIFICATION_PREFS,
  findDuePrayerReminder,
  sanitizePrayerNotificationPrefs,
} from './prayerNotifications';
import type { PrayerTimingsMap } from '../types';

const SAMPLE_TIMINGS: PrayerTimingsMap = {
  Fajr: '05:30',
  Sunrise: '07:10',
  Dhuhr: '13:00',
  Asr: '15:45',
  Maghrib: '18:20',
  Isha: '19:50',
};

test('sanitizePrayerNotificationPrefs clamps invalid offsets', () => {
  const prefs = sanitizePrayerNotificationPrefs({
    enabled: true,
    minutesBefore: 99 as 0,
    prayers: { Fajr: false, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
  });
  assert.equal(prefs.enabled, true);
  assert.equal(prefs.minutesBefore, 0);
  assert.equal(prefs.prayers.Fajr, false);
});

test('findDuePrayerReminder triggers inside exact 60s window and respects alreadyFired', () => {
  const prefs = { ...DEFAULT_PRAYER_NOTIFICATION_PREFS, enabled: true, minutesBefore: 10 as const };
  const exact = new Date(2026, 4, 1, 12, 50, 15); // 10 min before 13:00 Dhuhr
  const due = findDuePrayerReminder(SAMPLE_TIMINGS, prefs, exact, new Set());
  assert.ok(due);
  assert.equal(due.key, 'Dhuhr');
  assert.equal(due.prayerTime, '13:00');

  const duplicate = findDuePrayerReminder(SAMPLE_TIMINGS, prefs, exact, new Set([due.triggerKey]));
  assert.equal(duplicate, null);

  const disabled = findDuePrayerReminder(SAMPLE_TIMINGS, { ...prefs, enabled: false }, exact, new Set());
  assert.equal(disabled, null);

  const early = new Date(2026, 4, 1, 12, 48, 0);
  assert.equal(findDuePrayerReminder(SAMPLE_TIMINGS, prefs, early, new Set()), null);
});

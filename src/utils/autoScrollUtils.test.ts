import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AUTO_SCROLL_PREFS,
  DEFAULT_MINUTES_PER_JUZ,
  clampJuzNumber,
  clampMinutesPerJuz,
  clampPageNumber,
  clampScrollSpeedPx,
  findJuzForPage,
  formatMinutesPerJuz,
  minutesPerJuzToSpeedPx,
  sanitizeAutoScrollPrefs,
  speedPxToMinutesPerJuz,
} from './autoScrollUtils.ts';

test('DEFAULT_MINUTES_PER_JUZ is 6 minutes with calibrated baseline speed', () => {
  assert.equal(DEFAULT_MINUTES_PER_JUZ, 6);
  assert.equal(DEFAULT_AUTO_SCROLL_PREFS.minutesPerJuz, 6);
  assert.equal(minutesPerJuzToSpeedPx(6), 50);
  assert.equal(formatMinutesPerJuz(6), '6 min / Juz');
  assert.equal(formatMinutesPerJuz(4.5), '4 min 30 / Juz');
});

test('minutesPerJuzToSpeedPx and speedPxToMinutesPerJuz invert smoothly and clamp bounds', () => {
  assert.equal(minutesPerJuzToSpeedPx(3) > minutesPerJuzToSpeedPx(6), true);
  assert.equal(minutesPerJuzToSpeedPx(12) < minutesPerJuzToSpeedPx(6), true);
  assert.equal(speedPxToMinutesPerJuz(50), 6);
  assert.equal(clampScrollSpeedPx(999), 200);
  assert.equal(clampScrollSpeedPx(-5), 12);
  assert.equal(clampMinutesPerJuz(0), 1);
  assert.equal(clampMinutesPerJuz(120), 60);
});

test('findJuzForPage maps Madani pages accurately across all 30 Juz boundaries', () => {
  assert.equal(findJuzForPage(1), 1);
  assert.equal(findJuzForPage(21), 1);
  assert.equal(findJuzForPage(22), 2);
  assert.equal(findJuzForPage(582), 30);
  assert.equal(findJuzForPage(604), 30);
  assert.equal(clampJuzNumber(0), 1);
  assert.equal(clampJuzNumber(99), 30);
  assert.equal(clampPageNumber(-2), 1);
  assert.equal(clampPageNumber(999), 604);
});

test('sanitizeAutoScrollPrefs recovers cleanly from corrupted or partial input', () => {
  const safe = sanitizeAutoScrollPrefs({
    minutesPerJuz: Number.NaN,
    speedPxPerSec: 999,
    startJuz: 45,
    startPage: -10,
    syncWithAudio: false,
  });
  assert.equal(safe.minutesPerJuz, 6);
  assert.equal(safe.speedPxPerSec, 200);
  assert.equal(safe.startJuz, 30);
  assert.equal(safe.startPage, 1);
  assert.equal(safe.syncWithAudio, false);
  assert.equal(safe.autoAdvance, true);
});

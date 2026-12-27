import { JUZ_STARTS } from './juzData';

export const DEFAULT_MINUTES_PER_JUZ = 6;
export const MIN_MINUTES_PER_JUZ = 1;
export const MAX_MINUTES_PER_JUZ = 60;

/**
 * Calibrated visual height of one Juz in stacked reading mode (~20 Madani pages * ~900 px).
 * Used as the baseline when no exact container height is supplied.
 */
export const BASELINE_JUZ_HEIGHT_PX = 18000;

export const AUTO_SCROLL_MIN_SPEED = 12;
export const AUTO_SCROLL_MAX_SPEED = 200;
export const AUTO_SCROLL_STEP_SPEED = 10;

export interface AutoScrollPrefs {
  minutesPerJuz: number;
  speedPxPerSec: number;
  syncWithAudio: boolean;
  autoAdvance: boolean;
  startJuz: number;
  startPage: number;
}

export const DEFAULT_AUTO_SCROLL_PREFS: AutoScrollPrefs = {
  minutesPerJuz: DEFAULT_MINUTES_PER_JUZ,
  speedPxPerSec: 50, // 18000 px / (6 * 60 s) = 50 px/s
  syncWithAudio: true,
  autoAdvance: true,
  startJuz: 1,
  startPage: 1,
};

export function clampScrollSpeedPx(speed: number): number {
  if (!Number.isFinite(speed)) return DEFAULT_AUTO_SCROLL_PREFS.speedPxPerSec;
  return Math.max(AUTO_SCROLL_MIN_SPEED, Math.min(AUTO_SCROLL_MAX_SPEED, Math.round(speed)));
}

export function clampMinutesPerJuz(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_MINUTES_PER_JUZ;
  return Math.max(MIN_MINUTES_PER_JUZ, Math.min(MAX_MINUTES_PER_JUZ, Math.round(minutes * 2) / 2));
}

export function clampJuzNumber(juz: number): number {
  if (!Number.isFinite(juz)) return 1;
  return Math.max(1, Math.min(30, Math.round(juz)));
}

export function clampPageNumber(page: number): number {
  if (!Number.isFinite(page)) return 1;
  return Math.max(1, Math.min(604, Math.round(page)));
}

export function minutesPerJuzToSpeedPx(
  minutesPerJuz: number,
  estimatedJuzHeightPx = BASELINE_JUZ_HEIGHT_PX,
): number {
  const safeMin = clampMinutesPerJuz(minutesPerJuz);
  const safeHeight =
    Number.isFinite(estimatedJuzHeightPx) && estimatedJuzHeightPx > 1000
      ? estimatedJuzHeightPx
      : BASELINE_JUZ_HEIGHT_PX;
  return clampScrollSpeedPx(safeHeight / (safeMin * 60));
}

export function speedPxToMinutesPerJuz(
  speedPxPerSec: number,
  estimatedJuzHeightPx = BASELINE_JUZ_HEIGHT_PX,
): number {
  const safeSpeed = clampScrollSpeedPx(speedPxPerSec);
  const safeHeight =
    Number.isFinite(estimatedJuzHeightPx) && estimatedJuzHeightPx > 1000
      ? estimatedJuzHeightPx
      : BASELINE_JUZ_HEIGHT_PX;
  const minutes = safeHeight / (safeSpeed * 60);
  return clampMinutesPerJuz(minutes);
}

/**
 * Finds the Juz (1..30) containing a given Madani Mushaf page (1..604).
 */
export function findJuzForPage(pageNumber: number): number {
  const safePage = clampPageNumber(pageNumber);
  let matched = 1;
  for (const j of JUZ_STARTS) {
    if (safePage >= j.pageNumber) {
      matched = j.juz;
    } else {
      break;
    }
  }
  return matched;
}

export function formatMinutesPerJuz(minutes: number): string {
  const safe = clampMinutesPerJuz(minutes);
  const whole = Math.floor(safe);
  const half = safe - whole >= 0.5;
  return half ? `${whole} min 30 / Juz` : `${whole} min / Juz`;
}

export const AUTO_SCROLL_PREFS_STORAGE_KEY = 'moibako_autoscroll_prefs_v1';

export function sanitizeAutoScrollPrefs(raw: Partial<AutoScrollPrefs> | null | undefined): AutoScrollPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AUTO_SCROLL_PREFS };
  const minutesPerJuz = clampMinutesPerJuz(
    typeof raw.minutesPerJuz === 'number' ? raw.minutesPerJuz : DEFAULT_MINUTES_PER_JUZ,
  );
  const speedPxPerSec =
    typeof raw.speedPxPerSec === 'number'
      ? clampScrollSpeedPx(raw.speedPxPerSec)
      : minutesPerJuzToSpeedPx(minutesPerJuz);
  return {
    minutesPerJuz,
    speedPxPerSec,
    syncWithAudio: typeof raw.syncWithAudio === 'boolean' ? raw.syncWithAudio : true,
    autoAdvance: typeof raw.autoAdvance === 'boolean' ? raw.autoAdvance : true,
    startJuz: clampJuzNumber(typeof raw.startJuz === 'number' ? raw.startJuz : 1),
    startPage: clampPageNumber(typeof raw.startPage === 'number' ? raw.startPage : 1),
  };
}

export function loadAutoScrollPrefs(): AutoScrollPrefs {
  try {
    const raw = localStorage.getItem(AUTO_SCROLL_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUTO_SCROLL_PREFS };
    return sanitizeAutoScrollPrefs(JSON.parse(raw) as Partial<AutoScrollPrefs>);
  } catch {
    return { ...DEFAULT_AUTO_SCROLL_PREFS };
  }
}

export function saveAutoScrollPrefs(prefs: AutoScrollPrefs): void {
  try {
    localStorage.setItem(AUTO_SCROLL_PREFS_STORAGE_KEY, JSON.stringify(sanitizeAutoScrollPrefs(prefs)));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

import type { MemorizationProgressItem, MemorizationStatus } from '../types';

export function buildMemorizationId(surahNumber: number, startAyah: number, endAyah: number): string {
  return `mem_${surahNumber}_${startAyah}_${endAyah}`;
}

export function normalizeAyahRange(
  startAyah: number,
  endAyah: number,
  maxAyahs: number,
): { startAyah: number; endAyah: number } {
  const safeMax = Math.max(1, Math.min(286, Math.floor(maxAyahs) || 1));
  const s = Math.max(1, Math.min(safeMax, Math.floor(startAyah) || 1));
  const e = Math.max(s, Math.min(safeMax, Math.floor(endAyah) || s));
  return { startAyah: s, endAyah: e };
}

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysDateKey(days: number, from: Date = new Date()): string {
  const copy = new Date(from.getTime());
  copy.setDate(copy.getDate() + days);
  return toDateKey(copy);
}

/**
 * Simple spaced-repetition review interval based on memorization status.
 */
export function computeNextReviewDate(status: MemorizationStatus, now: Date = new Date()): string {
  switch (status) {
    case 'learned':
      return addDaysDateKey(7, now);
    case 'review':
      return addDaysDateKey(1, now);
    case 'learning':
      return addDaysDateKey(2, now);
    case 'not_started':
    default:
      return toDateKey(now);
  }
}

export interface MemorizationStats {
  totalSegments: number;
  learnedSegments: number;
  reviewSegments: number;
  learningSegments: number;
  totalAyahsLearned: number;
  totalAyahsTracked: number;
  dueForReviewCount: number;
  totalRepetitions: number;
  completionPercent: number;
}

export function computeMemorizationStats(
  items: MemorizationProgressItem[],
  todayKey: string = toDateKey(),
): MemorizationStats {
  let learnedSegments = 0;
  let reviewSegments = 0;
  let learningSegments = 0;
  let totalAyahsLearned = 0;
  let totalAyahsTracked = 0;
  let dueForReviewCount = 0;
  let totalRepetitions = 0;

  for (const item of items) {
    const count = Math.max(1, item.endAyah - item.startAyah + 1);
    totalAyahsTracked += count;
    totalRepetitions += Math.max(0, item.repetitions || 0);

    if (item.status === 'learned') {
      learnedSegments += 1;
      totalAyahsLearned += count;
    } else if (item.status === 'review') {
      reviewSegments += 1;
    } else if (item.status === 'learning') {
      learningSegments += 1;
    }

    if (
      (item.status === 'review' || item.status === 'learned' || item.status === 'learning') &&
      item.nextReviewDate &&
      item.nextReviewDate <= todayKey
    ) {
      dueForReviewCount += 1;
    }
  }

  const completionPercent =
    totalAyahsTracked > 0 ? Math.round((totalAyahsLearned / totalAyahsTracked) * 100) : 0;

  return {
    totalSegments: items.length,
    learnedSegments,
    reviewSegments,
    learningSegments,
    totalAyahsLearned,
    totalAyahsTracked,
    dueForReviewCount,
    totalRepetitions,
    completionPercent,
  };
}

export function getStatusLabel(status: MemorizationStatus): string {
  switch (status) {
    case 'learned':
      return 'Appris';
    case 'review':
      return 'À revoir';
    case 'learning':
      return 'En cours';
    case 'not_started':
    default:
      return 'Non commencé';
  }
}

export function isDueForReview(item: MemorizationProgressItem, todayKey: string = toDateKey()): boolean {
  if (item.status === 'not_started') return false;
  return Boolean(item.nextReviewDate && item.nextReviewDate <= todayKey);
}

export type MemoryHideLevel = 'visible' | 'partial' | 'hidden';

export interface MaskedWordToken {
  word: string;
  masked: boolean;
}

/**
 * Display-only progressive hiding of Arabic words for memorization practice.
 * Never mutates the underlying Quran text.
 */
export function buildMaskedArabicTokens(
  arabicText: string,
  level: MemoryHideLevel,
): MaskedWordToken[] {
  const words = arabicText.trim().split(/\s+/).filter(Boolean);
  if (level === 'visible') {
    return words.map((word) => ({ word, masked: false }));
  }
  if (level === 'hidden') {
    return words.map((word) => ({ word, masked: true }));
  }
  // Partial mode: keep the first word visible as a cue, hide every second word afterwards
  return words.map((word, idx) => ({
    word,
    masked: idx > 0 && idx % 2 === 1,
  }));
}

export const TOTAL_QURAN_VERSES = 6236;

export interface DetailedMemorizationSummary {
  learnedAyahsUnique: number;
  quranPercent: number;
  startedSurahsCount: number;
  completedSurahsCount: number;
  startedSurahNumbers: number[];
  completedSurahNumbers: number[];
}

export function computeDetailedMemorizationSummary(
  items: MemorizationProgressItem[],
  surahCatalog: Array<{ number: number; numberOfAyahs: number }>,
): DetailedMemorizationSummary {
  const learnedMap = new Map<number, Set<number>>();
  const startedSet = new Set<number>();

  for (const item of items) {
    if (item.status === 'not_started') continue;
    startedSet.add(item.surahNumber);
    if (item.status === 'learned') {
      let set = learnedMap.get(item.surahNumber);
      if (!set) {
        set = new Set<number>();
        learnedMap.set(item.surahNumber, set);
      }
      const start = Math.max(1, item.startAyah);
      const end = Math.max(start, item.endAyah);
      for (let a = start; a <= end; a += 1) {
        set.add(a);
      }
    }
  }

  let learnedAyahsUnique = 0;
  for (const set of learnedMap.values()) {
    learnedAyahsUnique += set.size;
  }

  const completedSurahNumbers: number[] = [];
  for (const s of surahCatalog) {
    const learnedCount = learnedMap.get(s.number)?.size ?? 0;
    if (s.numberOfAyahs > 0 && learnedCount >= s.numberOfAyahs) {
      completedSurahNumbers.push(s.number);
    }
  }

  const quranPercent = Math.min(
    100,
    Math.round((learnedAyahsUnique / TOTAL_QURAN_VERSES) * 1000) / 10,
  );

  return {
    learnedAyahsUnique,
    quranPercent,
    startedSurahsCount: startedSet.size,
    completedSurahsCount: completedSurahNumbers.length,
    startedSurahNumbers: Array.from(startedSet).sort((a, b) => a - b),
    completedSurahNumbers: completedSurahNumbers.sort((a, b) => a - b),
  };
}

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMaskedArabicTokens,
  buildMemorizationId,
  computeDetailedMemorizationSummary,
  computeMemorizationStats,
  computeNextReviewDate,
  formatRecordingDuration,
  isDueForReview,
  normalizeAyahRange,
  toDateKey,
} from './memorizationUtils';
import type { MemorizationProgressItem } from '../types';

test('normalizeAyahRange clamps bounds and enforces end >= start', () => {
  assert.deepEqual(normalizeAyahRange(0, 200, 7), { startAyah: 1, endAyah: 7 });
  assert.deepEqual(normalizeAyahRange(5, 2, 10), { startAyah: 5, endAyah: 5 });
  assert.deepEqual(normalizeAyahRange(2, 6, 10), { startAyah: 2, endAyah: 6 });
});

test('buildMemorizationId builds valid Firestore-safe IDs', () => {
  const id = buildMemorizationId(112, 1, 4);
  assert.equal(id, 'mem_112_1_4');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
});

test('computeNextReviewDate spaces intervals by status', () => {
  const base = new Date(2026, 0, 10); // 2026-01-10
  assert.equal(computeNextReviewDate('not_started', base), '2026-01-10');
  assert.equal(computeNextReviewDate('review', base), '2026-01-11');
  assert.equal(computeNextReviewDate('learning', base), '2026-01-12');
  assert.equal(computeNextReviewDate('learned', base), '2026-01-17');
});

test('computeMemorizationStats aggregates ayahs, reps, and due reviews', () => {
  const today = toDateKey(new Date(2026, 0, 15));
  const items: MemorizationProgressItem[] = [
    {
      id: 'mem_112_1_4',
      surahNumber: 112,
      surahName: 'Al-Ikhlas',
      startAyah: 1,
      endAyah: 4,
      status: 'learned',
      repetitions: 10,
      goalReps: 10,
      nextReviewDate: '2026-01-20',
      note: '',
      updatedAt: '2026-01-13T10:00:00.000Z',
    },
    {
      id: 'mem_113_1_5',
      surahNumber: 113,
      surahName: 'Al-Falaq',
      startAyah: 1,
      endAyah: 5,
      status: 'review',
      repetitions: 4,
      goalReps: 10,
      nextReviewDate: '2026-01-14',
      note: '',
      updatedAt: '2026-01-13T10:00:00.000Z',
    },
    {
      id: 'mem_114_1_1',
      surahNumber: 114,
      surahName: 'An-Nas',
      startAyah: 1,
      endAyah: 1,
      status: 'learning',
      repetitions: 2,
      goalReps: 5,
      nextReviewDate: '2026-01-15',
      note: '',
      updatedAt: '2026-01-15T10:00:00.000Z',
    },
  ];

  const stats = computeMemorizationStats(items, today);
  assert.equal(stats.totalSegments, 3);
  assert.equal(stats.learnedSegments, 1);
  assert.equal(stats.reviewSegments, 1);
  assert.equal(stats.learningSegments, 1);
  assert.equal(stats.totalAyahsLearned, 4);
  assert.equal(stats.totalAyahsTracked, 10);
  assert.equal(stats.completionPercent, 40);
  assert.equal(stats.totalRepetitions, 16);
  assert.equal(stats.dueForReviewCount, 2);
  assert.equal(isDueForReview(items[0], today), false);
  assert.equal(isDueForReview(items[1], today), true);
  assert.equal(isDueForReview(items[2], today), true);
});

test('buildMaskedArabicTokens preserves every word verbatim across visibility levels', () => {
  const ayah = 'قُلْ هُوَ اللَّهُ أَحَدٌ';
  const visible = buildMaskedArabicTokens(ayah, 'visible');
  assert.equal(visible.length, 4);
  assert.equal(visible.every((t) => !t.masked), true);

  const partial = buildMaskedArabicTokens(ayah, 'partial');
  assert.equal(partial[0].masked, false);
  assert.equal(partial[1].masked, true);
  assert.equal(partial[2].masked, false);
  assert.equal(partial[3].masked, true);
  assert.equal(partial.map((t) => t.word).join(' '), ayah);

  const hidden = buildMaskedArabicTokens(ayah, 'hidden');
  assert.equal(hidden.every((t) => t.masked), true);
  assert.equal(hidden.map((t) => t.word).join(' '), ayah);
});

test('computeDetailedMemorizationSummary tracks unique learned verses, started and completed surahs', () => {
  const items: MemorizationProgressItem[] = [
    {
      id: 'mem_112_1_4',
      surahNumber: 112,
      surahName: 'Al-Ikhlas',
      startAyah: 1,
      endAyah: 4,
      status: 'learned',
      repetitions: 5,
      goalReps: 10,
      nextReviewDate: '2026-01-20',
      note: '',
      updatedAt: '2026-01-13T10:00:00.000Z',
    },
    {
      id: 'mem_112_1_2',
      surahNumber: 112,
      surahName: 'Al-Ikhlas',
      startAyah: 1,
      endAyah: 2,
      status: 'learned',
      repetitions: 3,
      goalReps: 5,
      nextReviewDate: '2026-01-20',
      note: '',
      updatedAt: '2026-01-14T10:00:00.000Z',
    },
    {
      id: 'mem_113_1_2',
      surahNumber: 113,
      surahName: 'Al-Falaq',
      startAyah: 1,
      endAyah: 2,
      status: 'learning',
      repetitions: 2,
      goalReps: 5,
      nextReviewDate: '2026-01-15',
      note: '',
      updatedAt: '2026-01-15T10:00:00.000Z',
    },
  ];
  const summary = computeDetailedMemorizationSummary(items, [
    { number: 112, numberOfAyahs: 4 },
    { number: 113, numberOfAyahs: 5 },
  ]);
  assert.equal(summary.learnedAyahsUnique, 4);
  assert.equal(summary.startedSurahsCount, 2);
  assert.equal(summary.completedSurahsCount, 1);
  assert.deepEqual(summary.completedSurahNumbers, [112]);
  assert.equal(formatRecordingDuration(65), '01:05');
  assert.equal(formatRecordingDuration(-3), '00:00');
});


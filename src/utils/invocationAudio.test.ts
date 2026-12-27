import test from 'node:test';
import assert from 'node:assert/strict';
import { VERIFIED_INVOCATIONS } from '../data/authenticContent';
import {
  buildInvocationAudioSegments,
  buildInvocationOfflineKey,
  computeMultiSegmentProgress,
  formatRemainingTime,
  formatTimeMMSS,
  getAvailableRecitersForInvocation,
  getInvocationAudioSpec,
  getNextInvocationIndex,
  INVOCATION_RECITERS,
  resolvePreferredReciterForInvocation,
} from './invocationAudio';

test('every verified invocation and doua has a mapped real HTTPS audio source', () => {
  assert.ok(VERIFIED_INVOCATIONS.length >= 17);
  for (const item of VERIFIED_INVOCATIONS) {
    const spec = getInvocationAudioSpec(item.id);
    assert.ok(spec, `Missing audio spec for ${item.id}`);
    const reciters = getAvailableRecitersForInvocation(item.id);
    assert.ok(reciters.length >= 1, `No reciter available for ${item.id}`);

    for (const r of reciters) {
      const resolved = buildInvocationAudioSegments(item.id, r.id);
      assert.ok(resolved, `Could not resolve audio for ${item.id} with ${r.id}`);
      assert.ok(resolved.segments.length >= 1);
      for (const seg of resolved.segments) {
        assert.match(seg.url, /^https:\/\/(www\.hisnmuslim\.com\/audio\/ar\/\d+\.mp3|everyayah\.com\/data\/[^/]+\/\d{6}\.mp3)$/);
      }
    }
  }
});

test('Quranic douas expose multiple distinct reciters and fall back cleanly for Hisn-only invocations', () => {
  const quranReciters = getAvailableRecitersForInvocation('inv-rabbana-dunya');
  assert.ok(quranReciters.length >= 9);
  assert.equal(
    resolvePreferredReciterForInvocation('inv-rabbana-dunya', 'husary')?.id,
    'husary',
  );

  // Hybrid travel invocation exposes both Quran reciters (43:13-14) and Hisn al-Muslim full dua (#207)
  const voyageReciters = getAvailableRecitersForInvocation('inv-voyage');
  assert.ok(voyageReciters.some((r) => r.id === 'alafasy'));
  assert.ok(voyageReciters.some((r) => r.id === 'hisn_durayhim'));

  const voyageQuran = buildInvocationAudioSegments('inv-voyage', 'alafasy');
  assert.equal(voyageQuran?.segments.length, 2);
  assert.ok(voyageQuran?.segments[0].url.endsWith('/043013.mp3'));
  assert.ok(voyageQuran?.segments[1].url.endsWith('/043014.mp3'));

  const voyageHisn = buildInvocationAudioSegments('inv-voyage', 'hisn_durayhim');
  assert.equal(voyageHisn?.segments.length, 1);
  assert.equal(voyageHisn?.segments[0].url, 'https://www.hisnmuslim.com/audio/ar/207.mp3');

  // Hadith-only invocation falls back to Hamad Al-Durayhim instead of faking voices
  const istighfarReciters = getAvailableRecitersForInvocation('inv-sayyid-istighfar');
  assert.equal(istighfarReciters.length, 1);
  assert.equal(istighfarReciters[0].id, 'hisn_durayhim');
  assert.equal(
    resolvePreferredReciterForInvocation('inv-sayyid-istighfar', 'sudais')?.id,
    'hisn_durayhim',
  );
});

test('all reciter IDs are unique', () => {
  const ids = INVOCATION_RECITERS.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('time formatting and remaining time calculations handle edge cases', () => {
  assert.equal(formatTimeMMSS(0), '0:00');
  assert.equal(formatTimeMMSS(65.9), '1:05');
  assert.equal(formatTimeMMSS(-5), '0:00');
  assert.equal(formatTimeMMSS(Number.NaN), '0:00');

  assert.equal(formatRemainingTime(10, 45), '-0:35');
  assert.equal(formatRemainingTime(45, 45), '-0:00');
  assert.equal(formatRemainingTime(50, 45), '-0:00');
  assert.equal(formatRemainingTime(5, 0), '--:--');
});

test('multi-segment progress computes elapsed, total, remaining, and percent accurately', () => {
  const single = computeMultiSegmentProgress(0, 12, 30, [30], 1);
  assert.equal(single.elapsed, 12);
  assert.equal(single.total, 30);
  assert.equal(single.remaining, 18);
  assert.equal(single.percent, 40);

  const seg2 = computeMultiSegmentProgress(1, 4, 10, [20, 10], 2);
  assert.equal(seg2.elapsed, 24);
  assert.equal(seg2.total, 30);
  assert.equal(seg2.remaining, 6);
  assert.equal(seg2.percent, 80);
});

test('next/previous navigation respects boundaries and wrap mode', () => {
  assert.equal(getNextInvocationIndex(0, 5, 1, false), 1);
  assert.equal(getNextInvocationIndex(4, 5, 1, false), -1);
  assert.equal(getNextInvocationIndex(4, 5, 1, true), 0);
  assert.equal(getNextInvocationIndex(0, 5, -1, false), -1);
  assert.equal(getNextInvocationIndex(0, 5, -1, true), 4);
  assert.equal(getNextInvocationIndex(0, 0, 1, true), -1);
});

test('offline key is stable and collision-resistant', () => {
  assert.equal(
    buildInvocationOfflineKey('inv-sayyid-istighfar', 'hisn_durayhim'),
    'inv-sayyid-istighfar__hisn_durayhim',
  );
});

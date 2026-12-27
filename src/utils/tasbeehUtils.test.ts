import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomTasbeehId,
  computeGoalPercent,
  computeTodayTasbeehTotal,
  createInitialTasbeehCounters,
  sanitizeTargetCount,
  validateCustomTasbeehInput,
} from './tasbeehUtils';

test('createInitialTasbeehCounters includes all 5 required authentic formulas', () => {
  const list = createInitialTasbeehCounters('2026-01-01T00:00:00.000Z');
  const labels = list.map((c) => c.label);
  assert.deepEqual(labels, [
    'SubhanAllah',
    'Alhamdulillah',
    'Allahu Akbar',
    'Astaghfirullah',
    'La ilaha illa Allah',
  ]);
  assert.equal(list[0].targetCount, 33);
  assert.equal(list[2].targetCount, 34);
  assert.equal(list[3].targetCount, 100);
});

test('validateCustomTasbeehInput rejects empty/oversized inputs', () => {
  assert.equal(validateCustomTasbeehInput({ label: 'a', targetCount: 33 }).ok, false);
  assert.equal(validateCustomTasbeehInput({ label: 'Salawat', targetCount: 0 }).ok, false);
  assert.equal(validateCustomTasbeehInput({ label: 'Salawat', targetCount: 100 }).ok, true);
});

test('buildCustomTasbeehId creates Firestore-safe IDs', () => {
  const id = buildCustomTasbeehId('Salat ala an-Nabi !', 123456);
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
  assert.ok(id.endsWith('_123456'));
});

test('sanitizeTargetCount & computeGoalPercent clamp safely', () => {
  assert.equal(sanitizeTargetCount(-5), 1);
  assert.equal(sanitizeTargetCount(33.7), 34);
  assert.equal(computeGoalPercent(11, 33), 33);
  assert.equal(computeGoalPercent(50, 33), 100);
});

test('computeTodayTasbeehTotal sums only matching date sessions', () => {
  const total = computeTodayTasbeehTotal(
    [
      { id: '1', counterId: 'c1', label: 'SubhanAllah', count: 33, targetCount: 33, completedAt: '2026-05-01T08:00:00.000Z' },
      { id: '2', counterId: 'c2', label: 'Alhamdulillah', count: 33, targetCount: 33, completedAt: '2026-05-01T12:00:00.000Z' },
      { id: '3', counterId: 'c1', label: 'SubhanAllah', count: 33, targetCount: 33, completedAt: '2026-04-30T23:00:00.000Z' },
    ],
    '2026-05-01',
  );
  assert.equal(total, 66);
});

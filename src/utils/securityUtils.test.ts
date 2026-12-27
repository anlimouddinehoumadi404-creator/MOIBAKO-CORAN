import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SlidingWindowRateLimiter,
  appendBoundedLocalEvents,
  computeSecurityScore,
  detectSecurityAnomalies,
  isSafeHttpsOrEmpty,
  isValidSecurityDocId,
  sanitizeAuditText,
  sanitizeGeoQuery,
  type SecurityEventRecord,
} from './securityUtils.ts';

function makeEvent(overrides: Partial<SecurityEventRecord> = {}): SecurityEventRecord {
  return {
    id: overrides.id ?? 'ev_1',
    eventType: overrides.eventType ?? 'auth_signin',
    severity: overrides.severity ?? 'info',
    userId: overrides.userId ?? 'user_abc',
    actorEmail: overrides.actorEmail ?? 'user@example.com',
    target: overrides.target ?? 'auth',
    detail: overrides.detail ?? 'Connexion réussie',
    createdAt: overrides.createdAt ?? new Date('2026-12-27T10:00:00.000Z').toISOString(),
    source: overrides.source ?? 'local',
  };
}

test('sanitizeAuditText strips control characters and clamps length', () => {
  const dirty = 'Admin\u0000\u0007\n  a\tpublié   un cours  ';
  assert.equal(sanitizeAuditText(dirty, 50), 'Admin a publié un cours');
  assert.equal(sanitizeAuditText('x'.repeat(800), 100).length, 100);
  assert.equal(sanitizeAuditText(null, 50), '');
});

test('sanitizeGeoQuery removes angle brackets and control chars', () => {
  assert.equal(sanitizeGeoQuery('<script>Paris\u0000</script>'), 'scriptParis/script');
  assert.equal(sanitizeGeoQuery('   Mamoudzou   Mayotte  '), 'Mamoudzou Mayotte');
});

test('isSafeHttpsOrEmpty accepts empty and https URLs and rejects unsafe schemes', () => {
  assert.equal(isSafeHttpsOrEmpty(''), true);
  assert.equal(isSafeHttpsOrEmpty('https://moibako-coran.app/release.apk'), true);
  assert.equal(isSafeHttpsOrEmpty('http://insecure.example.com/a.apk'), false);
  assert.equal(isSafeHttpsOrEmpty('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsOrEmpty('data:text/html,<script>alert(1)</script>'), false);
});

test('isValidSecurityDocId enforces strict ID pattern and max length', () => {
  assert.equal(isValidSecurityDocId('sec_12345_abcd'), true);
  assert.equal(isValidSecurityDocId(''), false);
  assert.equal(isValidSecurityDocId('bad id with spaces'), false);
  assert.equal(isValidSecurityDocId('a/b'), false);
  assert.equal(isValidSecurityDocId('a'.repeat(129)), false);
});

test('SlidingWindowRateLimiter allows within quota, blocks excess with retryAfter, and resets after window', () => {
  const limiter = new SlidingWindowRateLimiter(3, 10_000, 100);
  const t0 = 1_000_000;

  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 1000).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 2000).allowed, true);

  const blocked = limiter.check('1.2.3.4', t0 + 3000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterSeconds, 7);

  // Separate IP is unaffected
  assert.equal(limiter.check('5.6.7.8', t0 + 3000).allowed, true);

  // After window elapses, original IP is allowed again
  const recovered = limiter.check('1.2.3.4', t0 + 11_000);
  assert.equal(recovered.allowed, true);
});

test('appendBoundedLocalEvents deduplicates and enforces ring-buffer bound', () => {
  const list = [
    makeEvent({ id: 'ev_3' }),
    makeEvent({ id: 'ev_2' }),
    makeEvent({ id: 'ev_1' }),
  ];
  const updated = appendBoundedLocalEvents(list, makeEvent({ id: 'ev_4' }), 3);
  assert.deepEqual(updated.map((e) => e.id), ['ev_4', 'ev_3', 'ev_2']);
});

test('computeSecurityScore classifies levels accurately', () => {
  const high = computeSecurityScore([
    { id: '1', label: 'A', passed: true, weight: 50, note: '' },
    { id: '2', label: 'B', passed: true, weight: 40, note: '' },
    { id: '3', label: 'C', passed: false, weight: 10, note: '' },
  ]);
  assert.equal(high.percent, 90);
  assert.equal(high.level, 'Élevé');

  const medium = computeSecurityScore([
    { id: '1', label: 'A', passed: true, weight: 70, note: '' },
    { id: '2', label: 'B', passed: false, weight: 30, note: '' },
  ]);
  assert.equal(medium.percent, 70);
  assert.equal(medium.level, 'Satisfaisant');

  const low = computeSecurityScore([
    { id: '1', label: 'A', passed: false, weight: 100, note: '' },
  ]);
  assert.equal(low.percent, 0);
  assert.equal(low.level, 'À renforcer');
});

test('detectSecurityAnomalies flags repeated denied accesses and deletion bursts', () => {
  const now = Date.parse('2026-12-27T10:30:00.000Z');
  const events: SecurityEventRecord[] = [
    makeEvent({ id: 'd1', eventType: 'access_denied', severity: 'warning', createdAt: '2026-12-27T10:29:00.000Z' }),
    makeEvent({ id: 'd2', eventType: 'access_denied', severity: 'warning', createdAt: '2026-12-27T10:28:00.000Z' }),
    makeEvent({ id: 'd3', eventType: 'access_denied', severity: 'warning', createdAt: '2026-12-27T10:27:00.000Z' }),
    ...Array.from({ length: 5 }, (_, i) =>
      makeEvent({
        id: `del_${i}`,
        eventType: 'admin_delete',
        severity: 'warning',
        createdAt: `2026-12-27T10:0${i}:00.000Z`,
      }),
    ),
  ];

  const anomalies = detectSecurityAnomalies(events, now);
  assert.equal(anomalies.some((a) => a.id === 'anomaly_denied_burst' && a.severity === 'critical'), true);
  assert.equal(anomalies.some((a) => a.id === 'anomaly_delete_burst'), true);
});

export type SecurityEventType =
  | 'auth_signin'
  | 'auth_signout'
  | 'access_denied'
  | 'admin_create'
  | 'admin_delete'
  | 'admin_update'
  | 'backup_export'
  | 'security_alert';

export type SecuritySeverity = 'info' | 'warning' | 'critical';

export interface SecurityEventRecord {
  id: string;
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  userId: string;
  actorEmail: string;
  target: string;
  detail: string;
  createdAt: string;
  source: 'cloud' | 'local';
}

export interface SecurityCheckItem {
  id: string;
  label: string;
  passed: boolean;
  weight: number;
  note: string;
}

export interface SecurityScoreResult {
  score: number;
  maxScore: number;
  percent: number;
  level: 'Élevé' | 'Satisfaisant' | 'À renforcer';
}

export interface SecurityAnomaly {
  id: string;
  severity: SecuritySeverity;
  title: string;
  detail: string;
  count: number;
}

export const SECURITY_EVENT_TYPES: readonly SecurityEventType[] = [
  'auth_signin',
  'auth_signout',
  'access_denied',
  'admin_create',
  'admin_delete',
  'admin_update',
  'backup_export',
  'security_alert',
] as const;

export const SECURITY_SEVERITIES: readonly SecuritySeverity[] = [
  'info',
  'warning',
  'critical',
] as const;

export const ADMIN_ONLY_EVENT_TYPES: readonly SecurityEventType[] = [
  'admin_create',
  'admin_delete',
  'admin_update',
] as const;

export const MAX_LOCAL_SECURITY_EVENTS = 100;

export function stripControlChars(input: string, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += input[i];
    } else if (code === 0x09 || code === 0x0a || code === 0x0d) {
      out += ' ';
    }
    if (out.length >= maxLen) break;
  }
  return out;
}

export function sanitizeAuditText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return stripControlChars(input, maxLen * 2)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeGeoQuery(input: unknown, maxLen = 120): string {
  if (typeof input !== 'string') return '';
  return stripControlChars(input, maxLen * 2)
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isSafeHttpsOrEmpty(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidSecurityEventType(val: string): val is SecurityEventType {
  return (SECURITY_EVENT_TYPES as readonly string[]).includes(val);
}

export function isValidSecuritySeverity(val: string): val is SecuritySeverity {
  return (SECURITY_SEVERITIES as readonly string[]).includes(val);
}

export function isValidSecurityDocId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function appendBoundedLocalEvents(
  existing: SecurityEventRecord[],
  next: SecurityEventRecord,
  maxItems = MAX_LOCAL_SECURITY_EVENTS,
): SecurityEventRecord[] {
  const safeMax = Math.max(1, Math.min(500, Math.floor(maxItems)));
  const merged = [next, ...existing.filter((item) => item.id !== next.id)];
  return merged.slice(0, safeMax);
}

export function computeSecurityScore(checks: SecurityCheckItem[]): SecurityScoreResult {
  const maxScore = checks.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  if (maxScore === 0) {
    return { score: 0, maxScore: 0, percent: 0, level: 'À renforcer' };
  }
  const score = checks.reduce((sum, item) => sum + (item.passed ? Math.max(0, item.weight) : 0), 0);
  const percent = Math.round((score / maxScore) * 100);
  const level: SecurityScoreResult['level'] =
    percent >= 85 ? 'Élevé' : percent >= 65 ? 'Satisfaisant' : 'À renforcer';
  return { score, maxScore, percent, level };
}

export function detectSecurityAnomalies(
  events: SecurityEventRecord[],
  nowMs = Date.now(),
): SecurityAnomaly[] {
  const anomalies: SecurityAnomaly[] = [];
  const window15m = 15 * 60 * 1000;
  const window60m = 60 * 60 * 1000;

  const recentEvents = events.filter((ev) => {
    const ts = Date.parse(ev.createdAt);
    return Number.isFinite(ts) && nowMs - ts <= window60m && nowMs - ts >= -60_000;
  });

  const denied15m = recentEvents.filter((ev) => {
    const ts = Date.parse(ev.createdAt);
    return ev.eventType === 'access_denied' && nowMs - ts <= window15m;
  });

  if (denied15m.length >= 3) {
    anomalies.push({
      id: 'anomaly_denied_burst',
      severity: 'critical',
      title: 'Tentatives répétées d’accès refusé',
      detail: `${denied15m.length} tentatives d’accès non autorisées détectées sur les 15 dernières minutes.`,
      count: denied15m.length,
    });
  } else if (denied15m.length > 0) {
    anomalies.push({
      id: 'anomaly_denied_single',
      severity: 'warning',
      title: 'Accès refusé récent',
      detail: `${denied15m.length} tentative(s) d’accès restreint enregistrée(s) récemment.`,
      count: denied15m.length,
    });
  }

  const criticalEvents = recentEvents.filter((ev) => ev.severity === 'critical');
  if (criticalEvents.length > 0 && denied15m.length < 3) {
    anomalies.push({
      id: 'anomaly_critical_event',
      severity: 'critical',
      title: 'Alerte critique enregistrée',
      detail: `${criticalEvents.length} événement(s) critique(s) dans la dernière heure.`,
      count: criticalEvents.length,
    });
  }

  const deletes60m = recentEvents.filter((ev) => ev.eventType === 'admin_delete');
  if (deletes60m.length >= 5) {
    anomalies.push({
      id: 'anomaly_delete_burst',
      severity: 'warning',
      title: 'Volume élevé de suppressions administrateur',
      detail: `${deletes60m.length} suppressions réalisées sur la dernière heure.`,
      count: deletes60m.length,
    });
  }

  return anomalies;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(maxRequests: number, windowMs: number, maxKeys = 500) {
    this.maxRequests = Math.max(1, Math.floor(maxRequests));
    this.windowMs = Math.max(1000, Math.floor(windowMs));
    this.maxKeys = Math.max(10, Math.floor(maxKeys));
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const safeKey = key.trim().slice(0, 128) || 'anonymous';
    const cutoff = nowMs - this.windowMs;
    const prev = this.buckets.get(safeKey) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - nowMs);
      this.buckets.set(safeKey, active);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    if (!this.buckets.has(safeKey) && this.buckets.size >= this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey) this.buckets.delete(oldestKey);
    }

    active.push(nowMs);
    this.buckets.set(safeKey, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }
}

import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  loadLastRead,
  loadLocalBookmarks,
  loadLocalFavorites,
  loadLocalLibraryPrefs,
  loadLocalPrefs,
  loadLocalQuizResults,
  loadLocalReadingHistory,
  loadDhikrCounts,
} from './offlineStore';
import {
  ADMIN_ONLY_EVENT_TYPES,
  appendBoundedLocalEvents,
  isValidSecurityDocId,
  sanitizeAuditText,
  type SecurityEventRecord,
  type SecurityEventType,
  type SecuritySeverity,
} from '../utils/securityUtils';

const LOCAL_EVENTS_KEY = 'moibako_local_security_events_v1';
const LAST_BACKUP_KEY = 'moibako_last_backup_iso_v1';

export function loadLocalSecurityEvents(): SecurityEventRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SecurityEventRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalSecurityEvents(events: SecurityEventRecord[]): void {
  try {
    localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function loadLastBackupAt(): string | null {
  try {
    const val = localStorage.getItem(LAST_BACKUP_KEY);
    return val && val.trim() ? val : null;
  } catch {
    return null;
  }
}

function saveLastBackupAt(iso: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, iso);
  } catch {
    // Ignore storage errors
  }
}

function makeLogId(eventType: SecurityEventType): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const candidate = `sec_${eventType}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return candidate.slice(0, 120);
}

export interface LogSecurityEventParams {
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  target: string;
  detail: string;
  isAdminActor?: boolean;
}

export async function logSecurityEvent(params: LogSecurityEventParams): Promise<void> {
  const currentUser = auth.currentUser;
  const safeTarget = sanitizeAuditText(params.target, 200) || 'app';
  const safeDetail = sanitizeAuditText(params.detail, 500) || params.eventType;
  const safeEmail = sanitizeAuditText(currentUser?.email ?? '', 160);
  const id = makeLogId(params.eventType);
  const createdAt = new Date().toISOString();

  const localRecord: SecurityEventRecord = {
    id,
    eventType: params.eventType,
    severity: params.severity,
    userId: currentUser?.uid ?? 'anonymous',
    actorEmail: safeEmail,
    target: safeTarget,
    detail: safeDetail,
    createdAt,
    source: 'local',
  };

  saveLocalSecurityEvents(appendBoundedLocalEvents(loadLocalSecurityEvents(), localRecord));

  // Only verified users may write to Firestore security_logs; admin event types require admin status
  if (!currentUser || !currentUser.emailVerified) return;
  if (!isValidSecurityDocId(id) || !isValidSecurityDocId(currentUser.uid)) return;
  if ((ADMIN_ONLY_EVENT_TYPES as readonly string[]).includes(params.eventType) && !params.isAdminActor) {
    return;
  }

  try {
    await setDoc(doc(db, 'security_logs', id), {
      eventType: params.eventType,
      severity: params.severity,
      userId: currentUser.uid,
      actorEmail: safeEmail,
      target: safeTarget,
      detail: safeDetail,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not break user flows if audit write is rejected or offline
  }
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function fetchSecurityLogs(maxItems = 100): Promise<SecurityEventRecord[]> {
  const bounded = Math.max(1, Math.min(100, Math.floor(maxItems)));
  const q = query(
    collection(db, 'security_logs'),
    orderBy('createdAt', 'desc'),
    limit(bounded),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      eventType: String(data.eventType ?? 'security_alert') as SecurityEventType,
      severity: String(data.severity ?? 'info') as SecuritySeverity,
      userId: String(data.userId ?? ''),
      actorEmail: String(data.actorEmail ?? ''),
      target: String(data.target ?? ''),
      detail: String(data.detail ?? ''),
      createdAt: timestampToIso(data.createdAt),
      source: 'cloud' as const,
    };
  });
}

export interface SecurityBackupSummary {
  exportedAt: string;
  favoritesCount: number;
  bookmarksCount: number;
  quizResultsCount: number;
  readingHistoryCount: number;
  localSecurityEventsCount: number;
  cloudSecurityEventsCount: number;
}

export function buildSecurityBackupPayload(cloudLogs: SecurityEventRecord[]): {
  payload: Record<string, unknown>;
  summary: SecurityBackupSummary;
} {
  const exportedAt = new Date().toISOString();
  const favorites = loadLocalFavorites();
  const prefs = loadLocalPrefs();
  const libraryPrefs = loadLocalLibraryPrefs();
  const bookmarks = loadLocalBookmarks();
  const quizResults = loadLocalQuizResults();
  const readingHistory = loadLocalReadingHistory();
  const lastRead = loadLastRead();
  const dhikrCounts = loadDhikrCounts();
  const localSecurityEvents = loadLocalSecurityEvents();

  const summary: SecurityBackupSummary = {
    exportedAt,
    favoritesCount: favorites.length,
    bookmarksCount: bookmarks.length,
    quizResultsCount: quizResults.length,
    readingHistoryCount: readingHistory.length,
    localSecurityEventsCount: localSecurityEvents.length,
    cloudSecurityEventsCount: cloudLogs.length,
  };

  return {
    summary,
    payload: {
      app: 'MOIBAKO CORAN',
      schemaVersion: 1,
      exportedAt,
      note: 'Sauvegarde locale des préférences, favoris, signets, progression et journaux de sécurité. Aucun mot de passe ni jeton privé n’est inclus.',
      summary,
      data: {
        prefs,
        libraryPrefs,
        lastRead,
        favorites,
        bookmarks,
        quizResults,
        readingHistory,
        dhikrCounts,
      },
      securityAudit: {
        cloudEvents: cloudLogs,
        localEvents: localSecurityEvents,
      },
    },
  };
}

export function downloadJsonBackup(payload: Record<string, unknown>): string {
  const exportedAt = typeof payload.exportedAt === 'string' ? payload.exportedAt : new Date().toISOString();
  const stamp = exportedAt.replace(/[:.]/g, '-').slice(0, 19);
  const filename = `moibako-coran-sauvegarde-${stamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  saveLastBackupAt(exportedAt);
  return filename;
}

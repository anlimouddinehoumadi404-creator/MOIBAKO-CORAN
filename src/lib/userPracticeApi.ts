import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  MemorizationProgressItem,
  TasbeehCounterItem,
  TasbeehSessionItem,
} from '../types';
import { createInitialTasbeehCounters, sanitizeTargetCount } from '../utils/tasbeehUtils';
import { sanitizeDocId } from '../utils/quizEngine';

const MEM_STORAGE_KEY = 'moibako_memorization_progress_v1';
const TASBEEH_COUNTERS_KEY = 'moibako_tasbeeh_counters_v1';
const TASBEEH_SESSIONS_KEY = 'moibako_tasbeeh_sessions_v1';

// ---- Local Storage Helpers (Offline-first) ----
export function loadLocalMemorization(): MemorizationProgressItem[] {
  try {
    const raw = localStorage.getItem(MEM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MemorizationProgressItem[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalMemorization(items: MemorizationProgressItem[]): void {
  try {
    localStorage.setItem(MEM_STORAGE_KEY, JSON.stringify(items.slice(0, 300)));
  } catch {
    // Ignore quota issues
  }
}

export function loadLocalTasbeehCounters(): TasbeehCounterItem[] {
  try {
    const raw = localStorage.getItem(TASBEEH_COUNTERS_KEY);
    if (!raw) return createInitialTasbeehCounters();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createInitialTasbeehCounters();
    }
    return parsed as TasbeehCounterItem[];
  } catch {
    return createInitialTasbeehCounters();
  }
}

export function saveLocalTasbeehCounters(items: TasbeehCounterItem[]): void {
  try {
    localStorage.setItem(TASBEEH_COUNTERS_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore quota issues
  }
}

export function loadLocalTasbeehSessions(): TasbeehSessionItem[] {
  try {
    const raw = localStorage.getItem(TASBEEH_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as TasbeehSessionItem[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalTasbeehSessions(items: TasbeehSessionItem[]): void {
  try {
    localStorage.setItem(TASBEEH_SESSIONS_KEY, JSON.stringify(items.slice(0, 120)));
  } catch {
    // Ignore quota issues
  }
}

// ---- Verified Firestore Sync Helpers ----
function getVerifiedUid(): string | null {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return null;
  return u.uid;
}

export async function fetchCloudMemorization(): Promise<MemorizationProgressItem[]> {
  const uid = getVerifiedUid();
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'users', uid, 'memorization_progress'),
      where('userId', '==', uid),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        surahNumber: Number(data.surahNumber ?? 1),
        surahName: String(data.surahName ?? ''),
        startAyah: Number(data.startAyah ?? 1),
        endAyah: Number(data.endAyah ?? 1),
        status: (data.status as MemorizationProgressItem['status']) ?? 'learning',
        repetitions: Number(data.repetitions ?? 0),
        goalReps: Number(data.goalReps ?? 10),
        nextReviewDate: String(data.nextReviewDate ?? ''),
        note: String(data.note ?? ''),
        updatedAt:
          typeof (data.updatedAt as { toDate?: () => Date })?.toDate === 'function'
            ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (err) {
    console.warn('Could not load cloud memorization progress:', err);
    return [];
  }
}

export async function upsertCloudMemorization(item: MemorizationProgressItem): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  const safeId = sanitizeDocId(item.id);
  const start = Math.max(1, Math.min(286, Math.round(item.startAyah)));
  const end = Math.max(start, Math.min(286, Math.round(item.endAyah)));
  try {
    await setDoc(doc(db, 'users', uid, 'memorization_progress', safeId), {
      userId: uid,
      surahNumber: Math.max(1, Math.min(114, Math.round(item.surahNumber))),
      surahName: item.surahName.slice(0, 120),
      startAyah: start,
      endAyah: end,
      status: item.status,
      repetitions: Math.max(0, Math.min(10000, Math.round(item.repetitions))),
      goalReps: Math.max(1, Math.min(1000, Math.round(item.goalReps))),
      nextReviewDate: /^\d{4}-\d{2}-\d{2}$/.test(item.nextReviewDate) ? item.nextReviewDate : '',
      note: (item.note ?? '').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Memorization sync failed:', err);
  }
}

export async function deleteCloudMemorization(itemId: string): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memorization_progress', sanitizeDocId(itemId)));
  } catch (err) {
    console.warn('Memorization delete sync failed:', err);
  }
}

export async function fetchCloudTasbeehCounters(): Promise<TasbeehCounterItem[]> {
  const uid = getVerifiedUid();
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'users', uid, 'tasbeeh_counters'),
      where('userId', '==', uid),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        label: String(data.label ?? ''),
        arabic: String(data.arabic ?? ''),
        transliteration: String(data.transliteration ?? ''),
        meaning: String(data.meaning ?? ''),
        targetCount: sanitizeTargetCount(Number(data.targetCount ?? 33)),
        currentCount: Math.max(0, Math.round(Number(data.currentCount ?? 0))),
        totalLifetime: Math.max(0, Math.round(Number(data.totalLifetime ?? 0))),
        isCustom: Boolean(data.isCustom),
        updatedAt:
          typeof (data.updatedAt as { toDate?: () => Date })?.toDate === 'function'
            ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (err) {
    console.warn('Could not load cloud tasbeeh counters:', err);
    return [];
  }
}

export async function upsertCloudTasbeehCounter(item: TasbeehCounterItem): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  const safeId = sanitizeDocId(item.id);
  try {
    await setDoc(doc(db, 'users', uid, 'tasbeeh_counters', safeId), {
      userId: uid,
      label: item.label.slice(0, 120),
      arabic: (item.arabic ?? '').slice(0, 300),
      transliteration: (item.transliteration ?? '').slice(0, 300),
      meaning: (item.meaning ?? '').slice(0, 400),
      targetCount: sanitizeTargetCount(item.targetCount),
      currentCount: Math.max(0, Math.min(1000000, Math.round(item.currentCount))),
      totalLifetime: Math.max(0, Math.min(10000000, Math.round(item.totalLifetime))),
      isCustom: Boolean(item.isCustom),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Tasbeeh counter sync failed:', err);
  }
}

export async function deleteCloudTasbeehCounter(counterId: string): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasbeeh_counters', sanitizeDocId(counterId)));
  } catch (err) {
    console.warn('Tasbeeh counter delete sync failed:', err);
  }
}

export async function fetchCloudTasbeehSessions(): Promise<TasbeehSessionItem[]> {
  const uid = getVerifiedUid();
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'users', uid, 'tasbeeh_sessions'),
      where('userId', '==', uid),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        counterId: String(data.counterId ?? ''),
        label: String(data.label ?? ''),
        count: Math.max(1, Math.round(Number(data.count ?? 1))),
        targetCount: sanitizeTargetCount(Number(data.targetCount ?? 33)),
        completedAt:
          typeof (data.completedAt as { toDate?: () => Date })?.toDate === 'function'
            ? (data.completedAt as { toDate: () => Date }).toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (err) {
    console.warn('Could not load cloud tasbeeh sessions:', err);
    return [];
  }
}

export async function createCloudTasbeehSession(session: TasbeehSessionItem): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  const safeId = sanitizeDocId(session.id);
  try {
    await setDoc(doc(db, 'users', uid, 'tasbeeh_sessions', safeId), {
      userId: uid,
      counterId: sanitizeDocId(session.counterId),
      label: session.label.slice(0, 120),
      count: Math.max(1, Math.min(1000000, Math.round(session.count))),
      targetCount: sanitizeTargetCount(session.targetCount),
      completedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Tasbeeh session sync failed:', err);
  }
}

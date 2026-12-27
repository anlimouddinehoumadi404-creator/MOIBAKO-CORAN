import type {
  CachedSurah,
  FavoriteItem,
  InvocationAudioPrefs,
  LibraryVerseItem,
  ListeningHistoryItem,
  OfflineAudioMeta,
  OfflineEditionMeta,
  OfflineInvocationAudioMeta,
  PlaybackResumeState,
  QuizResultItem,
  QuranBookmarkItem,
  QuranLibraryPrefs,
  QuranReadingHistoryItem,
  ReciterProfile,
  SurahSummary,
  UserPrefs,
} from '../types';
import { DEFAULT_LIBRARY_PREFS } from '../utils/quranLibraryUtils';
import { DEFAULT_INVOCATION_AUDIO_PREFS } from '../utils/invocationAudio';

const DB_NAME = 'moibako_coran_offline';
const DB_VERSION = 5; // Upgraded additively from v4 — keeps all existing stores & offline files intact
const STORE_SURAHS = 'surahs';
const STORE_META = 'meta';
const STORE_AUDIO = 'offline_audio';
const STORE_EDITIONS = 'offline_editions';
const STORE_INVOCATION_AUDIO = 'offline_invocation_audio';
const STORE_PARTIALS = 'download_partials';

export interface PartialDownloadRecord {
  key: string; // `${ownerId}::${taskId}`
  ownerId: string;
  taskId: string;
  title: string;
  subtitle: string;
  reciterName?: string;
  sourceUrl: string;
  sourceName: string;
  licenseNote?: string;
  kind: string;
  tab: string;
  mimeType: string;
  loadedBytes: number;
  totalBytes: number | null;
  chunks: Blob[];
  payloadMeta?: Record<string, unknown>;
  updatedAt: number;
}

interface OfflineInvocationAudioRecord extends OfflineInvocationAudioMeta {
  blobs: Blob[];
}

interface OfflineEditionRecord extends OfflineEditionMeta {
  verses: LibraryVerseItem[];
}

interface OfflineAudioRecord extends OfflineAudioMeta {
  blob: Blob;
}

const KEYS = {
  favorites: 'moibako_favorites_v1',
  prefs: 'moibako_prefs_v1',
  quizResults: 'moibako_quiz_results_v1',
  lastRead: 'moibako_last_read_v1',
  dhikrCounts: 'moibako_dhikr_counts_v1',
  listeningHistory: 'moibako_listening_history_v1',
  playbackResume: 'moibako_playback_resume_v1',
  libraryPrefs: 'moibako_library_prefs_v1',
  bookmarks: 'moibako_bookmarks_v1',
  readingHistory: 'moibako_reading_history_v1',
  invocationAudioPrefs: 'moibako_invocation_audio_prefs_v1',
};

export interface LastReadState {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  updatedAt: string;
}

export const DEFAULT_PREFS: UserPrefs = {
  reciterId: 'ar.alafasy',
  prayerMethod: 12, // UOIF France
  asrSchool: 0, // Standard (Shafi/Maliki/Hanbali)
  theme: 'light',
  arabicFontSize: 30,
  cityLabel: 'Paris, France',
  latitude: 48.8566,
  longitude: 2.3522,
};

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SURAHS)) {
        db.createObjectStore(STORE_SURAHS, { keyPath: 'number' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_EDITIONS)) {
        db.createObjectStore(STORE_EDITIONS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_INVOCATION_AUDIO)) {
        db.createObjectStore(STORE_INVOCATION_AUDIO, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_PARTIALS)) {
        db.createObjectStore(STORE_PARTIALS, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erreur ouverture IndexedDB'));
  });
}

export async function saveCachedSurah(surah: CachedSurah): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SURAHS, 'readwrite');
      tx.objectStore(STORE_SURAHS).put(surah);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback silent when storage quota full or private mode blocks IDB
  }
}

export async function getCachedSurah(number: number): Promise<CachedSurah | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<CachedSurah | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_SURAHS, 'readonly');
      const req = tx.objectStore(STORE_SURAHS).get(number);
      req.onsuccess = () => resolve(req.result as CachedSurah | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res ?? null;
  } catch {
    return null;
  }
}

export async function listCachedSurahNumbers(): Promise<number[]> {
  try {
    const db = await openOfflineDb();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SURAHS, 'readonly');
      const req = tx.objectStore(STORE_SURAHS).getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return keys.map((k) => Number(k)).filter(Number.isFinite).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

export async function deleteCachedSurah(number: number): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SURAHS, 'readwrite');
      tx.objectStore(STORE_SURAHS).delete(number);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function saveSurahIndex(list: SurahSummary[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'surah_index', value: list, savedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function getSurahIndex(): Promise<SurahSummary[] | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<{ value?: SurahSummary[] } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('surah_index');
      req.onsuccess = () => resolve(req.result as { value?: SurahSummary[] } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return Array.isArray(res?.value) && res.value.length > 0 ? res.value : null;
  } catch {
    return null;
  }
}

// ---- Reciters Catalog Offline Snapshot ----
export async function saveRecitersCatalogCache(reciters: ReciterProfile[]): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({
        key: 'reciters_catalog_v1',
        value: reciters,
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore quota / private browsing errors
  }
}

export async function getRecitersCatalogCache(): Promise<{ reciters: ReciterProfile[]; savedAt: string } | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<{ value?: ReciterProfile[]; savedAt?: string } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('reciters_catalog_v1');
      req.onsuccess = () => resolve(req.result as { value?: ReciterProfile[]; savedAt?: string } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (Array.isArray(res?.value) && res.value.length > 0) {
      return { reciters: res.value, savedAt: res.savedAt ?? '' };
    }
    return null;
  } catch {
    return null;
  }
}

// ---- Real Offline Audio Blob Storage ----
export function buildOfflineAudioKey(mushafId: string, surahNumber: number): string {
  return `${mushafId}_${surahNumber}`;
}

export async function saveOfflineAudio(meta: OfflineAudioMeta, blob: Blob): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      const record: OfflineAudioRecord = { ...meta, blob };
      tx.objectStore(STORE_AUDIO).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Échec sauvegarde audio hors ligne'));
    });
  } finally {
    db.close();
  }
}

export async function getOfflineAudioBlob(key: string): Promise<{ meta: OfflineAudioMeta; blob: Blob } | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<OfflineAudioRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(key);
      req.onsuccess = () => resolve(req.result as OfflineAudioRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!res?.blob) return null;
    const { blob, ...meta } = res;
    return { meta, blob };
  } catch {
    return null;
  }
}

export async function listOfflineAudioMeta(): Promise<OfflineAudioMeta[]> {
  try {
    const db = await openOfflineDb();
    const rows = await new Promise<OfflineAudioRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).getAll();
      req.onsuccess = () => resolve((req.result as OfflineAudioRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows
      .map(({ blob: _blob, ...meta }) => meta)
      .sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
  } catch {
    return [];
  }
}

export async function deleteOfflineAudio(key: string): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalFavorites(): FavoriteItem[] {
  const data = safeReadJson<FavoriteItem[]>(KEYS.favorites, []);
  return Array.isArray(data) ? data : [];
}

export function saveLocalFavorites(items: FavoriteItem[]): void {
  safeWriteJson(KEYS.favorites, items);
}

export function loadLocalPrefs(): UserPrefs {
  const saved = safeReadJson<Partial<UserPrefs>>(KEYS.prefs, {});
  return { ...DEFAULT_PREFS, ...saved };
}

export function saveLocalPrefs(prefs: UserPrefs): void {
  safeWriteJson(KEYS.prefs, prefs);
}

export function loadLocalQuizResults(): QuizResultItem[] {
  const data = safeReadJson<QuizResultItem[]>(KEYS.quizResults, []);
  return Array.isArray(data) ? data : [];
}

export function saveLocalQuizResults(items: QuizResultItem[]): void {
  safeWriteJson(KEYS.quizResults, items.slice(0, 50));
}

export function loadLastRead(): LastReadState | null {
  return safeReadJson<LastReadState | null>(KEYS.lastRead, null);
}

export function saveLastRead(state: LastReadState): void {
  safeWriteJson(KEYS.lastRead, state);
}

export function loadDhikrCounts(): Record<string, number> {
  return safeReadJson<Record<string, number>>(KEYS.dhikrCounts, {});
}

export function saveDhikrCounts(counts: Record<string, number>): void {
  safeWriteJson(KEYS.dhikrCounts, counts);
}

export function loadListeningHistory(): ListeningHistoryItem[] {
  const data = safeReadJson<ListeningHistoryItem[]>(KEYS.listeningHistory, []);
  return Array.isArray(data) ? data : [];
}

export function saveListeningHistory(items: ListeningHistoryItem[]): void {
  safeWriteJson(KEYS.listeningHistory, items.slice(0, 60));
}

export function loadPlaybackResume(): PlaybackResumeState | null {
  return safeReadJson<PlaybackResumeState | null>(KEYS.playbackResume, null);
}

export function savePlaybackResume(state: PlaybackResumeState | null): void {
  if (!state) {
    try {
      localStorage.removeItem(KEYS.playbackResume);
    } catch {
      // Ignore
    }
    return;
  }
  safeWriteJson(KEYS.playbackResume, state);
}

// ---- Offline Quran Library Editions (IndexedDB) ----
export function buildOfflineEditionKey(editionId: string, calligraphy: string, surahNumber: number): string {
  return `${editionId}_${calligraphy}_${surahNumber}`;
}

export async function saveOfflineEdition(meta: OfflineEditionMeta, verses: LibraryVerseItem[]): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_EDITIONS, 'readwrite');
      const record: OfflineEditionRecord = { ...meta, verses };
      tx.objectStore(STORE_EDITIONS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Échec sauvegarde édition hors ligne'));
    });
  } finally {
    db.close();
  }
}

export async function getOfflineEdition(
  key: string,
): Promise<{ meta: OfflineEditionMeta; verses: LibraryVerseItem[] } | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<OfflineEditionRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_EDITIONS, 'readonly');
      const req = tx.objectStore(STORE_EDITIONS).get(key);
      req.onsuccess = () => resolve(req.result as OfflineEditionRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!res?.verses?.length) return null;
    const { verses, ...meta } = res;
    return { meta, verses };
  } catch {
    return null;
  }
}

export async function listOfflineEditionMeta(): Promise<OfflineEditionMeta[]> {
  try {
    const db = await openOfflineDb();
    const rows = await new Promise<OfflineEditionRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_EDITIONS, 'readonly');
      const req = tx.objectStore(STORE_EDITIONS).getAll();
      req.onsuccess = () => resolve((req.result as OfflineEditionRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows
      .map(({ verses: _verses, ...meta }) => meta)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

export async function deleteOfflineEdition(key: string): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_EDITIONS, 'readwrite');
      tx.objectStore(STORE_EDITIONS).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// ---- Quran Library Preferences, Bookmarks & Reading History (localStorage) ----
export function loadLocalLibraryPrefs(): QuranLibraryPrefs {
  const saved = safeReadJson<Partial<QuranLibraryPrefs>>(KEYS.libraryPrefs, {});
  return {
    ...DEFAULT_LIBRARY_PREFS,
    ...saved,
    pagesRead: Array.isArray(saved.pagesRead) ? saved.pagesRead : DEFAULT_LIBRARY_PREFS.pagesRead,
  };
}

export function saveLocalLibraryPrefs(prefs: QuranLibraryPrefs): void {
  safeWriteJson(KEYS.libraryPrefs, prefs);
}

export function loadLocalBookmarks(): QuranBookmarkItem[] {
  const data = safeReadJson<QuranBookmarkItem[]>(KEYS.bookmarks, []);
  return Array.isArray(data) ? data : [];
}

export function saveLocalBookmarks(items: QuranBookmarkItem[]): void {
  safeWriteJson(KEYS.bookmarks, items.slice(0, 200));
}

export function loadLocalReadingHistory(): QuranReadingHistoryItem[] {
  const data = safeReadJson<QuranReadingHistoryItem[]>(KEYS.readingHistory, []);
  return Array.isArray(data) ? data : [];
}

export function saveLocalReadingHistory(items: QuranReadingHistoryItem[]): void {
  safeWriteJson(KEYS.readingHistory, items.slice(0, 80));
}

// ---- Offline Invocation & Doua Audio Blobs (IndexedDB) ----
export async function saveOfflineInvocationAudio(
  meta: OfflineInvocationAudioMeta,
  blobs: Blob[],
): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_INVOCATION_AUDIO, 'readwrite');
      const record: OfflineInvocationAudioRecord = { ...meta, blobs };
      tx.objectStore(STORE_INVOCATION_AUDIO).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Échec sauvegarde audio invocation hors ligne'));
    });
  } finally {
    db.close();
  }
}

export async function getOfflineInvocationAudio(
  key: string,
): Promise<{ meta: OfflineInvocationAudioMeta; blobs: Blob[] } | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<OfflineInvocationAudioRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_INVOCATION_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_INVOCATION_AUDIO).get(key);
      req.onsuccess = () => resolve(req.result as OfflineInvocationAudioRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!res?.blobs?.length) return null;
    const { blobs, ...meta } = res;
    return { meta, blobs };
  } catch {
    return null;
  }
}

export async function listOfflineInvocationAudioMeta(): Promise<OfflineInvocationAudioMeta[]> {
  try {
    const db = await openOfflineDb();
    const rows = await new Promise<OfflineInvocationAudioRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_INVOCATION_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_INVOCATION_AUDIO).getAll();
      req.onsuccess = () => resolve((req.result as OfflineInvocationAudioRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows
      .map(({ blobs: _blobs, ...meta }) => meta)
      .sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
  } catch {
    return [];
  }
}

export async function deleteOfflineInvocationAudio(key: string): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_INVOCATION_AUDIO, 'readwrite');
      tx.objectStore(STORE_INVOCATION_AUDIO).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function loadInvocationAudioPrefs(): InvocationAudioPrefs {
  const saved = safeReadJson<Partial<InvocationAudioPrefs>>(KEYS.invocationAudioPrefs, {});
  const volume =
    typeof saved.volume === 'number' && Number.isFinite(saved.volume)
      ? Math.max(0, Math.min(1, saved.volume))
      : DEFAULT_INVOCATION_AUDIO_PREFS.volume;
  const playbackRate =
    typeof saved.playbackRate === 'number' &&
    Number.isFinite(saved.playbackRate) &&
    saved.playbackRate >= 0.5 &&
    saved.playbackRate <= 2
      ? saved.playbackRate
      : DEFAULT_INVOCATION_AUDIO_PREFS.playbackRate;
  return {
    preferredReciterId:
      typeof saved.preferredReciterId === 'string' && saved.preferredReciterId.trim()
        ? saved.preferredReciterId
        : DEFAULT_INVOCATION_AUDIO_PREFS.preferredReciterId,
    volume,
    playbackRate,
    autoPlay: typeof saved.autoPlay === 'boolean' ? saved.autoPlay : DEFAULT_INVOCATION_AUDIO_PREFS.autoPlay,
    repeatOne: typeof saved.repeatOne === 'boolean' ? saved.repeatOne : DEFAULT_INVOCATION_AUDIO_PREFS.repeatOne,
  };
}

export function saveInvocationAudioPrefs(prefs: InvocationAudioPrefs): void {
  safeWriteJson(KEYS.invocationAudioPrefs, prefs);
}

// ---- Full Cached Surahs Listing (for unified Téléchargements page) ----
export async function listAllCachedSurahs(): Promise<CachedSurah[]> {
  try {
    const db = await openOfflineDb();
    const rows = await new Promise<CachedSurah[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SURAHS, 'readonly');
      const req = tx.objectStore(STORE_SURAHS).getAll();
      req.onsuccess = () => resolve((req.result as CachedSurah[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows.sort((a, b) => a.number - b.number);
  } catch {
    return [];
  }
}

// ---- Resumable Partial Downloads (IndexedDB v5) ----
export async function saveDownloadPartial(record: PartialDownloadRecord): Promise<void> {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PARTIALS, 'readwrite');
      tx.objectStore(STORE_PARTIALS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Échec sauvegarde partielle'));
    });
  } finally {
    db.close();
  }
}

export async function getDownloadPartial(key: string): Promise<PartialDownloadRecord | null> {
  try {
    const db = await openOfflineDb();
    const res = await new Promise<PartialDownloadRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_PARTIALS, 'readonly');
      const req = tx.objectStore(STORE_PARTIALS).get(key);
      req.onsuccess = () => resolve(req.result as PartialDownloadRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res ?? null;
  } catch {
    return null;
  }
}

export async function listDownloadPartials(ownerId?: string): Promise<PartialDownloadRecord[]> {
  try {
    const db = await openOfflineDb();
    const rows = await new Promise<PartialDownloadRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PARTIALS, 'readonly');
      const req = tx.objectStore(STORE_PARTIALS).getAll();
      req.onsuccess = () => resolve((req.result as PartialDownloadRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const filtered = ownerId ? rows.filter((r) => r.ownerId === ownerId) : rows;
    return filtered.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function deleteDownloadPartial(key: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PARTIALS, 'readwrite');
      tx.objectStore(STORE_PARTIALS).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

// ---- Storage Quota & Persistence API (real values only, never fabricated) ----
export interface BrowserStorageEstimate {
  usageBytes: number | null;
  quotaBytes: number | null;
  persisted: boolean | null;
}

export async function getBrowserStorageEstimate(): Promise<BrowserStorageEstimate> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { usageBytes: null, quotaBytes: null, persisted: null };
  }
  try {
    const [est, persisted] = await Promise.all([
      typeof navigator.storage.estimate === 'function' ? navigator.storage.estimate() : null,
      typeof navigator.storage.persisted === 'function' ? navigator.storage.persisted() : null,
    ]);
    return {
      usageBytes: typeof est?.usage === 'number' ? est.usage : null,
      quotaBytes: typeof est?.quota === 'number' ? est.quota : null,
      persisted: typeof persisted === 'boolean' ? persisted : null,
    };
  } catch {
    return { usageBytes: null, quotaBytes: null, persisted: null };
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

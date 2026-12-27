import type {
  ActiveDownloadTask,
  CachedSurah,
  DownloadTabId,
  OfflineAudioMeta,
  OfflineEditionMeta,
  OfflineInvocationAudioMeta,
  UnifiedDownloadItem,
} from '../types';

export const GUEST_OWNER_ID = 'guest';

/**
 * Normalise l'identifiant propriétaire pour isoler strictement les téléchargements
 * entre utilisateurs connectés et session locale invitée.
 */
export function resolveOwnerId(uid?: string | null): string {
  const clean = typeof uid === 'string' ? uid.trim() : '';
  return clean.length > 0 ? clean : GUEST_OWNER_ID;
}

/**
 * Vérifie qu'un enregistrement local appartient bien à l'utilisateur actif.
 * Les anciens téléchargements sans `ownerId` appartiennent uniquement à la session `guest`
 * afin de ne jamais fuiter vers un autre compte connecté sur le même appareil.
 */
export function belongsToOwner(
  recordOwnerId: string | undefined | null,
  activeOwnerId: string,
): boolean {
  const effective =
    typeof recordOwnerId === 'string' && recordOwnerId.trim().length > 0
      ? recordOwnerId.trim()
      : GUEST_OWNER_ID;
  return effective === resolveOwnerId(activeOwnerId);
}

/**
 * Calcule le pourcentage réel (0..100) d'un téléchargement sans jamais inventer de progression.
 */
export function computeDownloadPercent(loadedBytes: number, totalBytes: number | null): number {
  if (!Number.isFinite(loadedBytes) || loadedBytes <= 0) return 0;
  if (totalBytes === null || !Number.isFinite(totalBytes) || totalBytes <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((loadedBytes / totalBytes) * 100)));
}

/**
 * Estime la taille réelle en octets d'une sourate JSON stockée en IndexedDB.
 */
export function estimateJsonBytes(value: unknown): number {
  try {
    const json = JSON.stringify(value);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).byteLength;
    }
    return json.length * 2;
  } catch {
    return 0;
  }
}

export interface StorageBreakdown {
  totalBytes: number;
  audioBytes: number;
  quranBytes: number;
  surahBytes: number;
  translationBytes: number;
  invocationBytes: number;
  itemCount: number;
}

/**
 * Agrège réellement l'espace utilisé par catégorie à partir des entrées stockées pour l'utilisateur actif.
 */
export function computeStorageBreakdown(items: UnifiedDownloadItem[]): StorageBreakdown {
  let audioBytes = 0;
  let quranBytes = 0;
  let surahBytes = 0;
  let translationBytes = 0;
  let invocationBytes = 0;

  for (const item of items) {
    const bytes = Number.isFinite(item.sizeBytes) && item.sizeBytes > 0 ? item.sizeBytes : 0;
    if (item.tab === 'audio') audioBytes += bytes;
    else if (item.tab === 'quran') quranBytes += bytes;
    else if (item.tab === 'surahs') surahBytes += bytes;
    else if (item.tab === 'translations') translationBytes += bytes;
    else if (item.tab === 'invocations') invocationBytes += bytes;
  }

  return {
    totalBytes: audioBytes + quranBytes + surahBytes + translationBytes + invocationBytes,
    audioBytes,
    quranBytes,
    surahBytes,
    translationBytes,
    invocationBytes,
    itemCount: items.length,
  };
}

/**
 * Filtre les éléments téléchargés par onglet et recherche texte insensible à la casse/accents.
 */
function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterDownloadItems(
  items: UnifiedDownloadItem[],
  tab: DownloadTabId,
  query: string,
): UnifiedDownloadItem[] {
  const q = normalizeSearch(query);
  return items.filter((item) => {
    if (tab !== 'all') {
      if (tab === 'translations') {
        if (item.tab !== 'translations' && !item.hasFrenchTranslation) return false;
      } else if (item.tab !== tab) {
        return false;
      }
    }
    if (!q) return true;
    const haystack = normalizeSearch(
      [item.title, item.subtitle, item.reciterName, item.sourceName]
        .filter(Boolean)
        .join(' '),
    );
    return haystack.includes(q);
  });
}

export function filterActiveTasks(
  tasks: ActiveDownloadTask[],
  tab: DownloadTabId,
  query: string,
): ActiveDownloadTask[] {
  const q = normalizeSearch(query);
  return tasks.filter((t) => {
    if (t.status === 'completed' || t.status === 'cancelled') return false;
    if (tab !== 'all' && t.tab !== tab) return false;
    if (!q) return true;
    const haystack = normalizeSearch(
      [t.title, t.subtitle, t.reciterName, t.sourceName].filter(Boolean).join(' '),
    );
    return haystack.includes(q);
  });
}

/**
 * Construit la liste unifiée, strictement filtrée par utilisateur actif,
 * à partir des 4 dépôts IndexedDB existants.
 */
export function buildUnifiedDownloadList(params: {
  activeOwnerId: string;
  audioList: OfflineAudioMeta[];
  invocationAudioList: OfflineInvocationAudioMeta[];
  editionList: OfflineEditionMeta[];
  cachedSurahs: CachedSurah[];
}): UnifiedDownloadItem[] {
  const ownerId = resolveOwnerId(params.activeOwnerId);
  const items: UnifiedDownloadItem[] = [];

  for (const a of params.audioList) {
    if (!belongsToOwner(a.ownerId, ownerId)) continue;
    items.push({
      id: `audio_surah:${a.key}`,
      ownerId: resolveOwnerId(a.ownerId),
      kind: 'audio_surah',
      tab: 'audio',
      title: `Sourate ${a.surahNumber} — ${a.surahName}`,
      subtitle: `${a.riwayaLabel} · ${a.mushafLabel}`,
      reciterName: a.reciterName,
      sourceName: a.sourceName,
      licenseNote: a.licenseNote,
      sizeBytes: a.sizeBytes,
      downloadedAt: a.downloadedAt,
      offlineKey: a.key,
      surahNumber: a.surahNumber,
      reciterId: a.reciterId,
      isOfflineReady: a.sizeBytes > 0,
    });
  }

  for (const inv of params.invocationAudioList) {
    if (!belongsToOwner(inv.ownerId, ownerId)) continue;
    items.push({
      id: `audio_invocation:${inv.key}`,
      ownerId: resolveOwnerId(inv.ownerId),
      kind: 'audio_invocation',
      tab: 'invocations',
      title: inv.invocationTitle,
      subtitle: `Invocation / Doua audio · ${inv.segmentCount} segment${inv.segmentCount > 1 ? 's' : ''}`,
      reciterName: inv.reciterName,
      sourceName: inv.sourceName,
      sizeBytes: inv.sizeBytes,
      downloadedAt: inv.downloadedAt,
      offlineKey: inv.key,
      invocationId: inv.invocationId,
      reciterId: inv.reciterId,
      isOfflineReady: inv.sizeBytes > 0,
    });
  }

  for (const ed of params.editionList) {
    if (!belongsToOwner(ed.ownerId, ownerId)) continue;
    const isFrench = ed.primaryTranslation.toLowerCase().startsWith('fr');
    items.push({
      id: `quran_edition:${ed.key}`,
      ownerId: resolveOwnerId(ed.ownerId),
      kind: isFrench ? 'translation_fr' : 'quran_edition',
      tab: 'quran',
      title: `${ed.surahNumber}. ${ed.surahName} — ${ed.editionTitle}`,
      subtitle: `${ed.ayahCount} versets · ${isFrench ? 'Traduction française incluse' : 'Édition Coran'}`,
      sourceName: ed.sourceName,
      sizeBytes: ed.sizeBytes,
      downloadedAt: ed.savedAt,
      offlineKey: ed.key,
      surahNumber: ed.surahNumber,
      editionId: ed.editionId,
      hasFrenchTranslation: isFrench,
      isOfflineReady: ed.sizeBytes > 0,
    });
  }

  for (const s of params.cachedSurahs) {
    if (!belongsToOwner(s.ownerId, ownerId)) continue;
    const hasFr = Array.isArray(s.ayahs) && s.ayahs.some((a) => Boolean(a.french?.trim()));
    const sizeBytes = estimateJsonBytes(s);
    items.push({
      id: `surah_text:${s.number}`,
      ownerId: resolveOwnerId(s.ownerId),
      kind: 'surah_text',
      tab: 'surahs',
      title: `Sourate ${s.number} — ${s.englishName}`,
      subtitle: `${s.numberOfAyahs} versets · Arabe Uthmani${hasFr ? ' + Traduction française' : ''}`,
      sourceName: 'Al-Quran Cloud (Hamidullah)',
      sizeBytes,
      downloadedAt: s.savedAt,
      offlineKey: String(s.number),
      surahNumber: s.number,
      hasFrenchTranslation: hasFr,
      isOfflineReady: sizeBytes > 0 && Array.isArray(s.ayahs) && s.ayahs.length > 0,
    });
  }

  return items.sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
}

export function isValidDownloadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildRangeHeader(loadedBytes: number): Record<string, string> | undefined {
  if (!Number.isFinite(loadedBytes) || loadedBytes <= 0) return undefined;
  return { Range: `bytes=${Math.floor(loadedBytes)}-` };
}

export function parseContentRangeTotal(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const match = headerValue.match(/\/(\d+)$/);
  if (!match) return null;
  const total = Number(match[1]);
  return Number.isFinite(total) && total > 0 ? total : null;
}

/**
 * Calcule une clé de stockage isolée pour les téléchargements partiels reprenables.
 */
export function buildPartialDownloadKey(ownerId: string, taskId: string): string {
  return `${resolveOwnerId(ownerId)}::${taskId}`;
}

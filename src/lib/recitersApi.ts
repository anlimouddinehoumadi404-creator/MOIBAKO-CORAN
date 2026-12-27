import type { OfflineAudioMeta, ReciterMushaf, ReciterProfile } from '../types';
import { getRiwayaInfo } from '../data/riwayatData';
import { VERIFIED_RECITERS_META } from '../data/verifiedRecitersMeta';
import {
  inferRecitationStyle,
  isSafeHttpsUrl,
  parseSurahList,
} from '../utils/reciterUtils';
import {
  buildOfflineAudioKey,
  getRecitersCatalogCache,
  saveOfflineAudio,
  saveRecitersCatalogCache,
} from './offlineStore';

const MP3QURAN_BASE = 'https://www.mp3quran.net/api/v3';
const MP3QURAN_SOURCE_NAME = 'MP3Quran.net (API v3 officielle)';
const MP3QURAN_LICENSE_NOTE =
  'Flux audio public distribué par MP3Quran.net pour un usage personnel, éducatif et non commercial. Respectez les droits des récitateurs et de l’éditeur.';

interface Mp3QuranMoshafRaw {
  id: number;
  name: string;
  rewaya_id: number;
  server: string;
  surah_total: number;
  moshaf_type: number;
  surah_list: string;
}

interface Mp3QuranReciterRaw {
  id: number;
  name: string;
  letter: string;
  moshaf: Mp3QuranMoshafRaw[];
}

export interface RecitersCatalogResult {
  reciters: ReciterProfile[];
  fromCache: boolean;
  savedAt?: string;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchWorldwideReciters(forceRefresh = false): Promise<RecitersCatalogResult> {
  if (!forceRefresh) {
    const cached = await getRecitersCatalogCache();
    // Return cached catalog immediately if fresh (< 24h)
    if (cached && cached.savedAt) {
      const ageMs = Date.now() - Date.parse(cached.savedAt);
      if (Number.isFinite(ageMs) && ageMs < 24 * 60 * 60 * 1000) {
        return { reciters: cached.reciters, fromCache: true, savedAt: cached.savedAt };
      }
    }
  }

  try {
    const [frData, engData] = await Promise.all([
      fetchJsonWithTimeout<{ reciters?: Mp3QuranReciterRaw[] }>(`${MP3QURAN_BASE}/reciters?language=fr`),
      fetchJsonWithTimeout<{ reciters?: Mp3QuranReciterRaw[] }>(`${MP3QURAN_BASE}/reciters?language=eng`).catch(
        () => ({ reciters: [] }),
      ),
    ]);

    const rawList = Array.isArray(frData.reciters) ? frData.reciters : [];
    if (rawList.length === 0) {
      throw new Error('Catalogue MP3Quran vide');
    }

    const engById = new Map<number, string>();
    for (const r of engData.reciters ?? []) {
      engById.set(r.id, r.name);
    }

    const profiles: ReciterProfile[] = rawList.map((raw) => {
      const verified = VERIFIED_RECITERS_META[raw.id];
      const engName = engById.get(raw.id);

      const mushafs: ReciterMushaf[] = (raw.moshaf ?? [])
        .filter((m) => isSafeHttpsUrl(m.server))
        .map((m) => {
          const surahNumbers = parseSurahList(m.surah_list ?? '');
          const { riwayaLabel, qiraaReader } = getRiwayaInfo(m.rewaya_id, m.name);
          const style = inferRecitationStyle(m.name);
          const total = surahNumbers.length || m.surah_total || 0;
          return {
            id: `mp3q_m_${m.id}`,
            label: `${riwayaLabel}${style !== 'Non précisé' ? ` · ${style}` : ''}`,
            rewayaId: m.rewaya_id,
            riwayaLabel,
            qiraaReader,
            style,
            server: m.server.trim().endsWith('/') ? m.server.trim() : `${m.server.trim()}/`,
            surahNumbers,
            surahTotal: total,
            isComplete: surahNumbers.length >= 114,
            sourceName: MP3QURAN_SOURCE_NAME,
            licenseNote: MP3QURAN_LICENSE_NOTE,
          };
        })
        .filter((m) => m.surahNumbers.length > 0);

      const aliases = Array.from(
        new Set(
          [
            raw.name,
            engName ?? '',
            ...(verified?.aliases ?? []),
          ]
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      );

      const totalMaxSurahs = mushafs.length > 0 ? Math.max(...mushafs.map((m) => m.surahTotal)) : 0;

      return {
        id: `mp3q_${raw.id}`,
        numericId: raw.id,
        name: verified?.displayName ?? raw.name,
        englishName: engName,
        aliases,
        verifiedCountry: verified?.country,
        era: verified?.era ?? 'non_precise',
        biography: undefined, // Never fabricated — only populated by verified admin entries
        photoUrl: undefined, // Never fabricated — only populated if verified & authorized
        ayahReciterId: verified?.ayahReciterId,
        mushafs,
        totalMaxSurahs,
        sourceName: MP3QURAN_SOURCE_NAME,
        licenseNote: MP3QURAN_LICENSE_NOTE,
        featuredRank: verified?.featuredRank,
        status: 'published',
      };
    });

    await saveRecitersCatalogCache(profiles);
    return { reciters: profiles, fromCache: false, savedAt: new Date().toISOString() };
  } catch (err) {
    const cached = await getRecitersCatalogCache();
    if (cached) {
      return { reciters: cached.reciters, fromCache: true, savedAt: cached.savedAt };
    }
    throw err;
  }
}

export interface DownloadProgress {
  loaded: number;
  total: number | null;
}

/**
 * Télécharge réellement le fichier audio MP3 autorisé et le stocke en tant que Blob dans IndexedDB.
 * Ne simule jamais un téléchargement : renvoie une erreur explicite si le réseau ou CORS bloque la requête.
 */
export async function downloadSurahAudioOffline(
  params: {
    reciterId: string;
    reciterName: string;
    mushafId: string;
    mushafLabel: string;
    riwayaLabel: string;
    surahNumber: number;
    surahName: string;
    surahArabicName: string;
    url: string;
    sourceName: string;
    licenseNote: string;
  },
  onProgress?: (p: DownloadProgress) => void,
): Promise<OfflineAudioMeta> {
  if (!isSafeHttpsUrl(params.url)) {
    throw new Error('URL audio non sécurisée ou invalide.');
  }

  let res: Response;
  try {
    res = await fetch(params.url, { mode: 'cors' });
  } catch {
    throw new Error(
      'Téléchargement impossible : serveur hors ligne ou restriction CORS de l’hébergeur audio.',
    );
  }

  if (!res.ok) {
    throw new Error(`Téléchargement refusé par le serveur (HTTP ${res.status}).`);
  }

  const contentType = res.headers.get('content-type') || 'audio/mpeg';
  const contentLengthHeader = res.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : null;

  let blob: Blob;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.({ loaded, total: totalBytes });
      }
    }
    blob = new Blob(chunks as BlobPart[], { type: contentType });
  } else {
    blob = await res.blob();
    onProgress?.({ loaded: blob.size, total: blob.size });
  }

  if (blob.size < 1024) {
    throw new Error('Le fichier audio téléchargé est vide ou invalide.');
  }

  const key = buildOfflineAudioKey(params.mushafId, params.surahNumber);
  const meta: OfflineAudioMeta = {
    key,
    reciterId: params.reciterId,
    reciterName: params.reciterName,
    mushafId: params.mushafId,
    mushafLabel: params.mushafLabel,
    riwayaLabel: params.riwayaLabel,
    surahNumber: params.surahNumber,
    surahName: params.surahName,
    surahArabicName: params.surahArabicName,
    sizeBytes: blob.size,
    mimeType: blob.type || contentType,
    sourceName: params.sourceName,
    licenseNote: params.licenseNote,
    sourceUrl: params.url,
    downloadedAt: new Date().toISOString(),
  };

  await saveOfflineAudio(meta, blob);
  return meta;
}

export interface AudioProbeResult {
  ok: boolean;
  status?: number;
  contentType?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  error?: string;
}

/**
 * Vérifie réellement la disponibilité d'un lien audio (requête HEAD CORS + sonde <audio> métadonnées).
 */
export async function probeAudioUrl(url: string): Promise<AudioProbeResult> {
  if (!isSafeHttpsUrl(url)) {
    return { ok: false, error: 'URL HTTPS invalide.' };
  }

  let status: number | undefined;
  let contentType: string | undefined;
  let sizeBytes: number | undefined;

  try {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 8000);
    const head = await fetch(url, { method: 'HEAD', signal: controller.signal });
    globalThis.clearTimeout(timer);
    status = head.status;
    contentType = head.headers.get('content-type') || undefined;
    const len = head.headers.get('content-length');
    if (len && Number.isFinite(Number(len))) sizeBytes = Number(len);
    if (head.ok) {
      return { ok: true, status, contentType, sizeBytes };
    }
  } catch {
    // Fallback to <audio> metadata probe (works on cross-origin hosts without CORS HEAD)
  }

  return new Promise<AudioProbeResult>((resolve) => {
    const el = new Audio();
    el.preload = 'metadata';
    const timer = globalThis.setTimeout(() => {
      el.src = '';
      resolve({ ok: false, status, error: 'Délai dépassé lors de la vérification du flux audio.' });
    }, 9000);

    el.onloadedmetadata = () => {
      globalThis.clearTimeout(timer);
      const dur = Number.isFinite(el.duration) ? el.duration : undefined;
      el.src = '';
      resolve({ ok: true, status, contentType, sizeBytes, durationSeconds: dur });
    };

    el.onerror = () => {
      globalThis.clearTimeout(timer);
      el.src = '';
      resolve({
        ok: false,
        status,
        error: 'Flux audio inaccessible ou format non supporté.',
      });
    };

    el.src = url;
  });
}

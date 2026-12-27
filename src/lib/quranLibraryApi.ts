import type {
  LibraryVerseItem,
  OfflineEditionMeta,
  QuranCalligraphyId,
  QuranEditionDefinition,
  QuranSearchResult,
} from '../types';
import {
  QURAN_CALLIGRAPHIES,
  QURAN_TAFSIRS,
  QURAN_TRANSLATIONS,
} from '../data/quranLibraryCatalog';
import { ALQURAN_BASE, stripDuplicateBasmala } from './islamicApi';
import { buildOfflineEditionKey, getOfflineEdition, saveOfflineEdition } from './offlineStore';
import { sanitizeSearchResults, stripHtmlToPlainText } from '../utils/quranLibraryUtils';

const QCOM_BASE = 'https://api.quran.com/api/v4';

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 18000): Promise<T> {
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

export interface LibraryFetchOptions {
  calligraphy: QuranCalligraphyId;
  primaryTranslation: string;
  secondaryTranslation: string;
  tafsirId: string;
  showTransliteration: boolean;
  showWordByWord: boolean;
  editionId?: string;
}

interface AlQuranAyahNode {
  number: number;
  numberInSurah: number;
  text: string;
  juz: number;
  page: number;
  hizbQuarter?: number;
  surah?: {
    number: number;
    name: string;
    englishName: string;
  };
}

interface AlQuranEditionBlock {
  identifier?: string;
  number?: number;
  name?: string;
  englishName?: string;
  ayahs: AlQuranAyahNode[];
}

function getCalligraphyEdition(id: QuranCalligraphyId): string {
  return QURAN_CALLIGRAPHIES.find((c) => c.id === id)?.apiEdition ?? 'quran-uthmani';
}

function findTranslationOption(id: string) {
  return QURAN_TRANSLATIONS.find((t) => t.id === id);
}

function findTafsirOption(id: string) {
  return QURAN_TAFSIRS.find((t) => t.id === id);
}

function cleanArabicForDisplay(
  rawText: string,
  calligraphy: QuranCalligraphyId,
  surahNumber: number,
  numberInSurah: number,
): string {
  // Never alter Tajwid bracketed text or Indo-Pak script orthography; only strip BOM / trailing newline
  if (calligraphy === 'tajweed_color') {
    return rawText.replace(/^\uFEFF/, '').replace(/\n+$/, '');
  }
  if (calligraphy === 'indopak') {
    return rawText.replace(/^\uFEFF/, '').trim();
  }
  return stripDuplicateBasmala(rawText, surahNumber, numberInSurah).trim();
}

async function fetchQcomTranslationsBySurah(
  surahNumber: number,
  resourceIds: number[],
): Promise<Map<number, Record<number, string>>> {
  const result = new Map<number, Record<number, string>>();
  if (resourceIds.length === 0) return result;
  try {
    const url = `${QCOM_BASE}/verses/by_chapter/${surahNumber}?translations=${resourceIds.join(',')}&per_page=300`;
    const json = await fetchJsonWithTimeout<{
      verses?: Array<{
        verse_number: number;
        translations?: Array<{ resource_id: number; text: string }>;
      }>;
    }>(url);
    for (const v of json.verses ?? []) {
      const map: Record<number, string> = {};
      for (const tr of v.translations ?? []) {
        map[tr.resource_id] = stripHtmlToPlainText(tr.text);
      }
      result.set(v.verse_number, map);
    }
  } catch {
    // Graceful partial degradation — main Arabic stays visible
  }
  return result;
}

async function fetchQcomTranslationsByPage(
  pageNumber: number,
  resourceIds: number[],
): Promise<Map<string, Record<number, string>>> {
  const result = new Map<string, Record<number, string>>();
  if (resourceIds.length === 0) return result;
  try {
    const url = `${QCOM_BASE}/verses/by_page/${pageNumber}?translations=${resourceIds.join(',')}&per_page=50`;
    const json = await fetchJsonWithTimeout<{
      verses?: Array<{
        verse_key: string;
        translations?: Array<{ resource_id: number; text: string }>;
      }>;
    }>(url);
    for (const v of json.verses ?? []) {
      const map: Record<number, string> = {};
      for (const tr of v.translations ?? []) {
        map[tr.resource_id] = stripHtmlToPlainText(tr.text);
      }
      result.set(v.verse_key, map);
    }
  } catch {
    // Graceful degradation
  }
  return result;
}

async function fetchQcomTafsirForVerseKeys(
  tafsirQcomId: number,
  verseKeys: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  // Bound requests cleanly to keep latency fast
  const batch = verseKeys.slice(0, 20);
  await Promise.all(
    batch.map(async (key) => {
      try {
        const json = await fetchJsonWithTimeout<{ tafsir?: { text?: string } }>(
          `${QCOM_BASE}/tafsirs/${tafsirQcomId}/by_ayah/${key}`,
          12000,
        );
        if (json.tafsir?.text) {
          map.set(key, stripHtmlToPlainText(json.tafsir.text));
        }
      } catch {
        // Skip single failed tafsir verse gracefully
      }
    }),
  );
  return map;
}

export async function fetchLibrarySurah(
  surahNumber: number,
  options: LibraryFetchOptions,
): Promise<{
  surahNumber: number;
  arabicName: string;
  englishName: string;
  revelationType: string;
  verses: LibraryVerseItem[];
  fromOffline: boolean;
}> {
  const offlineKey = options.editionId
    ? buildOfflineEditionKey(options.editionId, options.calligraphy, surahNumber)
    : null;

  const editionIds: string[] = [getCalligraphyEdition(options.calligraphy)];
  const pOpt = findTranslationOption(options.primaryTranslation);
  const sOpt = findTranslationOption(options.secondaryTranslation);
  const tOpt = findTafsirOption(options.tafsirId);

  const qcomTransIds: number[] = [];
  if (pOpt && pOpt.id !== 'none') {
    if (pOpt.provider === 'alquran_cloud') editionIds.push(pOpt.id);
    else if (pOpt.qcomId) qcomTransIds.push(pOpt.qcomId);
  }
  if (sOpt && sOpt.id !== 'none' && sOpt.id !== pOpt?.id) {
    if (sOpt.provider === 'alquran_cloud') editionIds.push(sOpt.id);
    else if (sOpt.qcomId) qcomTransIds.push(sOpt.qcomId);
  }
  if (options.showTransliteration) editionIds.push('en.transliteration');
  if (options.showWordByWord) editionIds.push('quran-wordbyword');
  if (tOpt && tOpt.id !== 'none' && tOpt.provider === 'alquran_cloud') {
    editionIds.push(tOpt.id);
  }

  const uniqueAlqIds = Array.from(new Set(editionIds));

  try {
    const [alqJson, qcomTransMap] = await Promise.all([
      fetchJsonWithTimeout<{ data?: AlQuranEditionBlock[] }>(
        `${ALQURAN_BASE}/surah/${surahNumber}/editions/${uniqueAlqIds.join(',')}`,
      ),
      fetchQcomTranslationsBySurah(surahNumber, qcomTransIds),
    ]);

    const blocks = alqJson.data;
    if (!Array.isArray(blocks) || blocks.length === 0) {
      throw new Error('Réponse coranique incomplète');
    }

    const byId = new Map<string, AlQuranEditionBlock>();
    blocks.forEach((b, idx) => {
      byId.set(uniqueAlqIds[idx], b);
    });

    const arabicBlock = byId.get(uniqueAlqIds[0]) ?? blocks[0];
    const surahMeta = arabicBlock;
    const isTajweed = options.calligraphy === 'tajweed_color';

    const verseKeys = arabicBlock.ayahs.map((a) => `${surahNumber}:${a.numberInSurah}`);
    const qcomTafsirMap =
      tOpt && tOpt.provider === 'quran_com' && tOpt.qcomId
        ? await fetchQcomTafsirForVerseKeys(tOpt.qcomId, verseKeys)
        : new Map<string, string>();

    const verses: LibraryVerseItem[] = arabicBlock.ayahs.map((a, idx) => {
      const qTr = qcomTransMap.get(a.numberInSurah) ?? {};
      const key = `${surahNumber}:${a.numberInSurah}`;

      const primaryText =
        pOpt && pOpt.id !== 'none'
          ? pOpt.provider === 'alquran_cloud'
            ? byId.get(pOpt.id)?.ayahs[idx]?.text
            : pOpt.qcomId
              ? qTr[pOpt.qcomId]
              : undefined
          : undefined;

      const secondaryText =
        sOpt && sOpt.id !== 'none'
          ? sOpt.provider === 'alquran_cloud'
            ? byId.get(sOpt.id)?.ayahs[idx]?.text
            : sOpt.qcomId
              ? qTr[sOpt.qcomId]
              : undefined
          : undefined;

      const tafsirText =
        tOpt && tOpt.id !== 'none'
          ? tOpt.provider === 'alquran_cloud'
            ? byId.get(tOpt.id)?.ayahs[idx]?.text
            : qcomTafsirMap.get(key)
          : undefined;

      const cleanedArabic = cleanArabicForDisplay(a.text, options.calligraphy, surahNumber, a.numberInSurah);

      return {
        globalNumber: a.number,
        surahNumber,
        surahArabicName: surahMeta.name ?? '',
        surahFrenchName: surahMeta.englishName ?? `Sourate ${surahNumber}`,
        numberInSurah: a.numberInSurah,
        page: a.page,
        juz: a.juz,
        hizbQuarter: a.hizbQuarter,
        arabic: cleanedArabic,
        tajweedRaw: isTajweed ? cleanedArabic : undefined,
        primaryTranslation: primaryText,
        secondaryTranslation: secondaryText,
        transliteration: options.showTransliteration ? byId.get('en.transliteration')?.ayahs[idx]?.text : undefined,
        wordByWordRaw: options.showWordByWord ? byId.get('quran-wordbyword')?.ayahs[idx]?.text : undefined,
        tafsirText,
      };
    });

    return {
      surahNumber,
      arabicName: surahMeta.name ?? '',
      englishName: surahMeta.englishName ?? `Sourate ${surahNumber}`,
      revelationType: (surahMeta as { revelationType?: string }).revelationType ?? 'Meccan',
      verses,
      fromOffline: false,
    };
  } catch (err) {
    if (offlineKey) {
      const cached = await getOfflineEdition(offlineKey);
      if (cached) {
        return {
          surahNumber,
          arabicName: cached.verses[0]?.surahArabicName ?? '',
          englishName: cached.meta.surahName,
          revelationType: '',
          verses: cached.verses,
          fromOffline: true,
        };
      }
    }
    throw err;
  }
}

export async function fetchLibraryPage(
  pageNumber: number,
  options: LibraryFetchOptions,
): Promise<{
  pageNumber: number;
  juz: number;
  verses: LibraryVerseItem[];
}> {
  const safePage = Math.max(1, Math.min(604, Math.round(pageNumber)));
  const arabicId = getCalligraphyEdition(options.calligraphy);
  const pOpt = findTranslationOption(options.primaryTranslation);
  const sOpt = findTranslationOption(options.secondaryTranslation);
  const tOpt = findTafsirOption(options.tafsirId);

  const alqIds: string[] = [arabicId];
  const qcomTransIds: number[] = [];

  if (pOpt && pOpt.id !== 'none') {
    if (pOpt.provider === 'alquran_cloud') alqIds.push(pOpt.id);
    else if (pOpt.qcomId) qcomTransIds.push(pOpt.qcomId);
  }
  if (sOpt && sOpt.id !== 'none' && sOpt.id !== pOpt?.id) {
    if (sOpt.provider === 'alquran_cloud') alqIds.push(sOpt.id);
    else if (sOpt.qcomId) qcomTransIds.push(sOpt.qcomId);
  }
  if (options.showTransliteration) alqIds.push('en.transliteration');
  if (options.showWordByWord) alqIds.push('quran-wordbyword');
  if (tOpt && tOpt.id !== 'none' && tOpt.provider === 'alquran_cloud') {
    alqIds.push(tOpt.id);
  }

  const uniqueAlqIds = Array.from(new Set(alqIds));

  const [alqResults, qcomTransMap] = await Promise.all([
    Promise.all(
      uniqueAlqIds.map(async (id) => {
        const json = await fetchJsonWithTimeout<{ data?: AlQuranEditionBlock }>(
          `${ALQURAN_BASE}/page/${safePage}/${id}`,
        );
        return { id, block: json.data };
      }),
    ),
    fetchQcomTranslationsByPage(safePage, qcomTransIds),
  ]);

  const byId = new Map<string, AlQuranEditionBlock>();
  for (const r of alqResults) {
    if (r.block) byId.set(r.id, r.block);
  }

  const arabicBlock = byId.get(arabicId);
  if (!arabicBlock || !Array.isArray(arabicBlock.ayahs) || arabicBlock.ayahs.length === 0) {
    throw new Error(`Page ${safePage} indisponible.`);
  }

  const isTajweed = options.calligraphy === 'tajweed_color';
  const verseKeys = arabicBlock.ayahs.map((a) => `${a.surah?.number ?? 1}:${a.numberInSurah}`);
  const qcomTafsirMap =
    tOpt && tOpt.provider === 'quran_com' && tOpt.qcomId
      ? await fetchQcomTafsirForVerseKeys(tOpt.qcomId, verseKeys)
      : new Map<string, string>();

  const verses: LibraryVerseItem[] = arabicBlock.ayahs.map((a, idx) => {
    const sNum = a.surah?.number ?? 1;
    const key = `${sNum}:${a.numberInSurah}`;
    const qTr = qcomTransMap.get(key) ?? {};

    const primaryText =
      pOpt && pOpt.id !== 'none'
        ? pOpt.provider === 'alquran_cloud'
          ? byId.get(pOpt.id)?.ayahs[idx]?.text
          : pOpt.qcomId
            ? qTr[pOpt.qcomId]
            : undefined
        : undefined;

    const secondaryText =
      sOpt && sOpt.id !== 'none'
        ? sOpt.provider === 'alquran_cloud'
          ? byId.get(sOpt.id)?.ayahs[idx]?.text
          : sOpt.qcomId
            ? qTr[sOpt.qcomId]
            : undefined
        : undefined;

    const tafsirText =
      tOpt && tOpt.id !== 'none'
        ? tOpt.provider === 'alquran_cloud'
          ? byId.get(tOpt.id)?.ayahs[idx]?.text
          : qcomTafsirMap.get(key)
        : undefined;

    const cleanedArabic = cleanArabicForDisplay(a.text, options.calligraphy, sNum, a.numberInSurah);

    return {
      globalNumber: a.number,
      surahNumber: sNum,
      surahArabicName: a.surah?.name ?? '',
      surahFrenchName: a.surah?.englishName ?? `Sourate ${sNum}`,
      numberInSurah: a.numberInSurah,
      page: a.page,
      juz: a.juz,
      hizbQuarter: a.hizbQuarter,
      arabic: cleanedArabic,
      tajweedRaw: isTajweed ? cleanedArabic : undefined,
      primaryTranslation: primaryText,
      secondaryTranslation: secondaryText,
      transliteration: options.showTransliteration ? byId.get('en.transliteration')?.ayahs[idx]?.text : undefined,
      wordByWordRaw: options.showWordByWord ? byId.get('quran-wordbyword')?.ayahs[idx]?.text : undefined,
      tafsirText,
    };
  });

  return {
    pageNumber: safePage,
    juz: verses[0]?.juz ?? 1,
    verses,
  };
}

export async function fetchEditionPreviewVerse(edition: QuranEditionDefinition): Promise<{
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  ayahNumber: number;
  pageNumber: number;
  arabic: string;
  tajweedRaw?: string;
  translation?: string;
  translationLabel?: string;
}> {
  const ref = `${edition.previewSurah}:${edition.previewAyah}`;
  const arabicId = getCalligraphyEdition(edition.defaultCalligraphy);
  const pOpt = findTranslationOption(edition.defaultPrimaryTranslation);
  const alqIds = [arabicId];
  if (pOpt && pOpt.id !== 'none' && pOpt.provider === 'alquran_cloud') {
    alqIds.push(pOpt.id);
  }
  const json = await fetchJsonWithTimeout<{
    data?: Array<{
      numberInSurah: number;
      page: number;
      text: string;
      surah: { number: number; name: string; englishName: string };
    }>;
  }>(`${ALQURAN_BASE}/ayah/${ref}/editions/${alqIds.join(',')}`);

  const arr = json.data;
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error('Prévisualisation indisponible.');
  }
  const ar = arr[0];
  const tr = arr[1];
  const isTajweed = edition.defaultCalligraphy === 'tajweed_color';
  const cleanedArabic = cleanArabicForDisplay(ar.text, edition.defaultCalligraphy, ar.surah.number, ar.numberInSurah);

  return {
    surahNumber: ar.surah.number,
    surahName: ar.surah.englishName,
    surahArabicName: ar.surah.name,
    ayahNumber: ar.numberInSurah,
    pageNumber: ar.page,
    arabic: cleanedArabic,
    tajweedRaw: isTajweed ? cleanedArabic : undefined,
    translation: tr?.text,
    translationLabel: tr ? pOpt?.label : undefined,
  };
}

export async function searchQuranFullText(
  keyword: string,
  primaryTranslationId: string,
): Promise<{ count: number; results: QuranSearchResult[] }> {
  const trimmed = keyword.trim();
  if (trimmed.length < 2) return { count: 0, results: [] };

  const hasArabic = /[\u0600-\u06FF]/.test(trimmed);
  const pOpt = findTranslationOption(primaryTranslationId);
  const searchEdition = hasArabic
    ? 'quran-simple-enhanced'
    : pOpt && pOpt.id !== 'none' && pOpt.provider === 'alquran_cloud'
      ? pOpt.id
      : 'fr.hamidullah';

  const editionLabel = hasArabic
    ? 'Texte arabe (Imla’i)'
    : QURAN_TRANSLATIONS.find((t) => t.id === searchEdition)?.label ?? searchEdition;

  const json = await fetchJsonWithTimeout<{
    data?: {
      count?: number;
      matches?: Array<{
        numberInSurah: number;
        text: string;
        surah: { number: number; name: string; englishName: string };
      }>;
    };
  }>(`${ALQURAN_BASE}/search/${encodeURIComponent(trimmed)}/all/${searchEdition}`);

  const matches = json.data?.matches ?? [];
  const mapped: QuranSearchResult[] = matches.map((m) => ({
    surahNumber: m.surah.number,
    surahName: m.surah.englishName,
    surahArabicName: m.surah.name,
    numberInSurah: m.numberInSurah,
    text: m.text.replace(/^\uFEFF/, ''),
    editionLabel,
  }));

  return {
    count: json.data?.count ?? mapped.length,
    results: sanitizeSearchResults(mapped, 40),
  };
}

export async function downloadEditionSurahOffline(
  edition: QuranEditionDefinition,
  surahNumber: number,
  options: LibraryFetchOptions,
): Promise<OfflineEditionMeta> {
  const data = await fetchLibrarySurah(surahNumber, { ...options, editionId: edition.id });
  const key = buildOfflineEditionKey(edition.id, options.calligraphy, surahNumber);
  const sizeBytes = new TextEncoder().encode(JSON.stringify(data.verses)).length;
  const meta: OfflineEditionMeta = {
    key,
    editionId: edition.id,
    editionTitle: edition.title,
    calligraphy: options.calligraphy,
    surahNumber,
    surahName: data.englishName,
    ayahCount: data.verses.length,
    primaryTranslation: options.primaryTranslation,
    sourceName: edition.sourceName,
    sizeBytes,
    savedAt: new Date().toISOString(),
  };
  await saveOfflineEdition(meta, data.verses);
  return meta;
}

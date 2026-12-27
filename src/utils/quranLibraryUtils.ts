import type { QuranCollectionId, QuranEditionDefinition, QuranLibraryPrefs, QuranSearchResult } from '../types';

export interface TajweedSegment {
  text: string;
  ruleCode: string | null; // e.g. 'h', 'l', 'n', 'p', 'm', 'q', 'g', 'f', 'i', 'a', 'c', 'd', 'o', 's', 'u', 'w'
}

export interface TajweedLegendItem {
  code: string;
  label: string;
  description: string;
  colorLight: string;
  colorDark: string;
}

export const TAJWEED_LEGEND: TajweedLegendItem[] = [
  { code: 'h', label: 'Hamzat al-Wasl', description: 'Muette en liaison continue', colorLight: '#8B8E93', colorDark: '#9CA3AF' },
  { code: 'l', label: 'Lam solaire (Shamsiya)', description: 'Assimilée à la lettre suivante', colorLight: '#8B8E93', colorDark: '#9CA3AF' },
  { code: 's', label: 'Lettre muette', description: 'Écrite mais non prononcée', colorLight: '#9CA3AF', colorDark: '#8E9791' },
  { code: 'n', label: 'Madd normal (2 t.)', description: 'Prolongation naturelle', colorLight: '#C77A1A', colorDark: '#F0AE54' },
  { code: 'p', label: 'Madd permis (2/4/6 t.)', description: 'Allongement à l’arrêt (ʿArid)', colorLight: '#B45309', colorDark: '#F59E0B' },
  { code: 'o', label: 'Madd obligatoire (4/5 t.)', description: 'Prolongation liée ou séparée', colorLight: '#9F1239', colorDark: '#FB7185' },
  { code: 'm', label: 'Madd nécessaire (6 t.)', description: 'Prolongation Lazim', colorLight: '#7F1D1D', colorDark: '#F87171' },
  { code: 'q', label: 'Qalqala', description: 'Rebond de la lettre', colorLight: '#0369A1', colorDark: '#38BDF8' },
  { code: 'g', label: 'Ghunna', description: 'Nasalisation (2 temps)', colorLight: '#047857', colorDark: '#34D399' },
  { code: 'f', label: 'Ikhfa', description: 'Dissimulation nasalisée', colorLight: '#0F766E', colorDark: '#2DD4BF' },
  { code: 'c', label: 'Ikhfa Shafawi', description: 'Dissimulation labiale (Mim)', colorLight: '#0E7490', colorDark: '#22D3EE' },
  { code: 'i', label: 'Iqlab', description: 'Conversion en Mim nasalisé', colorLight: '#6D28D9', colorDark: '#A78BFA' },
  { code: 'a', label: 'Idgham avec Ghunna', description: 'Fusion avec nasalisation', colorLight: '#15803D', colorDark: '#4ADE80' },
  { code: 'u', label: 'Idgham sans Ghunna', description: 'Fusion complète sans nasalisation', colorLight: '#52525B', colorDark: '#A1A1AA' },
  { code: 'w', label: 'Idgham Shafawi', description: 'Fusion de deux Mim', colorLight: '#0D9488', colorDark: '#5EEAD4' },
  { code: 'd', label: 'Idgham Mutajanisayn', description: 'Fusion de lettres proches', colorLight: '#475569', colorDark: '#94A3B8' },
];

const TAJWEED_BY_CODE = new Map(TAJWEED_LEGEND.map((item) => [item.code, item]));

export function getTajweedRuleInfo(code: string | null): TajweedLegendItem | null {
  if (!code) return null;
  return TAJWEED_BY_CODE.get(code) ?? null;
}

/**
 * Pure parser for Al-Quran Cloud `quran-tajweed` markup:
 * e.g. `بِسْمِ [h:1[ٱ]للَّهِ [h:2[ٱ][l[ل]رَّحْمَ[n[ـٰ]نِ`
 * Preserves every single Arabic character verbatim with ZERO HTML injection.
 */
export function parseTajweedSegments(raw: string): TajweedSegment[] {
  const cleaned = raw.replace(/^\uFEFF/, '');
  const segments: TajweedSegment[] = [];
  const pattern = /\[([a-zA-Z])(?::\d+)?\[([^\]]*)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: cleaned.slice(lastIndex, match.index), ruleCode: null });
    }
    if (match[2].length > 0) {
      segments.push({ text: match[2], ruleCode: match[1].toLowerCase() });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < cleaned.length) {
    segments.push({ text: cleaned.slice(lastIndex), ruleCode: null });
  }

  // Fallback: if unexpected unclosed brackets exist, return verbatim without stripping letters
  return segments.length > 0 ? segments : [{ text: cleaned, ruleCode: null }];
}

/**
 * Safely strips inline `<sup foot_note=...>1</sup>` footnotes and basic HTML tags
 * from Quran.com v4 translations/tafsirs into clean plain text (zero innerHTML!).
 */
export function stripHtmlToPlainText(raw: string): string {
  return raw
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface WordByWordEntry {
  arabic: string;
  gloss: string;
}

/**
 * Parses Al-Quran Cloud `quran-wordbyword` format:
 * e.g. `بِسْمِ|In (the) name|112|146|1$ٱللَّهِ|(of) Allah,|86|153|2$`
 */
export function parseWordByWordEntries(raw: string): WordByWordEntry[] {
  if (!raw) return [];
  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];
  return cleaned
    .split('$')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const parts = chunk.split('|');
      return {
        arabic: (parts[0] ?? '').trim(),
        gloss: (parts[1] ?? '').trim(),
      };
    })
    .filter((entry) => entry.arabic.length > 0);
}

export type LibrarySearchIntent =
  | { type: 'empty' }
  | { type: 'ayah'; surah: number; ayah: number }
  | { type: 'page'; page: number }
  | { type: 'surah'; surah: number }
  | { type: 'keyword'; keyword: string };

/**
 * Parses user search input in the Quran Library:
 * - `2:255` or `18 10` -> exact verse lookup
 * - `page 604` / `p.12` / `p 50` -> exact Mushaf page (1..604)
 * - `36` -> surah 36 (1..114)
 * - `150` -> Mushaf page 150 (115..604)
 * - anything else -> keyword full-text search
 */
export function parseLibrarySearchIntent(input: string): LibrarySearchIntent {
  const q = input.trim();
  if (!q) return { type: 'empty' };

  const ayahMatch = q.match(/^(\d{1,3})\s*[:./-]\s*(\d{1,3})$/);
  if (ayahMatch) {
    const surah = Number(ayahMatch[1]);
    const ayah = Number(ayahMatch[2]);
    if (surah >= 1 && surah <= 114 && ayah >= 1 && ayah <= 286) {
      return { type: 'ayah', surah, ayah };
    }
  }

  const pageMatch = q.match(/^(?:page|p\.?|pg\.?)\s*(\d{1,3})$/i);
  if (pageMatch) {
    const page = Number(pageMatch[1]);
    if (page >= 1 && page <= 604) {
      return { type: 'page', page };
    }
  }

  if (/^\d{1,3}$/.test(q)) {
    const num = Number(q);
    if (num >= 1 && num <= 114) return { type: 'surah', surah: num };
    if (num >= 115 && num <= 604) return { type: 'page', page: num };
  }

  return { type: 'keyword', keyword: q };
}

export function filterLibraryEditions(
  editions: QuranEditionDefinition[],
  collection: QuranCollectionId,
  query: string,
): QuranEditionDefinition[] {
  const q = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return editions.filter((ed) => {
    if (collection !== 'all' && !ed.collections.includes(collection)) return false;
    if (!q) return true;
    const haystack = `${ed.title} ${ed.subtitle} ${ed.description} ${ed.origin} ${ed.sourceName}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return haystack.includes(q);
  });
}

export function computeReadingProgress(pagesRead: number[], totalPages = 604): {
  uniquePages: number;
  percentage: number;
} {
  const valid = new Set(pagesRead.filter((p) => Number.isInteger(p) && p >= 1 && p <= totalPages));
  const uniquePages = valid.size;
  const percentage = totalPages > 0 ? Math.min(100, Math.round((uniquePages / totalPages) * 1000) / 10) : 0;
  return { uniquePages, percentage };
}

export function mergePagesRead(existing: number[], addedPage: number): number[] {
  if (!Number.isInteger(addedPage) || addedPage < 1 || addedPage > 604) return existing;
  if (existing.includes(addedPage)) return existing;
  const next = [...existing, addedPage].sort((a, b) => a - b);
  return next.slice(-604);
}

export function sanitizeSearchResults(results: QuranSearchResult[], max = 40): QuranSearchResult[] {
  return results
    .filter((r) => r.surahNumber >= 1 && r.surahNumber <= 114 && r.numberInSurah >= 1)
    .slice(0, max);
}

export const DEFAULT_LIBRARY_PREFS: QuranLibraryPrefs = {
  selectedEditionId: 'uthmani_classic',
  calligraphy: 'uthmani',
  format: 'medium',
  viewMode: 'surah',
  arabicFont: 'scheherazade',
  arabicFontSize: 34,
  translationFontSize: 16,
  lineHeight: 2.25,
  surface: 'theme',
  textColorMode: 'auto',
  primaryTranslation: 'fr.hamidullah',
  secondaryTranslation: 'none',
  sideBySide: false,
  showTransliteration: false,
  showWordByWord: false,
  tafsirId: 'none',
  lastEditionId: 'uthmani_classic',
  lastSurahNumber: 1,
  lastAyahNumber: 1,
  lastPageNumber: 1,
  pagesRead: [1],
};

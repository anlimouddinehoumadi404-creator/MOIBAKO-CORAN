import type {
  CloudReciterDoc,
  CloudRecordingDoc,
  RecitationStyle,
  ReciterEra,
  ReciterMushaf,
  ReciterProfile,
} from '../types';
import { getRiwayaInfo } from '../data/riwayatData';

export interface ReciterFilters {
  query: string;
  country: string; // 'all' | 'non_precise' | country name
  era: 'all' | ReciterEra;
  riwayaId: number | 'all';
  style: 'all' | RecitationStyle;
  surahNumber: number | null;
  completeness: 'all' | 'complete' | 'partial';
  sort: 'featured' | 'alpha-asc' | 'alpha-desc' | 'surahs-desc';
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseSurahList(raw: string): number[] {
  const unique = new Set<number>();
  for (const part of raw.split(',')) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n >= 1 && n <= 114) {
      unique.add(n);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function isSurahAvailable(surahNumbers: number[], surahNumber: number): boolean {
  return surahNumbers.includes(surahNumber);
}

export function getMissingSurahs(surahNumbers: number[]): number[] {
  const set = new Set(surahNumbers);
  const missing: number[] = [];
  for (let i = 1; i <= 114; i += 1) {
    if (!set.has(i)) missing.push(i);
  }
  return missing;
}

export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildSurahAudioUrl(
  mushaf: Pick<ReciterMushaf, 'server' | 'directSurahUrls'>,
  surahNumber: number,
): string | null {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) return null;
  if (mushaf.directSurahUrls && mushaf.directSurahUrls[surahNumber]) {
    const direct = mushaf.directSurahUrls[surahNumber];
    return isSafeHttpsUrl(direct) ? direct : null;
  }
  const base = mushaf.server.trim();
  if (!isSafeHttpsUrl(base)) return null;
  if (/\.mp3(\?.*)?$/i.test(base)) {
    return base;
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${String(surahNumber).padStart(3, '0')}.mp3`;
}

export function inferRecitationStyle(moshafName: string): RecitationStyle {
  const n = normalizeText(moshafName);
  if (n.includes('mojawwad') || n.includes('mujawwad')) return 'Mujawwad';
  if (n.includes('educateur') || n.includes('teacher') || n.includes('muallim')) return 'Muallim';
  if (n.includes('psalmodie') || n.includes('murattal')) return 'Murattal';
  return 'Non précisé';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${Math.round(bytes)} o`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} Ko`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1).replace('.', ',')} Mo`;
  return `${(mb / 1024).toFixed(2).replace('.', ',')} Go`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function dedupeAndMergeReciters(
  apiReciters: ReciterProfile[],
  cloudReciters: CloudReciterDoc[],
  cloudRecordings: CloudRecordingDoc[],
): ReciterProfile[] {
  const byId = new Map<string, ReciterProfile>();
  const idByNormalizedName = new Map<string, string>();

  const registerReciter = (profile: ReciterProfile) => {
    const keyName = normalizeText(profile.name);
    byId.set(profile.id, { ...profile, mushafs: [...profile.mushafs] });
    if (keyName) idByNormalizedName.set(keyName, profile.id);
    for (const alias of profile.aliases) {
      const ak = normalizeText(alias);
      if (ak && !idByNormalizedName.has(ak)) idByNormalizedName.set(ak, profile.id);
    }
  };

  for (const r of apiReciters) {
    registerReciter(r);
  }

  for (const doc of cloudReciters) {
    const existingId = byId.has(doc.id) ? doc.id : idByNormalizedName.get(normalizeText(doc.name));
    if (existingId && byId.has(existingId)) {
      const target = byId.get(existingId)!;
      byId.set(existingId, {
        ...target,
        verifiedCountry: doc.country?.trim() || target.verifiedCountry,
        era: doc.era !== 'non_precise' ? doc.era : target.era,
        biography: doc.biography?.trim() || target.biography,
        photoUrl: doc.photoUrl && isSafeHttpsUrl(doc.photoUrl) ? doc.photoUrl : target.photoUrl,
        ayahReciterId: doc.ayahReciterId?.trim() || target.ayahReciterId,
        sourceName: doc.sourceName || target.sourceName,
        licenseNote: doc.licenseNote || target.licenseNote,
        status: doc.status,
        isCloud: true,
      });
    } else {
      registerReciter({
        id: doc.id,
        name: doc.name.trim(),
        aliases: [],
        verifiedCountry: doc.country?.trim() || undefined,
        era: doc.era,
        biography: doc.biography?.trim() || undefined,
        photoUrl: doc.photoUrl && isSafeHttpsUrl(doc.photoUrl) ? doc.photoUrl : undefined,
        ayahReciterId: doc.ayahReciterId?.trim() || undefined,
        mushafs: [],
        totalMaxSurahs: 0,
        sourceName: doc.sourceName,
        licenseNote: doc.licenseNote,
        status: doc.status,
        isCloud: true,
      });
    }
  }

  for (const rec of cloudRecordings) {
    const target = byId.get(rec.reciterId);
    if (!target || !isSafeHttpsUrl(rec.serverOrUrl)) continue;
    const surahNumbers = Array.from(
      new Set(rec.surahNumbers.filter((n) => Number.isInteger(n) && n >= 1 && n <= 114)),
    ).sort((a, b) => a - b);
    if (surahNumbers.length === 0) continue;

    const { riwayaLabel, qiraaReader } = getRiwayaInfo(rec.rewayaId);
    const isSingleMp3 = /\.mp3(\?.*)?$/i.test(rec.serverOrUrl.trim());
    const directSurahUrls =
      isSingleMp3 && surahNumbers.length === 1
        ? { [surahNumbers[0]]: rec.serverOrUrl.trim() }
        : undefined;

    const mushaf: ReciterMushaf = {
      id: `cloud_m_${rec.id}`,
      label: rec.title.trim() || `${riwayaLabel} · ${rec.style}`,
      rewayaId: rec.rewayaId,
      riwayaLabel,
      qiraaReader,
      style: rec.style,
      server: isSingleMp3 ? rec.serverOrUrl.trim() : rec.serverOrUrl.trim().replace(/\/?$/, '/'),
      directSurahUrls,
      surahNumbers,
      surahTotal: surahNumbers.length,
      isComplete: surahNumbers.length >= 114,
      sourceName: rec.sourceName,
      licenseNote: rec.licenseNote,
      isCloud: true,
    };

    const existingIndex = target.mushafs.findIndex((m) => m.id === mushaf.id);
    if (existingIndex >= 0) {
      target.mushafs[existingIndex] = mushaf;
    } else {
      target.mushafs.push(mushaf);
    }
    target.totalMaxSurahs = Math.max(
      target.totalMaxSurahs,
      ...target.mushafs.map((m) => m.surahTotal),
    );
  }

  return Array.from(byId.values());
}

export function filterAndSortReciters(
  reciters: ReciterProfile[],
  filters: ReciterFilters,
): ReciterProfile[] {
  const q = normalizeText(filters.query);

  const filtered = reciters.filter((reciter) => {
    if (q) {
      const hay = [
        reciter.name,
        reciter.englishName ?? '',
        reciter.verifiedCountry ?? '',
        ...reciter.aliases,
        ...reciter.mushafs.map((m) => `${m.riwayaLabel} ${m.qiraaReader} ${m.style}`),
      ]
        .map(normalizeText)
        .join(' ');
      if (!hay.includes(q)) return false;
    }

    if (filters.country !== 'all') {
      if (filters.country === 'non_precise') {
        if (reciter.verifiedCountry) return false;
      } else if (reciter.verifiedCountry !== filters.country) {
        return false;
      }
    }

    if (filters.era !== 'all' && reciter.era !== filters.era) return false;

    const matchingMushafs = reciter.mushafs.filter((m) => {
      if (filters.riwayaId !== 'all' && m.rewayaId !== filters.riwayaId) return false;
      if (filters.style !== 'all' && m.style !== filters.style) return false;
      if (filters.surahNumber !== null && !m.surahNumbers.includes(filters.surahNumber)) return false;
      if (filters.completeness === 'complete' && !m.isComplete) return false;
      if (filters.completeness === 'partial' && m.isComplete) return false;
      return true;
    });

    const hasMushafFilter =
      filters.riwayaId !== 'all' ||
      filters.style !== 'all' ||
      filters.surahNumber !== null ||
      filters.completeness !== 'all';

    if (hasMushafFilter && matchingMushafs.length === 0) return false;
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (filters.sort === 'alpha-asc') {
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    }
    if (filters.sort === 'alpha-desc') {
      return b.name.localeCompare(a.name, 'fr', { sensitivity: 'base' });
    }
    if (filters.sort === 'surahs-desc') {
      if (b.totalMaxSurahs !== a.totalMaxSurahs) return b.totalMaxSurahs - a.totalMaxSurahs;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    }
    // featured: ranked verified reciters first, then complete mushafs, then A-Z
    const ra = a.featuredRank ?? 9999;
    const rb = b.featuredRank ?? 9999;
    if (ra !== rb) return ra - rb;
    if (b.totalMaxSurahs !== a.totalMaxSurahs) return b.totalMaxSurahs - a.totalMaxSurahs;
    return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  });

  return sorted;
}

export function validateReciterDraft(draft: {
  name: string;
  country: string;
  biography: string;
  photoUrl: string;
  sourceName: string;
  licenseNote: string;
}): string | null {
  if (draft.name.trim().length < 2 || draft.name.trim().length > 160) {
    return 'Le nom complet doit contenir entre 2 et 160 caractères.';
  }
  if (draft.country.trim().length > 80) {
    return 'Le pays ne doit pas dépasser 80 caractères.';
  }
  if (draft.biography.trim().length > 3000) {
    return 'La biographie ne doit pas dépasser 3000 caractères.';
  }
  if (draft.photoUrl.trim() && !isSafeHttpsUrl(draft.photoUrl)) {
    return 'L’URL de la photographie doit commencer par https://.';
  }
  if (draft.sourceName.trim().length < 2 || draft.sourceName.trim().length > 200) {
    return 'La source doit contenir entre 2 et 200 caractères.';
  }
  if (draft.licenseNote.trim().length < 2 || draft.licenseNote.trim().length > 400) {
    return 'La mention de droits d’utilisation doit contenir entre 2 et 400 caractères.';
  }
  return null;
}

export function validateRecordingDraft(draft: {
  reciterId: string;
  title: string;
  serverOrUrl: string;
  surahNumbers: number[];
  sourceName: string;
  licenseNote: string;
}): string | null {
  if (!draft.reciterId.trim()) {
    return 'Sélectionnez ou indiquez un identifiant de récitateur.';
  }
  if (draft.title.trim().length < 2 || draft.title.trim().length > 160) {
    return 'Le titre de l’enregistrement doit contenir entre 2 et 160 caractères.';
  }
  if (!isSafeHttpsUrl(draft.serverOrUrl)) {
    return 'L’URL audio ou serveur doit être une adresse HTTPS valide.';
  }
  if (!Array.isArray(draft.surahNumbers) || draft.surahNumbers.length === 0) {
    return 'Indiquez au moins une sourate valide (1 à 114).';
  }
  if (draft.sourceName.trim().length < 2 || draft.sourceName.trim().length > 200) {
    return 'La source doit contenir entre 2 et 200 caractères.';
  }
  if (draft.licenseNote.trim().length < 2 || draft.licenseNote.trim().length > 400) {
    return 'La mention de droits d’utilisation doit contenir entre 2 et 400 caractères.';
  }
  return null;
}

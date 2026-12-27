export interface InvocationReciter {
  id: string;
  name: string;
  arabicName?: string;
  voiceLabel: string;
  sourceName: string;
  provider: 'hisnmuslim' | 'everyayah';
  everyAyahFolder?: string;
  bitrateLabel: string;
}

export interface InvocationAudioSpec {
  invocationId: string;
  kind: 'hisn' | 'quran' | 'hybrid';
  hisnAudioId?: number;
  hisnNote?: string;
  /** EveryAyah SSSAAA keys (e.g. ['002201'] or ['043013', '043014']) */
  quranKeys?: string[];
  quranNote?: string;
}

export interface InvocationAudioSegment {
  key: string;
  url: string;
  label?: string;
}

export interface ResolvedInvocationAudio {
  invocationId: string;
  reciter: InvocationReciter;
  segments: InvocationAudioSegment[];
  sourceName: string;
  note?: string;
  offlineKey: string;
  offlineSupported: boolean;
}

export const DEFAULT_INVOCATION_AUDIO_PREFS = {
  preferredReciterId: 'alafasy',
  volume: 1,
  playbackRate: 1,
  autoPlay: false,
  repeatOne: false,
};

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/**
 * Catalogue des récitateurs authentiques dont les fichiers audio MP3 réels
 * (HTTP 200, audio/mpeg, CORS activé) ont été vérifiés pour les invocations et douas.
 */
export const INVOCATION_RECITERS: InvocationReciter[] = [
  {
    id: 'hisn_durayhim',
    name: 'Hamad Al-Durayhim',
    arabicName: 'حمد الدريهم',
    voiceLabel: 'Voix posée et claire · Hisn al-Muslim',
    sourceName: 'Hisn al-Muslim — hisnmuslim.com',
    provider: 'hisnmuslim',
    bitrateLabel: 'MP3',
  },
  {
    id: 'alafasy',
    name: 'Mishary Rashid Alafasy',
    arabicName: 'مشاري راشد العفاسي',
    voiceLabel: 'Voix douce et mélodique · Murattal',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Alafasy_128kbps',
    bitrateLabel: '128 kbps',
  },
  {
    id: 'husary',
    name: 'Mahmoud Khalil Al-Husary',
    arabicName: 'محمود خليل الحصري',
    voiceLabel: 'Tajwid clair et pédagogique · Murattal',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Husary_128kbps',
    bitrateLabel: '128 kbps',
  },
  {
    id: 'abdulbasit',
    name: 'Abdel Basit Abd es-Samad',
    arabicName: 'عبد الباسط عبد الصمد',
    voiceLabel: 'Voix ample et solennelle · Murattal',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Abdul_Basit_Murattal_192kbps',
    bitrateLabel: '192 kbps',
  },
  {
    id: 'minshawi',
    name: 'Muhammad Siddiq Al-Minshawi',
    arabicName: 'محمد صديق المنشاوي',
    voiceLabel: 'Récitation posée et recueillie · Murattal',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Minshawy_Murattal_128kbps',
    bitrateLabel: '128 kbps',
  },
  {
    id: 'maher',
    name: 'Maher Al-Muaiqly',
    arabicName: 'ماهر المعيقلي',
    voiceLabel: 'Voix fluide · Imam de La Mecque',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'MaherAlMuaiqly128kbps',
    bitrateLabel: '128 kbps',
  },
  {
    id: 'sudais',
    name: 'Abdul Rahman Al-Sudais',
    arabicName: 'عبد الرحمن السديس',
    voiceLabel: 'Voix vibrante · Imam de La Mecque',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Abdurrahmaan_As-Sudais_192kbps',
    bitrateLabel: '192 kbps',
  },
  {
    id: 'shuraim',
    name: 'Saud Al-Shuraim',
    arabicName: 'سعود الشريم',
    voiceLabel: 'Voix ferme et cadencée · La Mecque',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Saood_ash-Shuraym_128kbps',
    bitrateLabel: '128 kbps',
  },
  {
    id: 'dosari',
    name: 'Yasser Al-Dosari',
    arabicName: 'ياسر الدوسري',
    voiceLabel: 'Voix expressive · Imam de La Mecque',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Yasser_Ad-Dussary_128kbps',
    bitrateLabel: '128 kbps',
  },
  {
    id: 'hudhaify',
    name: 'Ali Al-Hudhaifi',
    arabicName: 'علي الحذيفي',
    voiceLabel: 'Voix grave et mesurée · Médine',
    sourceName: 'EveryAyah.com',
    provider: 'everyayah',
    everyAyahFolder: 'Hudhaify_128kbps',
    bitrateLabel: '128 kbps',
  },
];

const RECITER_BY_ID = new Map(INVOCATION_RECITERS.map((r) => [r.id, r]));
const QURAN_RECITERS = INVOCATION_RECITERS.filter((r) => r.provider === 'everyayah');
const HISN_RECITER = RECITER_BY_ID.get('hisn_durayhim')!;

/**
 * Correspondance vérifiée mot-pour-mot entre chaque invocation/doua et son audio arabe réel.
 */
export const INVOCATION_AUDIO_MAP: Record<string, InvocationAudioSpec> = {
  // --- 10 invocations authentiques existantes ---
  'inv-sayyid-istighfar': {
    invocationId: 'inv-sayyid-istighfar',
    kind: 'hisn',
    hisnAudioId: 79,
  },
  'inv-protection-nom': {
    invocationId: 'inv-protection-nom',
    kind: 'hisn',
    hisnAudioId: 86,
  },
  'inv-soir-refuge': {
    invocationId: 'inv-soir-refuge',
    kind: 'hisn',
    hisnAudioId: 97,
  },
  'inv-subhanallah-bihamdihi': {
    invocationId: 'inv-subhanallah-bihamdihi',
    kind: 'hisn',
    hisnAudioId: 91,
  },
  'inv-rabbana-dunya': {
    invocationId: 'inv-rabbana-dunya',
    kind: 'quran',
    quranKeys: ['002201'],
    quranNote: 'Verset complet : Al-Baqarah (2:201).',
  },
  'inv-science-utile': {
    invocationId: 'inv-science-utile',
    kind: 'hisn',
    hisnAudioId: 73,
  },
  'inv-voyage': {
    invocationId: 'inv-voyage',
    kind: 'hybrid',
    quranKeys: ['043013', '043014'],
    quranNote: 'Versets complets : Az-Zukhruf (43:13-14).',
    hisnAudioId: 207,
    hisnNote: 'Version complète du voyage (Hisn al-Muslim n° 207, incluant les takbir et la suite prophétique).',
  },
  'inv-repas-apres': {
    invocationId: 'inv-repas-apres',
    kind: 'hisn',
    hisnAudioId: 180,
  },
  'inv-parents': {
    invocationId: 'inv-parents',
    kind: 'quran',
    quranKeys: ['017024'],
    quranNote: 'Verset complet : Al-Isra (17:24).',
  },
  'inv-mosquee-entree': {
    invocationId: 'inv-mosquee-entree',
    kind: 'hisn',
    hisnAudioId: 20,
    hisnNote: 'Formule complète d’entrée à la mosquée (Hisn al-Muslim n° 20), incluant « Allahumma iftah li abwaba rahmatik ».',
  },
  // --- Catégories complémentaires authentiques (audio Hisn al-Muslim vérifié HTTP 200 audio/mpeg) ---
  'inv-sommeil-bismika': {
    invocationId: 'inv-sommeil-bismika',
    kind: 'hisn',
    hisnAudioId: 105,
  },
  'inv-reveil-hamd': {
    invocationId: 'inv-reveil-hamd',
    kind: 'hisn',
    hisnAudioId: 1,
  },
  'inv-repas-avant': {
    invocationId: 'inv-repas-avant',
    kind: 'hisn',
    hisnAudioId: 178,
    hisnNote: 'Hadith complet avant le repas et en cas d’oubli (Hisn al-Muslim n° 178).',
  },
  'inv-repas-oubli': {
    invocationId: 'inv-repas-oubli',
    kind: 'hisn',
    hisnAudioId: 178,
    hisnNote: 'Hadith complet incluant « Bismillahi fi awwalihi wa akhirihi » (Hisn al-Muslim n° 178).',
  },
  'inv-difficulte-detresse': {
    invocationId: 'inv-difficulte-detresse',
    kind: 'hisn',
    hisnAudioId: 122,
  },
  'inv-difficulte-ya-hayyu': {
    invocationId: 'inv-difficulte-ya-hayyu',
    kind: 'hisn',
    hisnAudioId: 88,
    hisnNote: 'Formule complète (Hisn al-Muslim n° 88) : « Ya Hayyu Ya Qayyum birahmatika astaghith, aslih li sha’ni kullahu wa la takilni ila nafsi tarfata ‘ayn ».',
  },

  // --- 7 douas coraniques authentiques (Rabbana / Prophètes) ---
  'doua-baqarah-286': {
    invocationId: 'doua-baqarah-286',
    kind: 'quran',
    quranKeys: ['002286'],
    quranNote: 'Verset complet : Al-Baqarah (2:286).',
  },
  'doua-imran-8': {
    invocationId: 'doua-imran-8',
    kind: 'quran',
    quranKeys: ['003008'],
    quranNote: 'Verset complet : Al-Imran (3:8).',
  },
  'doua-taha-114': {
    invocationId: 'doua-taha-114',
    kind: 'quran',
    quranKeys: ['020114'],
    quranNote: 'Verset complet : Ta-Ha (20:114).',
  },
  'doua-yunus-87': {
    invocationId: 'doua-yunus-87',
    kind: 'quran',
    quranKeys: ['021087'],
    quranNote: 'Verset complet : Al-Anbiya (21:87).',
  },
  'doua-furqan-74': {
    invocationId: 'doua-furqan-74',
    kind: 'quran',
    quranKeys: ['025074'],
    quranNote: 'Verset complet : Al-Furqan (25:74).',
  },
  'doua-baqarah-250': {
    invocationId: 'doua-baqarah-250',
    kind: 'quran',
    quranKeys: ['002250'],
    quranNote: 'Verset complet : Al-Baqarah (2:250).',
  },
  'doua-hashr-10': {
    invocationId: 'doua-hashr-10',
    kind: 'quran',
    quranKeys: ['059010'],
    quranNote: 'Verset complet : Al-Hashr (59:10).',
  },
};

export function getInvocationAudioSpec(invocationId: string): InvocationAudioSpec | null {
  return INVOCATION_AUDIO_MAP[invocationId] ?? null;
}

export function getAvailableRecitersForInvocation(invocationId: string): InvocationReciter[] {
  const spec = getInvocationAudioSpec(invocationId);
  if (!spec) return [];
  if (spec.kind === 'hisn') return [HISN_RECITER];
  if (spec.kind === 'quran') return QURAN_RECITERS;
  // hybrid: Quran reciters first, then Hisn al-Muslim full prophetic version
  return [...QURAN_RECITERS, HISN_RECITER];
}

export function resolvePreferredReciterForInvocation(
  invocationId: string,
  preferredReciterId: string,
): InvocationReciter | null {
  const available = getAvailableRecitersForInvocation(invocationId);
  if (available.length === 0) return null;
  const match = available.find((r) => r.id === preferredReciterId);
  return match ?? available[0];
}

export function buildInvocationOfflineKey(invocationId: string, reciterId: string): string {
  return `${invocationId}__${reciterId}`;
}

export function buildInvocationAudioSegments(
  invocationId: string,
  reciterId?: string,
): ResolvedInvocationAudio | null {
  const spec = getInvocationAudioSpec(invocationId);
  if (!spec) return null;

  const reciter = reciterId
    ? resolvePreferredReciterForInvocation(invocationId, reciterId)
    : getAvailableRecitersForInvocation(invocationId)[0] ?? null;

  if (!reciter) return null;

  const offlineKey = buildInvocationOfflineKey(invocationId, reciter.id);

  if (reciter.provider === 'hisnmuslim' && spec.hisnAudioId) {
    return {
      invocationId,
      reciter,
      segments: [
        {
          key: `${offlineKey}_0`,
          url: `https://www.hisnmuslim.com/audio/ar/${spec.hisnAudioId}.mp3`,
        },
      ],
      sourceName: reciter.sourceName,
      note: spec.hisnNote,
      offlineKey,
      offlineSupported: true,
    };
  }

  if (reciter.provider === 'everyayah' && reciter.everyAyahFolder && spec.quranKeys?.length) {
    const segments: InvocationAudioSegment[] = spec.quranKeys.map((key, idx) => ({
      key: `${offlineKey}_${idx}`,
      url: `https://everyayah.com/data/${reciter.everyAyahFolder}/${key}.mp3`,
      label: spec.quranKeys!.length > 1 ? `Partie ${idx + 1}/${spec.quranKeys!.length}` : undefined,
    }));
    return {
      invocationId,
      reciter,
      segments,
      sourceName: reciter.sourceName,
      note: spec.quranNote,
      offlineKey,
      offlineSupported: true,
    };
  }

  return null;
}

export function formatTimeMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatRemainingTime(currentSeconds: number, durationSeconds: number): string {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return '--:--';
  const remaining = Math.max(0, Math.ceil(durationSeconds - Math.max(0, currentSeconds)));
  return `-${formatTimeMMSS(remaining)}`;
}

export function getNextInvocationIndex(
  currentIndex: number,
  length: number,
  direction: 1 | -1,
  wrap = false,
): number {
  if (length <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= length) return direction === 1 ? 0 : length - 1;
  const candidate = currentIndex + direction;
  if (candidate >= 0 && candidate < length) return candidate;
  if (!wrap) return -1;
  return direction === 1 ? 0 : length - 1;
}

export interface MultiSegmentProgress {
  elapsed: number;
  total: number;
  remaining: number;
  percent: number;
}

/**
 * Computes combined playback progress across 1 or more audio segments
 * (e.g. a 2-verse Quranic dua like 43:13-14).
 */
export function computeMultiSegmentProgress(
  segmentIndex: number,
  segmentCurrentTime: number,
  segmentDuration: number,
  knownDurations: number[],
  totalSegments: number,
): MultiSegmentProgress {
  if (totalSegments <= 1) {
    const total = Number.isFinite(segmentDuration) && segmentDuration > 0 ? segmentDuration : 0;
    const elapsed = Math.max(0, total > 0 ? Math.min(segmentCurrentTime, total) : segmentCurrentTime);
    const remaining = total > 0 ? Math.max(0, total - elapsed) : 0;
    const percent = total > 0 ? Math.min(100, (elapsed / total) * 100) : 0;
    return { elapsed, total, remaining, percent };
  }

  let elapsed = 0;
  let total = 0;
  let allKnown = true;

  for (let i = 0; i < totalSegments; i += 1) {
    const d =
      i === segmentIndex && Number.isFinite(segmentDuration) && segmentDuration > 0
        ? segmentDuration
        : knownDurations[i] ?? 0;

    if (d > 0) {
      total += d;
    } else {
      allKnown = false;
    }

    if (i < segmentIndex) {
      elapsed += d;
    } else if (i === segmentIndex) {
      elapsed += Math.max(0, d > 0 ? Math.min(segmentCurrentTime, d) : segmentCurrentTime);
    }
  }

  if (!allKnown) {
    // Wait until every segment metadata has loaded before locking total duration
    const fallbackTotal = Math.max(total, segmentDuration > 0 ? segmentDuration * totalSegments : 0);
    const remaining = fallbackTotal > 0 ? Math.max(0, fallbackTotal - elapsed) : 0;
    const percent = fallbackTotal > 0 ? Math.min(100, (elapsed / fallbackTotal) * 100) : 0;
    return { elapsed, total: fallbackTotal, remaining, percent };
  }

  const remaining = Math.max(0, total - elapsed);
  const percent = total > 0 ? Math.min(100, (elapsed / total) * 100) : 0;
  return { elapsed, total, remaining, percent };
}

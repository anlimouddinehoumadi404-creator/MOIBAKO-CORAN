import type { AyahItem, CachedSurah, PrayerDayData, ReciterOption, SurahSummary } from '../types';
import { getCachedSurah, getSurahIndex, saveCachedSurah, saveSurahIndex } from './offlineStore';

export const ALQURAN_BASE = 'https://api.alquran.cloud/v1';
export const ALADHAN_BASE = 'https://api.aladhan.com/v1';

export const RECITERS: ReciterOption[] = [
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', style: 'Murattal', bitrate: 128 },
  { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary', style: 'Murattal (Tajwid clair)', bitrate: 128 },
  { id: 'ar.abdulbasitmurattal', name: 'Abdel Basit Abd es-Samad', style: 'Murattal', bitrate: 192 },
  { id: 'ar.minshawi', name: 'Muhammad Siddiq Al-Minshawi', style: 'Murattal', bitrate: 128 },
  { id: 'ar.mahermuaiqly', name: 'Maher Al-Muaiqly', style: 'Murattal', bitrate: 128 },
  { id: 'ar.abdurrahmaansudais', name: 'Abdul Rahman Al-Sudais', style: 'Murattal', bitrate: 192 },
  { id: 'ar.saoodshuraym', name: 'Saud Al-Shuraim', style: 'Murattal', bitrate: 64 },
  { id: 'ar.hanirifai', name: 'Hani ar-Rifai', style: 'Murattal', bitrate: 192 },
  { id: 'ar.hudhaify', name: 'Ali Al-Hudhaifi', style: 'Murattal', bitrate: 128 },
  { id: 'ar.husarymujawwad', name: 'Mahmoud Khalil Al-Husary (Mujawwad)', style: 'Mujawwad', bitrate: 128 },
  { id: 'ar.muhammadayyoub', name: 'Muhammad Ayyub', style: 'Murattal', bitrate: 128 },
  { id: 'ar.muhammadjibreel', name: 'Muhammad Jibreel', style: 'Murattal', bitrate: 128 },
  { id: 'ar.abdullahbasfar', name: 'Abdullah Basfar', style: 'Murattal', bitrate: 192 },
  { id: 'ar.ahmedajamy', name: 'Ahmed Al-Ajamy', style: 'Murattal', bitrate: 128 },
  { id: 'ar.shaatree', name: 'Abu Bakr Al-Shatri', style: 'Murattal', bitrate: 128 },
];

export const PRAYER_METHODS = [
  { id: 12, label: 'UOIF — France (12°)' },
  { id: 3, label: 'Ligue Islamique Mondiale (MWL)' },
  { id: 2, label: 'ISNA — Amérique du Nord' },
  { id: 4, label: 'Umm Al-Qura — La Mecque' },
  { id: 5, label: 'Autorité Égyptienne' },
  { id: 1, label: 'Karachi' },
  { id: 13, label: 'Diyanet — Turquie' },
];

export interface PresetCity {
  label: string;
  country: string;
  latitude: number;
  longitude: number;
  defaultMethod: number;
}

export const PRESET_CITIES: PresetCity[] = [
  { label: 'Paris, France', country: 'France', latitude: 48.8566, longitude: 2.3522, defaultMethod: 12 },
  { label: 'Marseille, France', country: 'France', latitude: 43.2965, longitude: 5.3698, defaultMethod: 12 },
  { label: 'Lyon, France', country: 'France', latitude: 45.764, longitude: 4.8357, defaultMethod: 12 },
  { label: 'Moroni, Comores', country: 'Comoros', latitude: -11.7172, longitude: 43.2473, defaultMethod: 3 },
  { label: 'Mamoudzou, Mayotte', country: 'Mayotte', latitude: -12.7806, longitude: 45.2279, defaultMethod: 3 },
  { label: 'Saint-Denis, La Réunion', country: 'Réunion', latitude: -20.8823, longitude: 55.4504, defaultMethod: 3 },
  { label: 'Dakar, Sénégal', country: 'Senegal', latitude: 14.7167, longitude: -17.4677, defaultMethod: 3 },
  { label: 'Casablanca, Maroc', country: 'Morocco', latitude: 33.5731, longitude: -7.5898, defaultMethod: 3 },
  { label: 'Alger, Algérie', country: 'Algeria', latitude: 36.7538, longitude: 3.0588, defaultMethod: 3 },
  { label: 'Tunis, Tunisie', country: 'Tunisia', latitude: 36.8065, longitude: 10.1815, defaultMethod: 3 },
  { label: 'Bruxelles, Belgique', country: 'Belgium', latitude: 50.8503, longitude: 4.3517, defaultMethod: 3 },
  { label: 'Genève, Suisse', country: 'Switzerland', latitude: 46.2044, longitude: 6.1432, defaultMethod: 3 },
  { label: 'Montréal, Canada', country: 'Canada', latitude: 45.5017, longitude: -73.5673, defaultMethod: 2 },
  { label: 'La Mecque, Arabie Saoudite', country: 'Saudi Arabia', latitude: 21.4225, longitude: 39.8262, defaultMethod: 4 },
];

export function getAyahAudioUrls(reciterId: string, globalAyahNumber: number): string[] {
  const reciter = RECITERS.find((r) => r.id === reciterId) ?? RECITERS[0];
  const urls = [
    `https://cdn.islamic.network/quran/audio/${reciter.bitrate}/${reciter.id}/${globalAyahNumber}.mp3`,
  ];
  if (reciter.bitrate !== 64 && reciter.id !== 'ar.minshawi') {
    urls.push(`https://cdn.islamic.network/quran/audio/64/${reciter.id}/${globalAyahNumber}.mp3`);
  }
  if (reciter.bitrate !== 128 && reciter.id !== 'ar.abdulbasitmurattal') {
    urls.push(`https://cdn.islamic.network/quran/audio/128/${reciter.id}/${globalAyahNumber}.mp3`);
  }
  urls.push(`https://cdn.alquran.cloud/media/audio/ayah/${reciter.id}/${globalAyahNumber}`);
  return urls;
}

export function getAyahAudioUrl(reciterId: string, globalAyahNumber: number): string {
  return getAyahAudioUrls(reciterId, globalAyahNumber)[0];
}

// Matches exact Uthmani Basmala (with optional BOM and optional Tajwid shadda on initial Ba, e.g. Surah 95)
const BASMALA_PREFIX_REGEX =
  /^\uFEFF?\s*ب[\u064B-\u065F\u0670]*س[\u064B-\u065F\u0670]*م[\u064B-\u065F\u0670]*\s+[اٱ][\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ه[\u064B-\u065F\u0670]*\s+[اٱ][\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ر[\u064B-\u065F\u0670]*ح[\u064B-\u065F\u0670]*م[\u064B-\u065F\u0670]*ن[\u064B-\u065F\u0670]*\s+[اٱ][\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*ر[\u064B-\u065F\u0670]*ح[\u064B-\u065F\u0670]*ي[\u064B-\u065F\u0670]*م[\u064B-\u065F\u0670]*\s+/u;

export function stripDuplicateBasmala(
  arabicText: string,
  surahNumber: number,
  numberInSurah: number,
): string {
  const cleaned = arabicText.replace(/^\uFEFF/, '');
  if (surahNumber !== 1 && surahNumber !== 9 && numberInSurah === 1) {
    const stripped = cleaned.replace(BASMALA_PREFIX_REGEX, '');
    return stripped.trim().length > 0 ? stripped.trim() : cleaned;
  }
  return cleaned;
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchSurahList(): Promise<SurahSummary[]> {
  try {
    const res = await fetchWithTimeout(`${ALQURAN_BASE}/surah`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { data?: SurahSummary[] };
    if (!Array.isArray(json.data) || json.data.length === 0) {
      throw new Error('Réponse invalide de Al-Quran Cloud');
    }
    await saveSurahIndex(json.data);
    return json.data;
  } catch (err) {
    const cached = await getSurahIndex();
    if (cached) return cached;
    throw err;
  }
}

export async function fetchSurahDetail(surahNumber: number, forceRefresh = false): Promise<CachedSurah> {
  if (!forceRefresh) {
    const cached = await getCachedSurah(surahNumber);
    if (cached && cached.ayahs.length > 0) {
      return {
        ...cached,
        ayahs: cached.ayahs.map((a) => ({
          ...a,
          arabic: stripDuplicateBasmala(a.arabic, cached.number, a.numberInSurah),
        })),
      };
    }
  }

  try {
    const res = await fetchWithTimeout(
      `${ALQURAN_BASE}/surah/${surahNumber}/editions/quran-uthmani,fr.hamidullah,en.transliteration`,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      data?: Array<{
        number: number;
        name: string;
        englishName: string;
        revelationType: string;
        numberOfAyahs: number;
        ayahs: Array<{
          number: number;
          numberInSurah: number;
          text: string;
          juz: number;
          page: number;
        }>;
      }>;
    };

    const editions = json.data;
    if (!Array.isArray(editions) || editions.length < 2) {
      throw new Error('Éditions coraniques incomplètes');
    }

    const arabicEd = editions[0];
    const frenchEd = editions[1];
    const translitEd = editions[2];

    const ayahs: AyahItem[] = arabicEd.ayahs.map((a, idx) => ({
      number: a.number,
      numberInSurah: a.numberInSurah,
      arabic: stripDuplicateBasmala(a.text, arabicEd.number, a.numberInSurah),
      french: frenchEd.ayahs[idx]?.text ?? '',
      transliteration: translitEd?.ayahs[idx]?.text,
      juz: a.juz,
      page: a.page,
      surahNumber: arabicEd.number,
      surahName: arabicEd.name,
      surahFrenchName: arabicEd.englishName,
    }));

    const result: CachedSurah = {
      number: arabicEd.number,
      name: arabicEd.name,
      englishName: arabicEd.englishName,
      revelationType: arabicEd.revelationType,
      numberOfAyahs: arabicEd.numberOfAyahs,
      ayahs,
      savedAt: new Date().toISOString(),
    };

    await saveCachedSurah(result);
    return result;
  } catch (err) {
    const fallback = await getCachedSurah(surahNumber);
    if (fallback) return fallback;
    throw err;
  }
}

export async function fetchDailyAyah(reference = '2:255'): Promise<AyahItem> {
  const res = await fetchWithTimeout(`${ALQURAN_BASE}/ayah/${reference}/editions/quran-uthmani,fr.hamidullah`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: Array<{
      number: number;
      numberInSurah: number;
      text: string;
      juz: number;
      page: number;
      surah: { number: number; name: string; englishName: string };
    }>;
  };
  if (!Array.isArray(json.data) || json.data.length < 2) {
    throw new Error('Verset introuvable');
  }
  const ar = json.data[0];
  const fr = json.data[1];
  return {
    number: ar.number,
    numberInSurah: ar.numberInSurah,
    arabic: stripDuplicateBasmala(ar.text, ar.surah.number, ar.numberInSurah),
    french: fr.text,
    juz: ar.juz,
    page: ar.page,
    surahNumber: ar.surah.number,
    surahName: ar.surah.name,
    surahFrenchName: ar.surah.englishName,
  };
}

export async function fetchPrayerTimes(
  latitude: number,
  longitude: number,
  method: number,
  school: 0 | 1,
): Promise<PrayerDayData> {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();

  const url = `${ALADHAN_BASE}/timings/${dd}-${mm}-${yyyy}?latitude=${encodeURIComponent(
    String(latitude),
  )}&longitude=${encodeURIComponent(String(longitude))}&method=${method}&school=${school}`;

  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: {
      timings: PrayerDayData['timings'];
      date: {
        readable: string;
        hijri: {
          day: string;
          month: { en: string; ar: string };
          year: string;
          weekday: { en: string; ar: string };
        };
      };
      meta: {
        timezone: string;
        method: { name: string };
      };
    };
  };

  if (!json.data?.timings) {
    throw new Error('Horaires de prière indisponibles');
  }

  const h = json.data.date.hijri;
  return {
    timings: json.data.timings,
    readableDate: json.data.date.readable,
    hijriDate: `${h.day} ${h.month.en} ${h.year} H`,
    hijriWeekday: h.weekday.en,
    timezone: json.data.meta.timezone,
    methodName: json.data.meta.method.name,
  };
}

export interface GeocodedCity {
  displayName: string;
  latitude: number;
  longitude: number;
}

export async function geocodeCity(query: string): Promise<GeocodedCity | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const preset = PRESET_CITIES.find((c) => c.label.toLowerCase().includes(trimmed.toLowerCase()));
  if (preset) {
    return { displayName: preset.label, latitude: preset.latitude, longitude: preset.longitude };
  }
  const res = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) return null;
  const results = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
  if (!Array.isArray(results) || results.length === 0) return null;
  return {
    displayName: results[0].display_name.split(',').slice(0, 2).join(','),
    latitude: Number(results[0].lat),
    longitude: Number(results[0].lon),
  };
}

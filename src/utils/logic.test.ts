import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateQiblaBearing,
  calculateDistanceToKaabaKm,
  getCardinalDirectionFr,
  getRelativeQiblaAngle,
} from './qibla';
import {
  buildPrayerSchedule,
  cleanTimeString,
  findNextPrayer,
  formatCountdown,
} from './prayerUtils';
import {
  computeQuizScore,
  filterSurahs,
  sanitizeDocId,
  validateCourseDraft,
  validateInvocationDraft,
  validateQuizDraft,
  validateStoryDraft,
} from './quizEngine';
import { getAyahAudioUrls, stripDuplicateBasmala } from '../lib/islamicApi';
import {
  buildSurahAudioUrl,
  dedupeAndMergeReciters,
  filterAndSortReciters,
  formatBytes,
  formatDuration,
  getMissingSurahs,
  inferRecitationStyle,
  isSurahAvailable,
  parseSurahList,
  validateReciterDraft,
  validateRecordingDraft,
} from './reciterUtils';
import type { ReciterProfile } from '../types';
import {
  computeReadingProgress,
  filterLibraryEditions,
  mergePagesRead,
  parseLibrarySearchIntent,
  parseTajweedSegments,
  parseWordByWordEntries,
  stripHtmlToPlainText,
} from './quranLibraryUtils';
import type { QuranEditionDefinition } from '../types';

test('calculateQiblaBearing computes accurate azimuth from Paris to Kaaba', () => {
  const bearing = calculateQiblaBearing(48.8566, 2.3522);
  assert.ok(bearing > 118 && bearing < 121, `Expected ~119° from Paris, got ${bearing}`);
  assert.equal(getCardinalDirectionFr(bearing), 'Sud-Est');
});

test('calculateQiblaBearing computes accurate azimuth from Moroni (Comoros)', () => {
  const bearing = calculateQiblaBearing(-11.7172, 43.2473);
  assert.ok(bearing > 350 || bearing < 5, `Expected near North from Moroni, got ${bearing}`);
});

test('calculateDistanceToKaabaKm computes great-circle distance from Paris', () => {
  const distance = calculateDistanceToKaabaKm(48.8566, 2.3522);
  assert.ok(distance > 4400 && distance < 4600, `Expected ~4496km, got ${distance}`);
});

test('getRelativeQiblaAngle rotates properly with device heading', () => {
  assert.equal(getRelativeQiblaAngle(120, null), 120);
  assert.equal(getRelativeQiblaAngle(120, 90), 30);
  assert.equal(getRelativeQiblaAngle(30, 90), 300);
});

test('cleanTimeString strips timezone suffix from AlAdhan format', () => {
  assert.equal(cleanTimeString('06:15 (CET)'), '06:15');
  assert.equal(cleanTimeString('5:08'), '05:08');
});

test('findNextPrayer selects upcoming prayer same day and Fajr after Isha', () => {
  const timings = {
    Fajr: '06:10',
    Sunrise: '08:15',
    Dhuhr: '12:55',
    Asr: '15:10',
    Maghrib: '17:20',
    Isha: '19:00',
  };
  const midMorning = new Date('2026-12-20T10:00:00');
  const next1 = findNextPrayer(timings, midMorning);
  assert.equal(next1.key, 'Dhuhr');
  assert.equal(next1.isTomorrow, false);
  assert.equal(formatCountdown(next1.secondsRemaining), '02:55:00');

  const lateNight = new Date('2026-12-20T22:00:00');
  const next2 = findNextPrayer(timings, lateNight);
  assert.equal(next2.key, 'Fajr');
  assert.equal(next2.isTomorrow, true);
  assert.equal(buildPrayerSchedule(timings).length, 6);
});

test('computeQuizScore and validateQuizDraft behave accurately', () => {
  const result = computeQuizScore(
    [
      { id: 'q1', correctIndex: 1 },
      { id: 'q2', correctIndex: 0 },
      { id: 'q3', correctIndex: 2 },
    ],
    { q1: 1, q2: 2, q3: 2 },
  );
  assert.deepEqual(result, { score: 2, total: 3, percentage: 67 });
  assert.equal(validateQuizDraft({ question: 'Combien ?', options: ['5'], correctIndex: 0, explanation: 'Cinq piliers.', sourceRef: 'Muslim' }) !== null, true);
  assert.equal(validateQuizDraft({ question: 'Combien de piliers ?', options: ['4', '5'], correctIndex: 1, explanation: 'Cinq piliers de l’islam.', sourceRef: 'Sahih Muslim 16' }), null);
  assert.equal(sanitizeDocId('ayah 2:255!'), 'ayah_2_255_');
});

test('filterSurahs filters by number, Arabic, API spelling, and natural French spellings', () => {
  const sample = [
    { number: 1, name: 'الفاتحة', englishName: 'Al-Faatiha', englishNameTranslation: 'The Opening', revelationType: 'Meccan' },
    { number: 2, name: 'البقرة', englishName: 'Al-Baqara', englishNameTranslation: 'The Cow', revelationType: 'Medinan' },
    { number: 9, name: 'التوبة', englishName: 'At-Tawba', englishNameTranslation: 'The Repentance', revelationType: 'Medinan' },
    { number: 12, name: 'يوسف', englishName: 'Yusuf', englishNameTranslation: 'Joseph', revelationType: 'Meccan' },
    { number: 36, name: 'يس', englishName: 'Yaseen', englishNameTranslation: 'Yaseen', revelationType: 'Meccan' },
  ];
  assert.equal(filterSurahs(sample, '2', 'ALL')[0].englishName, 'Al-Baqara');
  assert.equal(filterSurahs(sample, '', 'Medinan').length, 2);
  assert.equal(filterSurahs(sample, 'faat', 'Meccan').length, 1);
  assert.equal(filterSurahs(sample, 'Al-Fatiha', 'ALL')[0]?.number, 1);
  assert.equal(filterSurahs(sample, 'Al-Baqarah', 'ALL')[0]?.number, 2);
  assert.equal(filterSurahs(sample, 'At-Tawbah', 'ALL')[0]?.number, 9);
  assert.equal(filterSurahs(sample, 'Youssouf', 'ALL')[0]?.number, 12);
  assert.equal(filterSurahs(sample, 'Yasin', 'ALL')[0]?.number, 36);
  assert.equal(filterSurahs(sample, 'الفاتحة', 'ALL')[0]?.number, 1);
});

test('stripDuplicateBasmala cleans BOM and removes repeated Basmala safely', () => {
  const surah1 = '\uFEFFبِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
  assert.equal(stripDuplicateBasmala(surah1, 1, 1), 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');

  const surah2 = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ';
  assert.equal(stripDuplicateBasmala(surah2, 2, 1), 'الٓمٓ');
  assert.equal(stripDuplicateBasmala(surah2, 2, 2), surah2);

  // Surah 95 has Tajwid shadda on initial Ba
  const surah95 = 'بِّسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ وَٱلتِّينِ وَٱلزَّيْتُونِ';
  assert.equal(stripDuplicateBasmala(surah95, 95, 1), 'وَٱلتِّينِ وَٱلزَّيْتُونِ');

  const surah9 = 'بَرَآءَةٌ مِّنَ ٱللَّهِ';
  assert.equal(stripDuplicateBasmala(surah9, 9, 1), surah9);
});

test('getAyahAudioUrls prioritizes official cdn.islamic.network with reciter bitrate and fallbacks', () => {
  const abdulbasit = getAyahAudioUrls('ar.abdulbasitmurattal', 1);
  assert.equal(abdulbasit[0], 'https://cdn.islamic.network/quran/audio/192/ar.abdulbasitmurattal/1.mp3');
  assert.ok(abdulbasit.includes('https://cdn.islamic.network/quran/audio/64/ar.abdulbasitmurattal/1.mp3'));
  assert.ok(!abdulbasit.some((u) => u.includes('/128/ar.abdulbasitmurattal/')));

  const minshawi = getAyahAudioUrls('ar.minshawi', 1);
  assert.equal(minshawi[0], 'https://cdn.islamic.network/quran/audio/128/ar.minshawi/1.mp3');
  assert.ok(!minshawi.some((u) => u.includes('/64/ar.minshawi/')));

  const alafasy = getAyahAudioUrls('ar.alafasy', 7);
  assert.equal(alafasy[0], 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/7.mp3');
  assert.ok(alafasy.length >= 3);
});

test('admin draft validators mirror Firestore security rules length constraints', () => {
  assert.ok(validateCourseDraft({ title: 'Cours', duration: '10 min', summary: 'court', body: 'x'.repeat(25), sourceRef: 'Bukhari' }) !== null);
  assert.equal(validateCourseDraft({ title: 'Cours', duration: '10 min', summary: 'Résumé valide complet.', body: 'x'.repeat(25), sourceRef: 'Bukhari' }), null);

  assert.ok(validateStoryDraft({ title: 'Récit', readTime: '5 min', summary: 'court', body: 'x'.repeat(25), lesson: 'Bonne leçon', sourceRef: 'Coran 12:3' }) !== null);
  assert.ok(validateStoryDraft({ title: 'Récit', readTime: '5 min', summary: 'Résumé valide complet.', body: 'x'.repeat(25), lesson: 'abc', sourceRef: 'Coran 12:3' }) !== null);
  assert.equal(validateStoryDraft({ title: 'Récit', readTime: '5 min', summary: 'Résumé valide complet.', body: 'x'.repeat(25), lesson: 'Bonne leçon', sourceRef: 'Coran 12:3' }), null);

  assert.ok(validateInvocationDraft({ title: 'Doua', arabic: 'سبحان الله', transliteration: '-', french: 'Gloire à Allah', sourceRef: 'Muslim' }) !== null);
  assert.equal(validateInvocationDraft({ title: 'Doua', arabic: 'سبحان الله', transliteration: 'SubhanAllah', french: 'Gloire à Allah', sourceRef: 'Muslim' }), null);
});

test('reciterUtils parses surah lists, detects missing surahs, and builds safe HTTPS URLs', () => {
  const parsed = parseSurahList('1, 3, 2, 2, 115, 0, abc, 114');
  assert.deepEqual(parsed, [1, 2, 3, 114]);
  assert.equal(isSurahAvailable(parsed, 3), true);
  assert.equal(isSurahAvailable(parsed, 4), false);
  assert.equal(getMissingSurahs(parsed).length, 110);

  assert.equal(
    buildSurahAudioUrl({ server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/' }, 1),
    'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/001.mp3',
  );
  assert.equal(
    buildSurahAudioUrl({ server: 'http://insecure.example.com/audio/' }, 1),
    null,
  );
  assert.equal(inferRecitationStyle("Rewayat Hafs A'n Assem - Almusshaf Al Mojawwad"), 'Mujawwad');
  assert.equal(inferRecitationStyle("Rewayat Hafs A'n Assem - Educateur"), 'Muallim');
  assert.equal(inferRecitationStyle("Rewayat Warsh A'n Nafi' - Psalmodié"), 'Murattal');
});

test('reciterUtils formats bytes and durations cleanly in French', () => {
  assert.equal(formatBytes(0), '0 o');
  assert.equal(formatBytes(512), '512 o');
  assert.equal(formatBytes(1536), '1,5 Ko');
  assert.equal(formatBytes(2 * 1024 * 1024), '2,0 Mo');
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3661), '1:01:01');
});

test('reciterUtils filters, sorts, and deduplicates reciters without fabricating fields', () => {
  const sample: ReciterProfile[] = [
    {
      id: 'mp3q_118',
      name: 'Mahmoud Khalil Al-Husary',
      aliases: ['hussary', 'husary'],
      verifiedCountry: 'Égypte',
      era: 'ancien',
      mushafs: [
        {
          id: 'm1',
          label: 'Warsh · Murattal',
          rewayaId: 2,
          riwayaLabel: "Warsh ‘an Nafi‘",
          qiraaReader: 'Nafi‘',
          style: 'Murattal',
          server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r3/',
          surahNumbers: Array.from({ length: 114 }, (_, i) => i + 1),
          surahTotal: 114,
          isComplete: true,
          sourceName: 'MP3Quran',
          licenseNote: 'Usage éducatif',
        },
      ],
      totalMaxSurahs: 114,
      sourceName: 'MP3Quran',
      licenseNote: 'Usage éducatif',
      featuredRank: 7,
    },
    {
      id: 'mp3q_35',
      name: 'Sami Al-Dosari',
      aliases: ['dosari'],
      verifiedCountry: undefined,
      era: 'non_precise',
      mushafs: [
        {
          id: 'm2',
          label: 'Hafs · Murattal',
          rewayaId: 1,
          riwayaLabel: 'Hafs ‘an ‘Asim',
          qiraaReader: '‘Asim',
          style: 'Murattal',
          server: 'https://cdn.mp3quran.net/audio/sami-dosari/r1/',
          surahNumbers: [1, 18, 36],
          surahTotal: 3,
          isComplete: false,
          sourceName: 'MP3Quran',
          licenseNote: 'Usage éducatif',
        },
      ],
      totalMaxSurahs: 3,
      sourceName: 'MP3Quran',
      licenseNote: 'Usage éducatif',
    },
  ];

  const warshOnly = filterAndSortReciters(sample, {
    query: '', country: 'all', era: 'all', riwayaId: 2, style: 'all', surahNumber: null, completeness: 'all', sort: 'featured',
  });
  assert.equal(warshOnly.length, 1);
  assert.equal(warshOnly[0].id, 'mp3q_118');

  const partialOnly = filterAndSortReciters(sample, {
    query: '', country: 'non_precise', era: 'all', riwayaId: 'all', style: 'all', surahNumber: 18, completeness: 'partial', sort: 'alpha-asc',
  });
  assert.equal(partialOnly.length, 1);
  assert.equal(partialOnly[0].id, 'mp3q_35');

  const merged = dedupeAndMergeReciters(
    sample,
    [
      {
        id: 'cloud_dup',
        name: 'mahmoud khalil al husary',
        country: 'Égypte',
        era: 'ancien',
        sourceName: 'Admin',
        licenseNote: 'Vérifié',
        status: 'published',
      },
    ],
    [
      {
        id: 'r1',
        reciterId: 'mp3q_35',
        title: 'Ajout vérifié',
        rewayaId: 1,
        style: 'Murattal',
        serverOrUrl: 'https://cdn.example.com/sami/001.mp3',
        surahNumbers: [1],
        sourceName: 'Admin',
        licenseNote: 'Autorisé',
        status: 'published',
      },
    ],
  );
  assert.equal(merged.length, 2); // Deduplicated by normalized name
  assert.equal(merged.find((r) => r.id === 'mp3q_35')?.mushafs.length, 2);
});

test('reciter and recording admin validators enforce HTTPS and required rights metadata', () => {
  assert.ok(validateReciterDraft({ name: 'A', country: '', biography: '', photoUrl: '', sourceName: 'MP3Quran', licenseNote: 'Licence OK' }) !== null);
  assert.ok(validateReciterDraft({ name: 'Cheikh Test', country: '', biography: '', photoUrl: 'http://bad.url/img.jpg', sourceName: 'MP3Quran', licenseNote: 'Licence OK' }) !== null);
  assert.equal(validateReciterDraft({ name: 'Cheikh Test', country: '', biography: '', photoUrl: '', sourceName: 'MP3Quran', licenseNote: 'Licence OK' }), null);

  assert.ok(validateRecordingDraft({ reciterId: 'mp3q_1', title: 'Mushaf', serverOrUrl: 'http://bad/url/', surahNumbers: [1], sourceName: 'MP3Quran', licenseNote: 'Licence OK' }) !== null);
  assert.ok(validateRecordingDraft({ reciterId: 'mp3q_1', title: 'Mushaf', serverOrUrl: 'https://cdn.example.com/r1/', surahNumbers: [], sourceName: 'MP3Quran', licenseNote: 'Licence OK' }) !== null);
  assert.equal(validateRecordingDraft({ reciterId: 'mp3q_1', title: 'Mushaf', serverOrUrl: 'https://cdn.example.com/r1/', surahNumbers: [1, 2], sourceName: 'MP3Quran', licenseNote: 'Licence OK' }), null);
});

test('parseTajweedSegments preserves every Arabic letter verbatim without HTML injection', () => {
  const raw = '\uFEFFبِسْمِ [h:1[ٱ]للَّهِ [h:2[ٱ][l[ل]رَّحْمَ[n[ـٰ]نِ [h:3[ٱ][l[ل]رَّح[p[ِي]مِ';
  const segments = parseTajweedSegments(raw);
  assert.equal(segments.some((s) => s.ruleCode === 'h'), true);
  assert.equal(segments.some((s) => s.ruleCode === 'l'), true);
  assert.equal(segments.some((s) => s.ruleCode === 'n'), true);
  assert.equal(segments.some((s) => s.ruleCode === 'p'), true);
  const reconstructed = segments.map((s) => s.text).join('');
  assert.equal(reconstructed, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ');
});

test('stripHtmlToPlainText removes footnote tags and HTML cleanly', () => {
  const raw = "Au nom d’Allah, le Tout Miséricordieux.<sup foot_note=211620>1</sup><p>Suite &amp; explication.</p>";
  const cleaned = stripHtmlToPlainText(raw);
  assert.ok(!cleaned.includes('<sup'));
  assert.ok(!cleaned.includes('<p>'));
  assert.equal(cleaned.includes('Au nom d’Allah'), true);
  assert.equal(cleaned.includes('Suite & explication.'), true);
});

test('parseWordByWordEntries parses Al-Quran Cloud word-by-word tokens cleanly', () => {
  const raw = 'بِسْمِ|In (the) name|112|146|1$ٱللَّهِ|(of) Allah,|86|153|2$';
  const entries = parseWordByWordEntries(raw);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], { arabic: 'بِسْمِ', gloss: 'In (the) name' });
  assert.deepEqual(entries[1], { arabic: 'ٱللَّهِ', gloss: '(of) Allah,' });
});

test('parseLibrarySearchIntent distinguishes verse, page, surah, and keyword queries', () => {
  assert.deepEqual(parseLibrarySearchIntent('2:255'), { type: 'ayah', surah: 2, ayah: 255 });
  assert.deepEqual(parseLibrarySearchIntent('page 604'), { type: 'page', page: 604 });
  assert.deepEqual(parseLibrarySearchIntent('p.12'), { type: 'page', page: 12 });
  assert.deepEqual(parseLibrarySearchIntent('36'), { type: 'surah', surah: 36 });
  assert.deepEqual(parseLibrarySearchIntent('300'), { type: 'page', page: 300 });
  assert.deepEqual(parseLibrarySearchIntent('miséricorde'), { type: 'keyword', keyword: 'miséricorde' });
  assert.deepEqual(parseLibrarySearchIntent('   '), { type: 'empty' });
});

test('filterLibraryEditions and 604-page progress tracking behave accurately', () => {
  const sampleEditions: QuranEditionDefinition[] = [
    {
      id: 'medina_hafs',
      title: 'Coran de Médine (Hafs)',
      subtitle: 'Graphie Uthmani traditionnelle',
      description: 'Édition numérique conforme au Mushaf de Médine.',
      origin: 'Complexe du Roi Fahd, Médine',
      sourceName: 'Al-Quran Cloud',
      sourceUrl: 'https://alquran.cloud',
      licenseNote: 'Source publique vérifiée',
      digitalAvailability: 'complete_online_offline',
      coverKey: 'medina',
      collections: ['arabic_only', 'french'],
      defaultCalligraphy: 'uthmani_medina',
      defaultPrimaryTranslation: 'fr.hamidullah',
      defaultSecondaryTranslation: 'none',
      defaultTafsir: 'none',
      defaultShowTranslit: false,
      defaultShowWordByWord: false,
      defaultSideBySide: false,
      defaultViewMode: 'page',
      previewSurah: 1,
      previewAyah: 1,
    },
    {
      id: 'tajweed_color_edition',
      title: 'Coran avec Tajwid en couleurs',
      subtitle: 'Règles de récitation colorées',
      description: 'Annotation Tajwid officielle sans altérer les lettres.',
      origin: 'Dar al-Maarifah / Al-Quran Cloud',
      sourceName: 'Al-Quran Cloud',
      sourceUrl: 'https://alquran.cloud',
      licenseNote: 'Source publique vérifiée',
      digitalAvailability: 'complete_online_offline',
      coverKey: 'tajweed',
      collections: ['tajweed', 'arabic_only'],
      defaultCalligraphy: 'tajweed_color',
      defaultPrimaryTranslation: 'fr.hamidullah',
      defaultSecondaryTranslation: 'none',
      defaultTafsir: 'none',
      defaultShowTranslit: false,
      defaultShowWordByWord: false,
      defaultSideBySide: false,
      defaultViewMode: 'surah',
      previewSurah: 1,
      previewAyah: 1,
    },
  ];
  const tajweed = filterLibraryEditions(sampleEditions, 'tajweed', '');
  assert.ok(tajweed.length === 1 && tajweed[0].id === 'tajweed_color_edition');

  const medine = filterLibraryEditions(sampleEditions, 'all', 'medine');
  assert.ok(medine.some((e) => e.id === 'medina_hafs'));

  const pages1 = mergePagesRead([1, 2], 2);
  assert.deepEqual(pages1, [1, 2]);
  const pages2 = mergePagesRead(pages1, 604);
  assert.deepEqual(pages2, [1, 2, 604]);
  assert.deepEqual(mergePagesRead(pages2, 999), [1, 2, 604]);

  const prog = computeReadingProgress([1, 2, 3, 604, 604], 604);
  assert.equal(prog.uniquePages, 4);
  assert.equal(prog.percentage, 0.7);
});


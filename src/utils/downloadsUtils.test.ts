import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUEST_OWNER_ID,
  belongsToOwner,
  buildPartialDownloadKey,
  buildRangeHeader,
  buildUnifiedDownloadList,
  computeDownloadPercent,
  computeStorageBreakdown,
  filterDownloadItems,
  isValidDownloadUrl,
  parseContentRangeTotal,
  resolveOwnerId,
} from './downloadsUtils';
import { calculateDistanceMeters, detectMagneticInterference } from './compassMath';
import type {
  CachedSurah,
  OfflineAudioMeta,
  OfflineEditionMeta,
  OfflineInvocationAudioMeta,
} from '../types';

test('resolveOwnerId and belongsToOwner strictly isolate downloads between users', () => {
  assert.equal(resolveOwnerId(null), GUEST_OWNER_ID);
  assert.equal(resolveOwnerId('   '), GUEST_OWNER_ID);
  assert.equal(resolveOwnerId('uid_alice'), 'uid_alice');

  // Legacy items without ownerId stay visible only to guest, never leaked to signed-in users
  assert.equal(belongsToOwner(undefined, GUEST_OWNER_ID), true);
  assert.equal(belongsToOwner(undefined, 'uid_alice'), false);
  assert.equal(belongsToOwner('uid_alice', 'uid_alice'), true);
  assert.equal(belongsToOwner('uid_alice', 'uid_bob'), false);
  assert.equal(belongsToOwner('uid_alice', GUEST_OWNER_ID), false);
});

test('buildUnifiedDownloadList isolates owners and computeStorageBreakdown sums exact bytes', () => {
  const audioList: OfflineAudioMeta[] = [
    {
      key: 'alice_afs_1',
      ownerId: 'uid_alice',
      reciterId: 'r1',
      reciterName: 'Alafasy',
      mushafId: 'afs',
      mushafLabel: 'Murattal',
      riwayaLabel: 'Hafs',
      surahNumber: 1,
      surahName: 'Al-Fatiha',
      surahArabicName: 'الفاتحة',
      sizeBytes: 100000,
      mimeType: 'audio/mpeg',
      sourceName: 'MP3Quran',
      licenseNote: 'Public',
      sourceUrl: 'https://server8.mp3quran.net/afs/001.mp3',
      downloadedAt: '2026-12-25T10:00:00Z',
    },
    {
      key: 'bob_afs_112',
      ownerId: 'uid_bob',
      reciterId: 'r1',
      reciterName: 'Alafasy',
      mushafId: 'afs',
      mushafLabel: 'Murattal',
      riwayaLabel: 'Hafs',
      surahNumber: 112,
      surahName: 'Al-Ikhlas',
      surahArabicName: 'الإخلاص',
      sizeBytes: 50000,
      mimeType: 'audio/mpeg',
      sourceName: 'MP3Quran',
      licenseNote: 'Public',
      sourceUrl: 'https://server8.mp3quran.net/afs/112.mp3',
      downloadedAt: '2026-12-25T10:05:00Z',
    },
  ];

  const invocationAudioList: OfflineInvocationAudioMeta[] = [
    {
      key: 'alice_inv1',
      ownerId: 'uid_alice',
      invocationId: 'inv1',
      invocationTitle: 'Invocation du matin',
      reciterId: 'r1',
      reciterName: 'Alafasy',
      sourceName: 'Al-Quran Cloud',
      segmentCount: 2,
      sizeBytes: 25000,
      mimeType: 'audio/mpeg',
      downloadedAt: '2026-12-25T10:10:00Z',
    },
  ];

  const editionList: OfflineEditionMeta[] = [
    {
      key: 'alice_ed_fr',
      ownerId: 'uid_alice',
      editionId: 'medina_fr',
      editionTitle: 'Coran de Médine (FR)',
      calligraphy: 'uthmani_medina',
      surahNumber: 1,
      surahName: 'Al-Fatiha',
      ayahCount: 7,
      primaryTranslation: 'fr.hamidullah',
      sourceName: 'Al-Quran Cloud',
      sizeBytes: 12000,
      savedAt: '2026-12-25T10:15:00Z',
    },
  ];

  const cachedSurahs: CachedSurah[] = [
    {
      number: 112,
      name: 'سورة الإخلاص',
      englishName: 'Al-Ikhlas',
      revelationType: 'Meccan',
      numberOfAyahs: 4,
      savedAt: '2026-12-25T10:20:00Z',
      ownerId: 'uid_alice',
      ayahs: [
        {
          number: 6222,
          numberInSurah: 1,
          arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ',
          french: 'Dis : Il est Allah, Unique.',
          juz: 30,
          page: 604,
          surahNumber: 112,
          surahName: 'سورة الإخلاص',
          surahFrenchName: 'Al-Ikhlas',
        },
      ],
    },
  ];

  const aliceItems = buildUnifiedDownloadList({
    activeOwnerId: 'uid_alice',
    audioList,
    invocationAudioList,
    editionList,
    cachedSurahs,
  });
  const bobItems = buildUnifiedDownloadList({
    activeOwnerId: 'uid_bob',
    audioList,
    invocationAudioList,
    editionList,
    cachedSurahs,
  });

  assert.equal(aliceItems.length, 4);
  assert.equal(bobItems.length, 1);
  assert.equal(bobItems[0].surahNumber, 112);

  const aliceStats = computeStorageBreakdown(aliceItems);
  assert.equal(aliceStats.audioBytes, 100000);
  assert.equal(aliceStats.invocationBytes, 25000);
  assert.equal(aliceStats.quranBytes, 12000);
  assert.ok(aliceStats.surahBytes > 0);
  assert.equal(
    aliceStats.totalBytes,
    aliceStats.audioBytes + aliceStats.invocationBytes + aliceStats.quranBytes + aliceStats.surahBytes,
  );

  // Tab & accent-insensitive search filtering
  assert.equal(filterDownloadItems(aliceItems, 'audio', '').length, 1);
  assert.equal(filterDownloadItems(aliceItems, 'invocations', '').length, 1);
  assert.equal(filterDownloadItems(aliceItems, 'quran', '').length, 1);
  assert.equal(filterDownloadItems(aliceItems, 'surahs', '').length, 1);
  assert.equal(filterDownloadItems(aliceItems, 'translations', '').length, 2); // edition FR + surah FR
  assert.equal(filterDownloadItems(aliceItems, 'all', 'medine').length, 1);
});

test('download progress, HTTPS validation, and HTTP Range helpers behave accurately', () => {
  assert.equal(computeDownloadPercent(0, 1000), 0);
  assert.equal(computeDownloadPercent(500, 1000), 50);
  assert.equal(computeDownloadPercent(1200, 1000), 100);
  assert.equal(computeDownloadPercent(500, null), 0);

  assert.equal(isValidDownloadUrl('https://server8.mp3quran.net/afs/001.mp3'), true);
  assert.equal(isValidDownloadUrl('http://insecure.example/a.mp3'), false);
  assert.equal(isValidDownloadUrl('javascript:alert(1)'), false);

  assert.equal(buildRangeHeader(0), undefined);
  assert.deepEqual(buildRangeHeader(4096), { Range: 'bytes=4096-' });
  assert.equal(parseContentRangeTotal('bytes 4096-8191/123456'), 123456);
  assert.equal(parseContentRangeTotal('bytes 0-100/*'), null);
  assert.equal(buildPartialDownloadKey('uid_alice', 'mp3q_afs_001'), 'uid_alice::mp3q_afs_001');
});

test('GPS displacement in meters and magnetic interference detector are accurate', () => {
  const zeroDist = calculateDistanceMeters(-12.7806, 45.2279, -12.7806, 45.2279);
  assert.equal(zeroDist, 0);

  // ~111m per 0.001° latitude
  const approx111m = calculateDistanceMeters(-12.78, 45.2279, -12.781, 45.2279);
  assert.ok(approx111m >= 105 && approx111m <= 118, `Expected ~111m, got ${approx111m}m`);

  assert.equal(detectMagneticInterference(null), false);
  assert.equal(detectMagneticInterference(42), false); // Normal Earth magnetic field
  assert.equal(detectMagneticInterference(12), true); // Abnormally weak
  assert.equal(detectMagneticInterference(95), true); // Strong magnet / speaker interference
});

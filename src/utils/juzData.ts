/**
 * Standard Madani Mushaf Juz (1..30) starting surah, ayah, and page coordinates.
 * Source: consensus 604-page King Fahd Complex (Medina) Mushaf layout.
 */
export interface JuzStartInfo {
  juz: number;
  surahNumber: number;
  ayahNumber: number;
  pageNumber: number;
  arabicName: string;
}

export const JUZ_STARTS: JuzStartInfo[] = [
  { juz: 1, surahNumber: 1, ayahNumber: 1, pageNumber: 1, arabicName: 'الجزء الأول' },
  { juz: 2, surahNumber: 2, ayahNumber: 142, pageNumber: 22, arabicName: 'سَيَقُولُ' },
  { juz: 3, surahNumber: 2, ayahNumber: 253, pageNumber: 42, arabicName: 'تِلْكَ الرُّسُلُ' },
  { juz: 4, surahNumber: 3, ayahNumber: 93, pageNumber: 62, arabicName: 'لَنْ تَنَالُوا' },
  { juz: 5, surahNumber: 4, ayahNumber: 24, pageNumber: 82, arabicName: 'وَالْمُحْصَنَاتُ' },
  { juz: 6, surahNumber: 4, ayahNumber: 148, pageNumber: 102, arabicName: 'لَا يُحِبُّ اللَّهُ' },
  { juz: 7, surahNumber: 5, ayahNumber: 82, pageNumber: 121, arabicName: 'وَإِذَا سَمِعُوا' },
  { juz: 8, surahNumber: 6, ayahNumber: 111, pageNumber: 142, arabicName: 'وَلَوْ أَنَّنَا' },
  { juz: 9, surahNumber: 7, ayahNumber: 88, pageNumber: 162, arabicName: 'قَالَ الْمَلَأُ' },
  { juz: 10, surahNumber: 8, ayahNumber: 41, pageNumber: 182, arabicName: 'وَاعْلَمُوا' },
  { juz: 11, surahNumber: 9, ayahNumber: 93, pageNumber: 201, arabicName: 'يَعْتَذِرُونَ' },
  { juz: 12, surahNumber: 11, ayahNumber: 6, pageNumber: 222, arabicName: 'وَمَا مِنْ دَابَّةٍ' },
  { juz: 13, surahNumber: 12, ayahNumber: 53, pageNumber: 242, arabicName: 'وَمَا أُبَرِّئُ' },
  { juz: 14, surahNumber: 15, ayahNumber: 1, pageNumber: 262, arabicName: 'رُبَمَا' },
  { juz: 15, surahNumber: 17, ayahNumber: 1, pageNumber: 282, arabicName: 'سُبْحَانَ الَّذِي' },
  { juz: 16, surahNumber: 18, ayahNumber: 75, pageNumber: 302, arabicName: 'قَالَ أَلَمْ' },
  { juz: 17, surahNumber: 21, ayahNumber: 1, pageNumber: 322, arabicName: 'اقْتَرَبَ لِلنَّاسِ' },
  { juz: 18, surahNumber: 23, ayahNumber: 1, pageNumber: 342, arabicName: 'قَدْ أَفْلَحَ' },
  { juz: 19, surahNumber: 25, ayahNumber: 21, pageNumber: 362, arabicName: 'وَقَالَ الَّذِينَ' },
  { juz: 20, surahNumber: 27, ayahNumber: 56, pageNumber: 382, arabicName: 'أَمَّنْ خَلَقَ' },
  { juz: 21, surahNumber: 29, ayahNumber: 46, pageNumber: 402, arabicName: 'اتْلُ مَا أُوحِيَ' },
  { juz: 22, surahNumber: 33, ayahNumber: 31, pageNumber: 422, arabicName: 'وَمَنْ يَقْنُتْ' },
  { juz: 23, surahNumber: 36, ayahNumber: 28, pageNumber: 442, arabicName: 'وَمَا لِيَ' },
  { juz: 24, surahNumber: 39, ayahNumber: 32, pageNumber: 462, arabicName: 'فَمَنْ أَظْلَمُ' },
  { juz: 25, surahNumber: 41, ayahNumber: 47, pageNumber: 482, arabicName: 'إِلَيْهِ يُرَدُّ' },
  { juz: 26, surahNumber: 46, ayahNumber: 1, pageNumber: 502, arabicName: 'حم' },
  { juz: 27, surahNumber: 51, ayahNumber: 31, pageNumber: 522, arabicName: 'قَالَ فَمَا خَطْبُكُمْ' },
  { juz: 28, surahNumber: 58, ayahNumber: 1, pageNumber: 542, arabicName: 'قَدْ سَمِعَ اللَّهُ' },
  { juz: 29, surahNumber: 67, ayahNumber: 1, pageNumber: 562, arabicName: 'تَبَارَكَ الَّذِي' },
  { juz: 30, surahNumber: 78, ayahNumber: 1, pageNumber: 582, arabicName: 'عَمَّ' },
];

export function getJuzStart(juz: number): JuzStartInfo | null {
  if (!Number.isInteger(juz) || juz < 1 || juz > 30) return null;
  return JUZ_STARTS[juz - 1] ?? null;
}

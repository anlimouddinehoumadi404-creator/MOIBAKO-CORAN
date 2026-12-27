export interface GuideStep {
  number: number;
  title: string;
  arabic?: string;
  transliteration?: string;
  description: string;
  statusLabel: 'Obligatoire' | 'Sunna';
}

export interface GuideSection {
  id: 'wudu' | 'tayammum' | 'ghusl' | 'salat';
  title: string;
  arabicTitle: string;
  subtitle: string;
  sourceRef: string;
  steps: GuideStep[];
  notes: string[];
}

export interface DailyPrayerGuide {
  name: string;
  arabic: string;
  rakats: string;
  reading: string;
  period: string;
}

export const DAILY_PRAYERS_SUMMARY: DailyPrayerGuide[] = [
  { name: 'Fajr (Aube)', arabic: 'الفجر', rakats: '2 rak’at', reading: 'À voix haute', period: 'De l’aube vraie au lever du soleil' },
  { name: 'Dhuhr (Midi)', arabic: 'الظهر', rakats: '4 rak’at', reading: 'À voix basse', period: 'Après le zénith du soleil' },
  { name: 'Asr (Après-midi)', arabic: 'العصر', rakats: '4 rak’at', reading: 'À voix basse', period: 'Milieu d’après-midi jusqu’au coucher' },
  { name: 'Maghrib (Coucher)', arabic: 'المغرب', rakats: '3 rak’at', reading: '2 à voix haute, 1 à voix basse', period: 'Dès le coucher du soleil' },
  { name: 'Isha (Nuit)', arabic: 'العشاء', rakats: '4 rak’at', reading: '2 à voix haute, 2 à voix basse', period: 'Après la disparition du crépuscule rouge' },
];

export const RITUAL_GUIDES: GuideSection[] = [
  {
    id: 'wudu',
    title: 'Les ablutions (Al-Wudu)',
    arabicTitle: 'الوضوء',
    subtitle: 'Purification rituelle mineure indispensable avant la prière.',
    sourceRef: 'Coran, Al-Ma’idah (5:6) ; Sahih al-Bukhari, n° 159 ; Sahih Muslim, n° 226',
    steps: [
      {
        number: 1,
        title: 'L’intention et Bismillah',
        arabic: 'بِسْمِ اللَّهِ',
        transliteration: 'Bismillah',
        description: 'Formuler l’intention (Niyyah) dans le cœur de se purifier pour Allah, puis prononcer « Bismillah ».',
        statusLabel: 'Obligatoire',
      },
      {
        number: 2,
        title: 'Laver les mains',
        description: 'Laver les deux mains jusqu’aux poignets trois fois, en passant l’eau entre les doigts.',
        statusLabel: 'Sunna',
      },
      {
        number: 3,
        title: 'Rincer la bouche et le nez',
        description: 'Rincer la bouche (Madmada) puis aspirer doucement de l’eau par le nez et la rejeter (Istinshaq/Istinthar), trois fois.',
        statusLabel: 'Sunna',
      },
      {
        number: 4,
        title: 'Laver le visage',
        description: 'Laver entièrement le visage du front jusqu’au bas du menton et d’une oreille à l’autre (1 fois obligatoire, 3 fois recommandé).',
        statusLabel: 'Obligatoire',
      },
      {
        number: 5,
        title: 'Laver les avant-bras jusqu’aux coudes',
        description: 'Laver le bras droit puis le bras gauche, du bout des doigts jusqu’aux coudes inclus (1 à 3 fois).',
        statusLabel: 'Obligatoire',
      },
      {
        number: 6,
        title: 'Essuyer la tête et les oreilles',
        description: 'Passer les mains mouillées sur la tête d’avant en arrière, puis nettoyer l’intérieur et l’arrière des oreilles.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 7,
        title: 'Laver les pieds jusqu’aux chevilles',
        description: 'Laver le pied droit puis le pied gauche jusqu’aux chevilles incluses, en passant entre les orteils.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 8,
        title: 'Invocation de clôture',
        arabic: 'أَشْهَدُ أَنْ لا إِلَهَ إِلا اللَّهُ وَحْدَهُ لا شَرِيكَ لَهُ وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
        transliteration: "Ash-hadu an la ilaha illallahu wahdahu la sharika lah, wa ash-hadu anna Muhammadan 'abduhu wa rasuluh.",
        description: 'Prononcer l’attestation de foi après avoir achevé les ablutions dans l’ordre et la continuité.',
        statusLabel: 'Sunna',
      },
    ],
    notes: [
      'Ce qui annule le Wudu : besoins naturels, émission de gaz, sommeil profond, perte de conscience.',
      'L’eau doit être pure (non souillée) et utilisée avec économie.',
    ],
  },
  {
    id: 'tayammum',
    title: 'L’ablution sèche (At-Tayammum)',
    arabicTitle: 'التيمم',
    subtitle: 'Alternative légitime en l’absence d’eau ou en cas d’incapacité médicale.',
    sourceRef: 'Coran, Al-Ma’idah (5:6) ; Sahih al-Bukhari, n° 338 ; Sahih Muslim, n° 368',
    steps: [
      {
        number: 1,
        title: 'L’intention (Niyyah) et Bismillah',
        arabic: 'بِسْمِ اللَّهِ',
        description: 'Avoir l’intention de remplacer l’ablution (ou le Ghusl) par le Tayammum en raison de l’absence ou de l’impossibilité d’utiliser l’eau.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 2,
        title: 'Frapper une surface de terre propre',
        description: 'Poser légèrement les deux paumes sur de la terre, du sable, de la pierre ou une poussière naturelle propre, puis souffler l’excédent.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 3,
        title: 'Essuyer le visage et les mains',
        description: 'Passer les paumes sur l’ensemble du visage une fois, puis essuyer le dos de chaque main avec la paume opposée.',
        statusLabel: 'Obligatoire',
      },
    ],
    notes: [
      'Le Tayammum est annulé par les mêmes causes que le Wudu, ainsi que dès que l’eau redevient disponible et utilisable.',
    ],
  },
  {
    id: 'ghusl',
    title: 'Le bain rituel (Al-Ghusl)',
    arabicTitle: 'الغسل',
    subtitle: 'Purification majeure consistant à laver l’intégralité du corps.',
    sourceRef: 'Coran, Al-Ma’idah (5:6) ; Sahih al-Bukhari, n° 248 ; Sahih Muslim, n° 316',
    steps: [
      {
        number: 1,
        title: 'Formuler l’intention',
        description: 'Avoir l’intention sincère d’accomplir la purification majeure pour Allah et dire « Bismillah ».',
        statusLabel: 'Obligatoire',
      },
      {
        number: 2,
        title: 'Laver les mains et les parties souillées',
        description: 'Nettoyer soigneusement les deux mains puis éliminer toute impureté corporelle.',
        statusLabel: 'Sunna',
      },
      {
        number: 3,
        title: 'Effectuer un Wudu complet',
        description: 'Accomplir les ablutions habituelles avant le lavage du corps.',
        statusLabel: 'Sunna',
      },
      {
        number: 4,
        title: 'Verser l’eau sur la tête et tout le corps',
        description: 'Faire pénétrer l’eau jusqu’à la racine des cheveux, puis laver l’intégralité du corps (côté droit puis gauche) sans oublier les plis, la bouche et le nez.',
        statusLabel: 'Obligatoire',
      },
    ],
    notes: [
      'Recommandé (Sunna) également avant la prière du vendredi (Jumu’a) et les deux fêtes (Aïd).',
    ],
  },
  {
    id: 'salat',
    title: 'Accomplir la prière (As-Salat)',
    arabicTitle: 'الصلاة',
    subtitle: 'Enchaînement authentique d’une unité de prière (Rak’ah) jusqu’au salut final.',
    sourceRef: 'Sahih al-Bukhari, n° 757 & n° 793 ; Sahih Muslim, n° 397',
    steps: [
      {
        number: 1,
        title: 'Orientation vers la Qibla et Takbirat al-Ihram',
        arabic: 'اللَّهُ أَكْبَرُ',
        transliteration: 'Allahu Akbar',
        description: 'Debout, face à la Qibla, lever les mains à hauteur des épaules ou des oreilles en prononçant « Allahu Akbar » pour entrer en prière.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 2,
        title: 'Récitation de la Fatiha',
        arabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
        description: 'Réciter sourate Al-Fatiha (obligatoire à chaque unité), puis une sourate ou quelques versets dans les deux premières rak’at.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 3,
        title: 'L’inclinaison (Ar-Ruku’)',
        arabic: 'سُبْحَانَ رَبِّيَ الْعَظِيمِ',
        transliteration: "Subhana Rabbiyal-'Azim (3 fois)",
        description: 'S’incliner dos droit, mains posées sur les genoux, avec quiétude (Tuma’ninah).',
        statusLabel: 'Obligatoire',
      },
      {
        number: 4,
        title: 'Le redressement',
        arabic: 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ — رَبَّنَا وَلَكَ الْحَمْدُ',
        transliteration: "Sami'Allahu liman hamidah — Rabbana wa lakal-hamd",
        description: 'Se relever complètement droit avant de descendre en prosternation.',
        statusLabel: 'Obligatoire',
      },
      {
        number: 5,
        title: 'Les deux prosternations (As-Sujud)',
        arabic: 'سُبْحَانَ رَبِّيَ الأَعْلَى',
        transliteration: "Subhana Rabbiyal-A'la (3 fois)",
        description: 'Se prosterner sur les sept appuis (front et nez, deux paumes, deux genoux, orteils des deux pieds), s’asseoir brièvement entre les deux prosternations en demandant pardon (« Rabbi ghfir li »).',
        statusLabel: 'Obligatoire',
      },
      {
        number: 6,
        title: 'Le Tachahhoud et le salut final (Taslim)',
        arabic: 'السَّلامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ',
        transliteration: 'As-salamu alaykum wa rahmatullah',
        description: 'En position assise finale, réciter le Tachahhoud et la prière sur le Prophète, puis saluer à droite puis à gauche pour conclure la prière.',
        statusLabel: 'Obligatoire',
      },
    ],
    notes: [
      'La sérénité et l’absence de précipitation (Tuma’ninah) dans chaque posture sont essentielles à la validité de la prière.',
    ],
  },
];

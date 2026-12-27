import type {
  CourseItem,
  InvocationItem,
  QuizQuestionItem,
  StoryItem,
} from '../types';

export const DAILY_AYAH_REFERENCES = [
  '2:255',
  '13:28',
  '94:5',
  '2:286',
  '39:53',
  '57:4',
  '65:3',
  '1:6',
  '24:35',
  '55:13',
  '2:152',
  '16:97',
];

export const VERIFIED_INVOCATIONS: InvocationItem[] = [
  {
    id: 'inv-sayyid-istighfar',
    title: 'La maîtresse demande de pardon (Sayyid al-Istighfar)',
    category: 'Matin',
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لا إِلَهَ إِلا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لا يَغْفِرُ الذُّنُوبَ إِلا أَنْتَ',
    transliteration:
      "Allahumma Anta Rabbi la ilaha illa Anta, khalaqtani wa ana 'abduka, wa ana 'ala 'ahdika wa wa'dika mastata'tu, a'udhu bika min sharri ma sana'tu, abu'u laka bini'matika 'alayya, wa abu'u bidhanbi faghfir li fa-innahu la yaghfirudh-dhunuba illa Anta.",
    french:
      "Ô Allah, Tu es mon Seigneur, il n'y a de divinité digne d'adoration que Toi. Tu m'as créé et je suis Ton serviteur, et je me conforme autant que possible à Ton pacte et à Ta promesse. Je cherche refuge auprès de Toi contre le mal que j'ai commis. Je reconnais envers Toi Tes bienfaits sur moi, et je reconnais mon péché : pardonne-moi donc, car nul ne pardonne les péchés si ce n'est Toi.",
    sourceRef: 'Sahih al-Bukhari, n° 6306',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-protection-nom',
    title: 'Protection au nom d’Allah (Matin et Soir)',
    category: 'Protection',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الأَرْضِ وَلا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    transliteration:
      "Bismillahil-ladhi la yadurru ma'as-mihi shay'un fil-ardi wa la fis-sama'i wa Huwas-Sami'ul-'Alim.",
    french:
      "Au nom d'Allah, avec le nom Duquel rien sur terre ni dans le ciel ne peut nuire, et Il est l'Audient, l'Omniscient.",
    sourceRef: 'Sunan Abi Dawud, n° 5088 ; Jami at-Tirmidhi, n° 3388',
    recommendedCount: 3,
    status: 'published',
  },
  {
    id: 'inv-soir-refuge',
    title: 'Demande de protection contre tout mal',
    category: 'Soir',
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    transliteration: "A'udhu bi-kalimatillahi at-tammati min sharri ma khalaq.",
    french: "Je cherche refuge auprès des paroles parfaites d'Allah contre le mal de ce qu'Il a créé.",
    sourceRef: 'Sahih Muslim, n° 2708',
    recommendedCount: 3,
    status: 'published',
  },
  {
    id: 'inv-subhanallah-bihamdihi',
    title: 'Glorification quotidienne',
    category: 'Matin',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'SubhanAllahi wa bihamdihi.',
    french: 'Gloire et pureté à Allah, ainsi que louange à Lui.',
    sourceRef: 'Sahih al-Bukhari, n° 6405 ; Sahih Muslim, n° 2691',
    recommendedCount: 100,
    status: 'published',
  },
  {
    id: 'inv-rabbana-dunya',
    title: 'Demande du bien ici-bas et dans l’au-delà',
    category: 'Prière',
    arabic:
      'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    transliteration:
      "Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina 'adhaban-nar.",
    french:
      "Seigneur ! Accorde-nous belle part ici-bas, et belle part aussi dans l'au-delà ; et protège-nous du châtiment du Feu.",
    sourceRef: 'Coran, Al-Baqarah (2:201)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-science-utile',
    title: 'Demande de science utile (après Fajr)',
    category: 'Prière',
    arabic:
      'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلاً مُتَقَبَّلاً',
    transliteration:
      "Allahumma inni as'aluka 'ilman nafi'an, wa rizqan tayyiban, wa 'amalan mutaqabbalan.",
    french:
      "Ô Allah, je Te demande une science utile, une subsistance licite et pure, et une œuvre agréée.",
    sourceRef: 'Sunan Ibn Majah, n° 925',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-voyage',
    title: 'Invocation du voyage',
    category: 'Voyage',
    arabic:
      'سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ',
    transliteration:
      "Subhanal-ladhi sakhkhara lana hadha wa ma kunna lahu muqrinin, wa inna ila Rabbina lamunqalibun.",
    french:
      "Gloire à Celui qui nous a soumis ceci alors que nous n'étions pas capables de le dominer. C'est vers notre Seigneur que nous retournerons.",
    sourceRef: 'Coran, Az-Zukhruf (43:13-14) ; Sahih Muslim, n° 1342',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-repas-apres',
    title: 'Louange après le repas',
    category: 'Quotidien',
    arabic:
      'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَذَا وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلا قُوَّةٍ',
    transliteration:
      "Al-hamdulillahil-ladhi at'amani hadha wa razaqanihi min ghayri hawlin minni wa la quwwah.",
    french:
      "Louange à Allah qui m'a nourri de ceci et me l'a accordé sans aucune force ni puissance de ma part.",
    sourceRef: 'Sunan Abi Dawud, n° 4023 ; Jami at-Tirmidhi, n° 3458',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-parents',
    title: 'Invocation en faveur des parents',
    category: 'Quotidien',
    arabic: 'رَّبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',
    transliteration: 'Rabbi irhamhuma kama rabbayani saghira.',
    french:
      "Ô mon Seigneur, fais-leur à tous deux miséricorde comme ils m'ont élevé tout petit.",
    sourceRef: 'Coran, Al-Isra (17:24)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-mosquee-entree',
    title: 'Invocation en entrant dans la mosquée',
    category: 'Quotidien',
    arabic: 'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',
    transliteration: 'Allahumma iftah li abwaba rahmatik.',
    french: 'Ô Allah, ouvre-moi les portes de Ta miséricorde.',
    sourceRef: 'Sahih Muslim, n° 713',
    recommendedCount: 1,
    status: 'published',
  },
  // --- Catégories complémentaires authentiques (Sommeil, Réveil, Repas, Difficultés) ---
  {
    id: 'inv-sommeil-bismika',
    title: 'Invocation avant de dormir',
    category: 'Sommeil',
    arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    transliteration: 'Bismika Allahumma amutu wa ahya.',
    french: "C'est en Ton nom, ô Allah, que je meurs et que je vis.",
    meaning:
      'Rappel humble avant le sommeil : la vie et le réveil reposent entièrement entre les mains d’Allah.',
    sourceRef: 'Sahih al-Bukhari, n° 6324',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-reveil-hamd',
    title: 'Invocation au réveil',
    category: 'Réveil',
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    transliteration: "Al-hamdulillahil-ladhi ahyana ba'da ma amatana wa ilayhin-nushur.",
    french:
      "Louange à Allah qui nous a rendu la vie après nous avoir fait mourir, et c'est vers Lui que sera la résurrection.",
    meaning:
      'Gratitude dès l’éveil en reconnaissant le bienfait de la vie renouvelée et la perspective du retour vers Allah.',
    sourceRef: 'Sahih al-Bukhari, n° 6312',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-repas-avant',
    title: 'Invocation avant le repas',
    category: 'Repas',
    arabic: 'بِسْمِ اللَّهِ',
    transliteration: 'Bismillah.',
    french: "Au nom d'Allah.",
    meaning:
      'Invoquer le nom d’Allah avant de manger place la subsistance sous Sa bénédiction et rappelle Sa générosité.',
    sourceRef: 'Sahih al-Bukhari, n° 5376',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-repas-oubli',
    title: 'En cas d’oubli au début du repas',
    category: 'Repas',
    arabic: 'بِسْمِ اللَّهِ أَوَّلَهُ وَآخِرَهُ',
    transliteration: 'Bismillahi awwalahu wa akhirahu.',
    french: "Au nom d'Allah au début et à la fin.",
    meaning:
      'Permet de placer le repas sous le nom d’Allah lorsqu’on a oublié de dire Bismillah avant de commencer.',
    sourceRef: 'Sunan Abi Dawud, n° 3767 ; Jami at-Tirmidhi, n° 1858',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-difficulte-detresse',
    title: 'Invocation dans l’affliction (Du’a al-Karb)',
    category: 'Difficultés',
    arabic:
      'لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ',
    transliteration:
      "La ilaha illa Allahul-'Azimul-Halim, la ilaha illa Allahu Rabbul-'Arshil-'Azim, la ilaha illa Allahu Rabbus-samawati wa Rabbul-ardi wa Rabbul-'Arshil-Karim.",
    french:
      "Il n'y a de divinité digne d'adoration qu'Allah, l'Immense, le Longanime. Il n'y a de divinité qu'Allah, le Seigneur du Trône immense. Il n'y a de divinité qu'Allah, le Seigneur des cieux, le Seigneur de la terre et le Seigneur du noble Trône.",
    meaning:
      'Affirmer la grandeur et la patience d’Allah apaise le cœur et recentre l’espérance face aux épreuves lourdes.',
    sourceRef: 'Sahih al-Bukhari, n° 6346 ; Sahih Muslim, n° 2730',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'inv-difficulte-ya-hayyu',
    title: 'Implorer le secours dans l’épreuve',
    category: 'Difficultés',
    arabic: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ',
    transliteration: 'Ya Hayyu Ya Qayyum, birahmatika astaghith.',
    french:
      "Ô Toi le Vivant, ô Toi qui veilles sur toute chose, j'implore Ton secours par Ta miséricorde.",
    meaning:
      'Recourir directement à la miséricorde du Vivant qui maintient l’univers dans les moments de détresse.',
    sourceRef: 'Jami at-Tirmidhi, n° 3524',
    recommendedCount: 1,
    status: 'published',
  },
  // --- Douas coraniques authentiques (avec plusieurs récitateurs vérifiés) ---
  {
    id: 'doua-baqarah-286',
    title: 'Doua contre l’oubli, l’erreur et les épreuves',
    category: 'Soir',
    kind: 'doua',
    quranRef: '2:286',
    arabic:
      'لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا ٱكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَآ إِن نَّسِينَآ أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَآ إِصْرًۭا كَمَا حَمَلْتَهُۥ عَلَى ٱلَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِۦ ۖ وَٱعْفُ عَنَّا وَٱغْفِرْ لَنَا وَٱرْحَمْنَآ ۚ أَنتَ مَوْلَىٰنَا فَٱنصُرْنَا عَلَى ٱلْقَوْمِ ٱلْكَٰفِرِينَ',
    transliteration:
      "La yukallifullahu nafsan illa wus'aha; laha ma kasabat wa 'alayha maktasabat; Rabbana la tu'akhidhna in nasina aw akhta'na; Rabbana wa la tahmil 'alayna isran kama hamaltahu 'alal-ladhina min qablina; Rabbana wa la tuhammilna ma la taqata lana bih; wa'fu 'anna waghfir lana warhamna; Anta Mawlana fansurna 'alal-qawmil-kafirin.",
    french:
      "Allah n'impose à aucune âme une charge supérieure à sa capacité. Elle sera récompensée du bien qu'elle aura fait, punie du mal qu'elle aura fait. Seigneur, ne nous châtie pas s'il nous arrive d'oublier ou de commettre une erreur. Seigneur ! Ne nous charge pas d'un fardeau lourd comme Tu as chargé ceux qui vécurent avant nous. Seigneur ! Ne nous impose pas ce que nous ne pouvons supporter, efface nos fautes, pardonne-nous et fais-nous miséricorde. Tu es Notre Maître, accorde-nous donc la victoire sur les peuples infidèles.",
    sourceRef: 'Coran, Al-Baqarah (2:286)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'doua-imran-8',
    title: 'Doua pour la fermeté du cœur et la miséricorde',
    category: 'Prière',
    kind: 'doua',
    quranRef: '3:8',
    arabic:
      'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً ۚ إِنَّكَ أَنتَ ٱلْوَهَّابُ',
    transliteration:
      "Rabbana la tuzigh qulubana ba'da idh hadaytana wa hab lana min ladunka rahmah; innaka Antal-Wahhab.",
    french:
      "Seigneur ! Ne laisse pas dévier nos cœurs après que Tu nous aies guidés ; et accorde-nous Ta miséricorde. C'est Toi, certes, le Grand Donateur !",
    sourceRef: 'Coran, Al-Imran (3:8)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'doua-taha-114',
    title: 'Doua pour accroître sa science',
    category: 'Quotidien',
    kind: 'doua',
    quranRef: '20:114',
    arabic:
      'فَتَعَٰلَى ٱللَّهُ ٱلْمَلِكُ ٱلْحَقُّ ۗ وَلَا تَعْجَلْ بِٱلْقُرْءَانِ مِن قَبْلِ أَن يُقْضَىٰٓ إِلَيْكَ وَحْيُهُۥ ۖ وَقُل رَّبِّ زِدْنِى عِلْمًۭا',
    transliteration:
      "Fata'alal-lahul-Malikul-Haqq; wa la ta'jal bil-Qur'ani min qabli an yuqda ilayka wahyuhu wa qul Rabbi zidni 'ilma.",
    french:
      "Que soit exalté Allah, le Vrai Souverain ! Ne te hâte pas [de réciter] le Coran avant que ne te soit achevée sa révélation. Et dis : « Ô mon Seigneur, accrois mes connaissances ! »",
    sourceRef: 'Coran, Ta-Ha (20:114)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'doua-yunus-87',
    title: 'Doua du prophète Younous dans la détresse',
    category: 'Protection',
    kind: 'doua',
    quranRef: '21:87',
    arabic:
      'وَذَا ٱلنُّونِ إِذ ذَّهَبَ مُغَٰضِبًۭا فَظَنَّ أَن لَّن نَّقْدِرَ عَلَيْهِ فَنَادَىٰ فِى ٱلظُّلُمَٰتِ أَن لَّآ إِلَٰهَ إِلَّآ أَنتَ سُبْحَٰنَكَ إِنِّى كُنتُ مِنَ ٱلظَّٰلِمِينَ',
    transliteration:
      "Wa Dhan-Nuni idh dhahaba mughadiban fazanna an lan naqdira 'alayhi fanada fiz-zulumati an la ilaha illa Anta Subhanaka inni kuntu minaz-zalimin.",
    french:
      "Et Dhu'n-Nun (Jonas) quand il partit, irrité. Il pensa que Nous n'allions pas l'éprouver. Puis il fit, dans les ténèbres, l'appel que voici : « Pas de divinité à part Toi ! Pureté à Toi ! J'ai été vraiment du nombre des injustes. »",
    sourceRef: 'Coran, Al-Anbiya (21:87)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'doua-furqan-74',
    title: 'Doua pour la famille et la descendance',
    category: 'Quotidien',
    kind: 'doua',
    quranRef: '25:74',
    arabic:
      'وَٱلَّذِينَ يَقُولُونَ رَبَّنَا هَبْ لَنَا مِنْ أَزْوَٰجِنَا وَذُرِّيَّٰتِنَا قُرَّةَ أَعْيُنٍۢ وَٱجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا',
    transliteration:
      "Walladhina yaquluna Rabbana hab lana min azwajina wa dhurriyyatina qurrata a'yunin waj'alna lil-muttaqina imama.",
    french:
      "Et qui disent : « Seigneur, donne-nous, en nos épouses et nos descendants, la joie des yeux, et fais de nous un guide pour les pieux. »",
    sourceRef: 'Coran, Al-Furqan (25:74)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'doua-baqarah-250',
    title: 'Doua pour la patience et la fermeté',
    category: 'Protection',
    kind: 'doua',
    quranRef: '2:250',
    arabic:
      'وَلَمَّا بَرَزُوا۟ لِجَالُوتَ وَجُنُودِهِۦ قَالُوا۟ رَبَّنَآ أَفْرِغْ عَلَيْنَا صَبْرًۭا وَثَبِّتْ أَقْدَامَنَا وَٱنصُرْنَا عَلَى ٱلْقَوْمِ ٱلْكَٰفِرِينَ',
    transliteration:
      "Wa lamma barazu li-Jaluta wa junudihi qalu Rabbana afrigh 'alayna sabran wa thabbit aqdamana wansurna 'alal-qawmil-kafirin.",
    french:
      "Et quand ils affrontèrent Goliath et ses troupes, ils dirent : « Seigneur ! Déverse sur nous l'endurance, affermis nos pas et donne-nous la victoire sur ce peuple infidèle. »",
    sourceRef: 'Coran, Al-Baqarah (2:250)',
    recommendedCount: 1,
    status: 'published',
  },
  {
    id: 'doua-hashr-10',
    title: 'Doua de pardon et de fraternité',
    category: 'Prière',
    kind: 'doua',
    quranRef: '59:10',
    arabic:
      'وَٱلَّذِينَ جَآءُو مِنۢ بَعْدِهِمْ يَقُولُونَ رَبَّنَا ٱغْفِرْ لَنَا وَلِإِخْوَٰنِنَا ٱلَّذِينَ سَبَقُونَا بِٱلْإِيمَٰنِ وَلَا تَجْعَلْ فِى قُلُوبِنَا غِلًّۭا لِّلَّذِينَ ءَامَنُوا۟ رَبَّنَآ إِنَّكَ رَءُوفٌۭ رَّحِيمٌ',
    transliteration:
      "Walladhina ja'u min ba'dihim yaquluna Rabbanaghfir lana wa li-ikhwaninal-ladhina sabaquna bil-imani wa la taj'al fi qulubina ghillan lil-ladhina amanu Rabbana innaka Ra'ufur-Rahim.",
    french:
      "Et [il appartient également] à ceux qui sont venus après eux en disant : « Seigneur, pardonne-nous, ainsi qu'à nos frères qui nous ont précédés dans la foi ; et ne mets dans nos cœurs aucune rancœur pour ceux qui ont cru. Seigneur, Tu es Compatissant et Très Miséricordieux. »",
    sourceRef: 'Coran, Al-Hashr (59:10)',
    recommendedCount: 1,
    status: 'published',
  },
];

export const VERIFIED_COURSES: CourseItem[] = [
  {
    id: 'course-piliers-islam',
    title: 'Les cinq piliers de l’islam et leur finalité spirituelle',
    category: 'Aqida',
    level: 'Débutant',
    duration: '12 min',
    summary:
      'Comprendre les fondements pratiques de l’islam transmis dans le célèbre hadith de Jibril : attestation de foi, prière, zakat, jeûne et pèlerinage.',
    body: `L’islam repose sur cinq piliers essentiels qui structurent à la fois la relation du croyant avec son Créateur et sa responsabilité envers la communauté.

1. L’attestation de foi (Ach-Chahada) : Reconnaître avec sincérité qu’il n’y a de divinité digne d’adoration qu’Allah et que Muhammad (paix et salut sur lui) est Son messager.

2. La prière rituelle (As-Salat) : Cinq prières quotidiennes qui ancrent le cœur dans le rappel d’Allah, du lever de l’aube à la tombée de la nuit.

3. L’aumône légale (Az-Zakat) : Purifier ses biens et soutenir les plus vulnérables lorsque l’épargne atteint le seuil minimal (Nisab) pendant une année lunaire.

4. Le jeûne du mois de Ramadan (As-Sawm) : Apprendre l’endurance, la maîtrise de soi et la compassion envers ceux qui souffrent de la faim.

5. Le pèlerinage à La Mecque (Al-Hajj) : Une fois dans sa vie pour celui qui en a la capacité physique et financière.`,
    sourceRef: 'Sahih al-Bukhari, n° 8 & n° 50 ; Sahih Muslim, n° 8 & n° 16',
    status: 'published',
  },
  {
    id: 'course-sciences-coran',
    title: 'Introduction à la révélation et à l’organisation du Coran',
    category: 'Coran',
    level: 'Débutant',
    duration: '15 min',
    summary:
      'Découvrir comment le Coran a été révélé sur 23 ans, la distinction entre sourates mecquoises et médinoises, et la structure en 114 sourates et 30 Juz.',
    body: `Le Saint Coran est la parole d’Allah révélée au Prophète Muhammad (paix et salut sur lui) par l’intermédiaire de l’ange Jibril, sur une période d’environ vingt-trois années.

• Sourates mecquoises (Makkiyya) : Révélées avant l’Hégire à Médine, elles insistent particulièrement sur l’unicité d’Allah (Tawhid), la résurrection, la morale et les récits des prophètes.

• Sourates médinoises (Madaniyya) : Révélées après l’Hégire, elles développent l’organisation sociale, les rites détaillés, les règles de justice, d’entraide et la cohésion communautaire.

• Organisation du Mushaf : Le texte réunit 114 sourates classées principalement selon l’ordre enseigné par le Prophète, découpées en 30 parties (Juz) pour faciliter la lecture mensuelle.`,
    sourceRef: 'Coran, Al-Isra (17:106) & Al-Qiyamah (75:16-19) ; Sahih al-Bukhari, n° 4986',
    status: 'published',
  },
  {
    id: 'course-purification-fiqh',
    title: 'Les règles essentielles de la purification (At-Tahara)',
    category: 'Fiqh',
    level: 'Débutant',
    duration: '10 min',
    summary:
      'Maîtriser la distinction entre purification mineure (Wudu), majeure (Ghusl) et ablution sèche (Tayammum) comme condition de validité de la prière.',
    body: `La purification rituelle précède et prépare le croyant à la prière. Le Coran établit explicitement les actes fondamentaux des ablutions dans sourate Al-Ma’idah.

• L’ablution mineure (Wudu) : Laver le visage, les avant-bras jusqu’aux coudes inclus, passer les mains mouillées sur la tête et laver les pieds jusqu’aux chevilles.

• L’ablution majeure (Ghusl) : Nécessaire après les états d’impureté majeure, elle repose sur l’intention et le lavage intégral du corps avec de l’eau pure.

• Le Tayammum (ablution sèche) : Autorisé par miséricorde en l’absence d’eau ou lorsque son usage nuit à la santé, en frappant légèrement de la terre ou une surface naturelle propre pour s’essuyer le visage et les mains.`,
    sourceRef: 'Coran, Al-Ma’idah (5:6) & An-Nisa (4:43)',
    status: 'published',
  },
  {
    id: 'course-ethique-bon-comportement',
    title: 'Le bon comportement (Husn al-Khuluq) au quotidien',
    category: 'Éthique',
    level: 'Intermédiaire',
    duration: '14 min',
    summary:
      'Explorer la place centrale de la véracité, de la douceur, du respect des parents et de la bienveillance envers le voisinage en islam.',
    body: `Le culte islamique est indissociable de la noblesse de caractère. L’adoration authentique transforme la parole, le regard et la manière de traiter autrui.

• La véracité et la confiance : Honorer ses engagements et dire la vérité même lorsqu’elle demande du courage.

• La piété filiale : Le Coran associe immédiatement la bonté envers les parents à l’adoration exclusive d’Allah (Al-Isra, 17:23-24).

• La mesure et la clémence : Maîtriser sa colère, pardonner lorsque cela rapproche du bien et s’abstenir de toute parole qui blesse ou médît.`,
    sourceRef: 'Coran, Al-Qalam (68:4) & Al-Isra (17:23-24) ; Sahih al-Bukhari, n° 6035',
    status: 'published',
  },
];

export const VERIFIED_STORIES: StoryItem[] = [
  {
    id: 'story-hijrah-caverne',
    title: 'L’Hégire et la sérénité dans la grotte de Thawr',
    category: 'Histoire',
    readTime: '6 min',
    summary:
      'Le départ vers Médine du Prophète Muhammad (paix et salut sur lui) et d’Abu Bakr, un moment décisif de confiance absolue en Allah.',
    body: `Lorsque les persécutions à La Mecque devinrent insoutenables, l’autorisation d’émigrer vers Yathrib (Médine) fut accordée. Accompagné de son fidèle compagnon Abu Bakr as-Siddiq, le Prophète quitta la ville de nuit et trouva refuge dans la grotte de Thawr pendant trois nuits.

Alors que les poursuivants s’approchèrent jusqu’à l’entrée de la caverne, Abu Bakr craignit pour la vie du Prophète. Le Prophète le rassura par des paroles immortalisées dans le Coran : « Ne t’afflige pas, car Allah est avec nous. »

Cet épisode marque non seulement le début du calendrier hégirien, mais illustre également l’équilibre entre la préparation rigoureuse des moyens terrestres (guide, provisions, itinéraire) et la confiance pleine et entière (Tawakkul) en la protection divine.`,
    lesson:
      'Allier une organisation réfléchie et une confiance sereine en Allah face aux épreuves.',
    sourceRef: 'Coran, At-Tawbah (9:40) ; Sahih al-Bukhari, n° 3905',
    status: 'published',
  },
  {
    id: 'story-ibrahim-construction',
    title: 'Ibrahim et Ismaïl : l’élévation des fondations de la Kaaba',
    category: 'Prophètes',
    readTime: '5 min',
    summary:
      'L’histoire d’obéissance et d’humilité des prophètes Ibrahim et Ismaïl lors de la reconstruction de la Maison Sacrée à La Mecque.',
    body: `Sur ordre d’Allah, le prophète Ibrahim et son fils Ismaïl (paix sur eux) élevèrent les assises de la Maison Sacrée à La Mecque. Malgré l’ampleur de leur tâche et la noblesse de leur rang prophétique, ils ne cessèrent d’implorer l’acceptation divine :

« Ô notre Seigneur, accepte ceci de notre part ! Car c’est Toi l’Audient, l’Omniscient. »

Leur prière demeure un modèle d’humilité pour tout croyant : accomplir de grandes œuvres ne suffit pas ; il convient de demander à Allah de les agréer avec sincérité et pureté d’intention.`,
    lesson:
      'La sincérité et la modestie après une bonne action comptent autant que l’action elle-même.',
    sourceRef: 'Coran, Al-Baqarah (2:127-128)',
    status: 'published',
  },
  {
    id: 'story-yusuf-pardon',
    title: 'Le prophète Youssouf : la patience et le pardon',
    category: 'Prophètes',
    readTime: '7 min',
    summary:
      'De la trahison de ses frères à la responsabilité en Égypte, le récit coranique qualifié de « plus beau récit ».',
    body: `Éprouvé par la jalousie de ses frères, jeté au fond d’un puits, vendu loin des siens puis emprisonné injustement pendant des années, le prophète Youssouf (paix sur lui) maintint sa droiture et sa confiance envers Allah.

Lorsqu’il accéda à une haute responsabilité en Égypte et que ses frères vinrent solliciter son aide lors des années de famine, il avait tout pouvoir de se venger. Pourtant, lorsqu’il se révéla à eux, il choisit la grandeur du pardon : « Pas de récriminations contre vous aujourd’hui ! Qu’Allah vous pardonne. »`,
    lesson:
      'La constance dans la piété et la capacité à pardonner lorsqu’on détient la force témoignent d’une foi mûre.',
    sourceRef: 'Coran, Youssouf (12:3 & 12:92)',
    status: 'published',
  },
  {
    id: 'story-bilal-constance',
    title: 'Bilal ibn Rabah : la voix de la constance',
    category: 'Compagnons',
    readTime: '5 min',
    summary:
      'Le parcours de Bilal, affranchi par Abu Bakr et premier muezzin de l’islam, symbole d’égalité et de fermeté dans la foi.',
    body: `D’origine abyssinienne et réduit en esclavage à La Mecque, Bilal fut l’un des tout premiers à embrasser l’islam. Soumis aux supplices sous la chaleur du désert pour renoncer à sa foi, il répétait inlassablement un seul mot : « Ahad, Ahad ! » (Unique, Unique !).

Affranchi par Abu Bakr as-Siddiq, il devint un compagnon proche du Prophète (paix et salut sur lui), qui lui confia l’honneur de lancer le tout premier appel à la prière (Adhan) à Médine, puis de monter sur la Kaaba lors de la conquête pacifique de La Mecque.`,
    lesson:
      'En islam, la dignité humaine ne dépend ni de l’origine ni du statut social, mais de la piété et de la constance.',
    sourceRef: 'Coran, Al-Hujurat (49:13) ; Sira d’Ibn Hisham & Sahih al-Bukhari, n° 3754',
    status: 'published',
  },
];

export const VERIFIED_QUIZ_QUESTIONS: QuizQuestionItem[] = [
  {
    id: 'q-sourates-total',
    category: 'Coran',
    difficulty: 'Facile',
    question: 'Combien de sourates contient le Saint Coran ?',
    options: ['110 sourates', '114 sourates', '120 sourates', '99 sourates'],
    correctIndex: 1,
    explanation: 'Le Mushaf rassemble exactement 114 sourates, de Al-Fatiha à An-Nas.',
    sourceRef: 'Consensus du Mushaf Uthmani',
    status: 'published',
  },
  {
    id: 'q-premiere-revelation',
    category: 'Coran',
    difficulty: 'Facile',
    question: 'Quelle sourate contient les tout premiers versets révélés au Prophète ?',
    options: ['Al-Fatiha (1)', 'Al-Ikhlas (112)', 'Al-Alaq (96)', 'Al-Muzzammil (73)'],
    correctIndex: 2,
    explanation:
      'Les cinq premiers versets de sourate Al-Alaq (« Lis, au nom de ton Seigneur qui a créé ») marquent le début de la révélation.',
    sourceRef: 'Coran, Al-Alaq (96:1-5) ; Sahih al-Bukhari, n° 3',
    status: 'published',
  },
  {
    id: 'q-verset-trone',
    category: 'Coran',
    difficulty: 'Moyen',
    question: 'Dans quelle sourate se trouve Ayat al-Kursi (le verset du Trône) ?',
    options: ['Al-Imran (3:255)', 'Al-Baqarah (2:255)', 'An-Nisa (4:55)', 'Al-Hashr (59:22)'],
    correctIndex: 1,
    explanation: 'Ayat al-Kursi est le 255e verset de la sourate Al-Baqarah.',
    sourceRef: 'Coran, Al-Baqarah (2:255) ; Sahih Muslim, n° 810',
    status: 'published',
  },
  {
    id: 'q-piliers-nombre',
    category: 'Piliers',
    difficulty: 'Facile',
    question: 'Combien de prières quotidiennes obligatoires sont prescrites en islam ?',
    options: ['Trois prières', 'Quatre prières', 'Cinq prières', 'Six prières'],
    correctIndex: 2,
    explanation: 'Les cinq prières obligatoires sont Fajr, Dhuhr, Asr, Maghrib et Isha.',
    sourceRef: 'Sahih al-Bukhari, n° 349 ; Sahih Muslim, n° 163',
    status: 'published',
  },
  {
    id: 'q-wudu-obligations',
    category: 'Piliers',
    difficulty: 'Moyen',
    question: 'Quelle sourate énonce directement les actes fondamentaux des ablutions (Wudu) ?',
    options: ['Al-Baqarah', 'Al-Ma’idah', 'Al-Kahf', 'Youssouf'],
    correctIndex: 1,
    explanation: 'Le verset 6 de la sourate Al-Ma’idah décrit le lavage du visage, des mains jusqu’aux coudes, l’essuyage de la tête et le lavage des pieds.',
    sourceRef: 'Coran, Al-Ma’idah (5:6)',
    status: 'published',
  },
  {
    id: 'q-ibrahim-ismail',
    category: 'Prophètes',
    difficulty: 'Facile',
    question: 'Quel fils du prophète Ibrahim l’a aidé à élever les fondations de la Kaaba ?',
    options: ['Ishaq', 'Ismaïl', 'Yaqub', 'Youssouf'],
    correctIndex: 1,
    explanation: 'Ibrahim et Ismaïl ont élevé ensemble les assises de la Maison Sacrée à La Mecque.',
    sourceRef: 'Coran, Al-Baqarah (2:127)',
    status: 'published',
  },
  {
    id: 'q-sira-grotte-thawr',
    category: 'Sira',
    difficulty: 'Moyen',
    question: 'Qui accompagna le Prophète Muhammad (paix et salut sur lui) dans la grotte de Thawr lors de l’Hégire ?',
    options: ['Omar ibn al-Khattab', 'Ali ibn Abi Talib', 'Abu Bakr as-Siddiq', 'Bilal ibn Rabah'],
    correctIndex: 2,
    explanation: 'Abu Bakr as-Siddiq accompagna le Prophète durant l’Hégire vers Médine.',
    sourceRef: 'Coran, At-Tawbah (9:40) ; Sahih al-Bukhari, n° 3905',
    status: 'published',
  },
  {
    id: 'q-sira-premier-muezzin',
    category: 'Sira',
    difficulty: 'Facile',
    question: 'Qui fut choisi comme premier muezzin de l’islam à Médine ?',
    options: ['Zayd ibn Haritha', 'Bilal ibn Rabah', 'Salman al-Farisi', 'Ammar ibn Yasir'],
    correctIndex: 1,
    explanation: 'Bilal ibn Rabah fut le premier muezzin désigné par le Prophète à Médine.',
    sourceRef: 'Sahih al-Bukhari, n° 3754',
    status: 'published',
  },
];

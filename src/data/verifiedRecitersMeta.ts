import type { ReciterEra } from '../types';

export interface VerifiedReciterMeta {
  country: string;
  era: ReciterEra;
  featuredRank?: number;
  ayahReciterId?: string;
  aliases: string[];
  displayName?: string;
}

/**
 * Métadonnées strictement vérifiées (pays d'origine, époque, alias de recherche et correspondance
 * Al-Quran Cloud verset par verset) indexées par l'identifiant numérique exact de l'API MP3Quran v3.
 *
 * Règle d'intégrité : aucune biographie, photographie ni information non vérifiée n'est ajoutée.
 * Tous les autres récitateurs de l'API restent affichés sans pays ni biographie inventés.
 */
export const VERIFIED_RECITERS_META: Record<number, VerifiedReciterMeta> = {
  // 10 récitateurs demandés explicitement
  54: {
    displayName: 'Abdul Rahman Al-Sudais',
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 1,
    ayahReciterId: 'ar.abdurrahmaansudais',
    aliases: ['sudais', 'soudais', 'al-sudais', 'as-sudais', 'abdurrahmaan'],
  },
  31: {
    displayName: 'Saud Al-Shuraim',
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 2,
    ayahReciterId: 'ar.saoodshuraym',
    aliases: ['shuraim', 'shuraym', 'cherim', 'chouraim', 'saoud'],
  },
  123: {
    displayName: 'Mishary Rashid Alafasy',
    country: 'Koweït',
    era: 'moderne',
    featuredRank: 3,
    ayahReciterId: 'ar.alafasy',
    aliases: ['alafasy', 'afasy', 'afasi', 'alafasi', 'mishary', 'michari'],
  },
  102: {
    displayName: 'Maher Al-Muaiqly',
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 4,
    ayahReciterId: 'ar.mahermuaiqly',
    aliases: ['muaiqly', 'meaqli', 'mouaiqly', 'moaiqly', 'maher'],
  },
  51: {
    displayName: 'Abdul Basit Abdus Samad',
    country: 'Égypte',
    era: 'ancien',
    featuredRank: 5,
    ayahReciterId: 'ar.abdulbasitmurattal',
    aliases: ['abdul basit', 'abdelbassit', 'abdelsamad', 'abdulsamad', 'abdulbasit', 'basset'],
  },
  112: {
    displayName: 'Mohamed Siddiq Al-Minshawi',
    country: 'Égypte',
    era: 'ancien',
    featuredRank: 6,
    ayahReciterId: 'ar.minshawi',
    aliases: ['minshawi', 'menchawi', 'siddiq'],
  },
  118: {
    displayName: 'Mahmoud Khalil Al-Husary',
    country: 'Égypte',
    era: 'ancien',
    featuredRank: 7,
    ayahReciterId: 'ar.husary',
    aliases: ['husary', 'hussary', 'housary', 'khalil'],
  },
  89: {
    displayName: 'Hani ar-Rifai',
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 8,
    ayahReciterId: 'ar.hanirifai',
    aliases: ['hani', 'rifai', 'arrefay', 'arrifai'],
  },
  92: {
    displayName: 'Yasser Al-Dosari',
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 9,
    aliases: ['yasser', 'dosari', 'doussari', 'dossari'],
  },
  86: {
    displayName: 'Nasser Al-Qatami',
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 10,
    aliases: ['nasser', 'naser', 'qatami', 'qattami', 'qatamy'],
  },

  // Autres grandes figures et maîtres vérifiés
  74: {
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 11,
    ayahReciterId: 'ar.hudhaify',
    aliases: ['hudhaify', 'houdayfi', 'hudaifi', 'huthaifi'],
  },
  121: {
    country: 'Égypte',
    era: 'ancien',
    featuredRank: 12,
    aliases: ['banna', 'albanna', 'mahmoud ali'],
  },
  125: {
    country: 'Égypte',
    era: 'ancien',
    featuredRank: 13,
    aliases: ['mustafa ismail', 'moustapha ismail'],
  },
  106: {
    country: 'Égypte',
    era: 'ancien',
    featuredRank: 14,
    aliases: ['tablawi', 'tablaway'],
  },
  30: {
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 15,
    aliases: ['ghamdi', 'ghamidi', 'saad'],
  },
  76: {
    country: 'Arabie saoudite',
    era: 'ancien',
    featuredRank: 16,
    aliases: ['ali jaber', 'ali jabber'],
  },
  109: {
    country: 'Arabie saoudite',
    era: 'ancien',
    featuredRank: 17,
    ayahReciterId: 'ar.muhammadayyoub',
    aliases: ['ayoub', 'ayyoub', 'ayyub'],
  },
  111: {
    country: 'Égypte',
    era: 'moderne',
    featuredRank: 18,
    ayahReciterId: 'ar.muhammadjibreel',
    aliases: ['jibreel', 'jibril', 'djibril'],
  },
  4: {
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 19,
    ayahReciterId: 'ar.shaatree',
    aliases: ['shatri', 'shaatree', 'chateri', 'abu bakr'],
  },
  5: {
    country: 'Arabie saoudite',
    era: 'moderne',
    featuredRank: 20,
    ayahReciterId: 'ar.ahmedajamy',
    aliases: ['ajamy', 'ajami', 'ajmy'],
  },
  60: {
    country: 'Arabie saoudite',
    era: 'moderne',
    ayahReciterId: 'ar.abdullahbasfar',
    aliases: ['basfar', 'basfer'],
  },
  81: {
    country: 'Yémen',
    era: 'moderne',
    aliases: ['fares abbad', 'faress abbad'],
  },
  43: {
    country: 'Arabie saoudite',
    era: 'moderne',
    aliases: ['budair', 'bedair', 'salah'],
  },
  46: {
    country: 'Émirats arabes unis',
    era: 'moderne',
    aliases: ['bukhatir', 'boukhater'],
  },
  24: {
    country: 'Émirats arabes unis',
    era: 'moderne',
    aliases: ['tunaiji', 'khalifa'],
  },
  217: {
    country: 'Arabie saoudite',
    era: 'moderne',
    aliases: ['balilah', 'balila', 'baleela', 'bandar'],
  },
  208: {
    country: 'Libye',
    era: 'moderne',
    aliases: ['dokali', 'addokali', 'alalim', 'qalun'],
  },
  178: {
    country: 'Arabie saoudite',
    era: 'moderne',
    aliases: ['ibrahim dosari', 'ibrahim aldosari'],
  },
  61: {
    country: 'Arabie saoudite',
    era: 'ancien',
    aliases: ['khayyat', 'khayatt'],
  },
};

import type { RiwayaInfo } from '../types';

/**
 * Référentiel des principales Riwayat (transmissions) et Qira'at (lectures canoniques).
 * Les identifiants numériques (id) correspondent exactement à l'API officielle MP3Quran v3 (/riwayat).
 * Distinction stricte : le Lecteur (Imam de la Qira'a) transmet à des Transmetteurs (Ruwat / Riwayat).
 */
export const RIWAYAT_CATALOG: RiwayaInfo[] = [
  {
    id: 1,
    slug: 'hafs-an-asim',
    riwayaName: 'Hafs',
    qiraaReader: '‘Asim ibn Abi an-Najud (Koufa)',
    shortLabel: 'Hafs ‘an ‘Asim',
    regionNote: 'Très largement répandue dans le monde musulman (Moyen-Orient, Asie, Europe, Afrique de l’Est).',
    description: 'Transmission de Hafs ibn Sulayman d’après le lecteur canonique ‘Asim de Koufa.',
  },
  {
    id: 2,
    slug: 'warsh-an-nafi',
    riwayaName: 'Warsh',
    qiraaReader: 'Nafi‘ al-Madani (Médine)',
    shortLabel: 'Warsh ‘an Nafi‘',
    regionNote: 'Majoritaire au Maghreb (Maroc, Algérie, Mauritanie) et très présente en Afrique de l’Ouest.',
    description: 'Transmission de Warsh (‘Uthman ibn Sa‘id) d’après l’Imam Nafi‘ de Médine.',
  },
  {
    id: 5,
    slug: 'qalun-an-nafi',
    riwayaName: 'Qalun',
    qiraaReader: 'Nafi‘ al-Madani (Médine)',
    shortLabel: 'Qalun ‘an Nafi‘',
    regionNote: 'Majoritaire en Libye, en Tunisie et dans certaines régions d’Afrique de l’Ouest.',
    description: 'Transmission de Qalun (‘Isa ibn Mina) d’après l’Imam Nafi‘ de Médine.',
  },
  {
    id: 13,
    slug: 'al-duri-an-abi-amr',
    riwayaName: 'Ad-Duri',
    qiraaReader: 'Abu ‘Amr al-Basri (Bassorah)',
    shortLabel: 'Ad-Duri ‘an Abi ‘Amr',
    regionNote: 'Traditionnellement répandue au Soudan et dans plusieurs régions d’Afrique de l’Est et de l’Ouest.',
    description: 'Transmission d’Abu ‘Umar ad-Duri d’après le lecteur canonique Abu ‘Amr de Bassorah.',
  },
  {
    id: 7,
    slug: 'al-susi-an-abi-amr',
    riwayaName: 'As-Susi',
    qiraaReader: 'Abu ‘Amr al-Basri (Bassorah)',
    shortLabel: 'As-Susi ‘an Abi ‘Amr',
    regionNote: 'Étudiée dans les instituts spécialisés dans les dix lectures canoniques.',
    description: 'Transmission de Salih ibn Ziyad as-Susi d’après Abu ‘Amr de Bassorah.',
  },
  {
    id: 12,
    slug: 'al-duri-an-al-kisai',
    riwayaName: 'Ad-Duri',
    qiraaReader: 'Al-Kisa’i (Koufa)',
    shortLabel: 'Ad-Duri ‘an Al-Kisa’i',
    regionNote: 'Une des deux transmissions de la lecture d’Al-Kisa’i.',
    description: 'Transmission d’Ad-Duri d’après le lecteur canonique ‘Ali ibn Hamza al-Kisa’i.',
  },
  {
    id: 15,
    slug: 'shubah-an-asim',
    riwayaName: 'Shu‘bah',
    qiraaReader: '‘Asim ibn Abi an-Najud (Koufa)',
    shortLabel: 'Shu‘bah ‘an ‘Asim',
    regionNote: 'Seconde transmission canonique de la lecture d’‘Asim (aux côtés de Hafs).',
    description: 'Transmission d’Abu Bakr Shu‘bah ibn ‘Ayyash d’après l’Imam ‘Asim.',
  },
  {
    id: 4,
    slug: 'al-bazzi-an-ibn-kathir',
    riwayaName: 'Al-Bazzi',
    qiraaReader: 'Ibn Kathir al-Makki (La Mecque)',
    shortLabel: 'Al-Bazzi ‘an Ibn Kathir',
    regionNote: 'Première transmission canonique de la lecture d’Ibn Kathir.',
    description: 'Transmission d’Ahmad al-Bazzi d’après l’Imam Ibn Kathir de La Mecque.',
  },
  {
    id: 6,
    slug: 'qunbul-an-ibn-kathir',
    riwayaName: 'Qunbul',
    qiraaReader: 'Ibn Kathir al-Makki (La Mecque)',
    shortLabel: 'Qunbul ‘an Ibn Kathir',
    regionNote: 'Seconde transmission canonique de la lecture d’Ibn Kathir.',
    description: 'Transmission de Muhammad ibn ‘Abd ar-Rahman (Qunbul) d’après Ibn Kathir.',
  },
  {
    id: 3,
    slug: 'khalaf-an-hamzah',
    riwayaName: 'Khalaf',
    qiraaReader: 'Hamzah az-Zayyat (Koufa)',
    shortLabel: 'Khalaf ‘an Hamzah',
    regionNote: 'Étudiée dans les chaînes d’enseignement des lectures canoniques.',
    description: 'Transmission de Khalaf ibn Hisham d’après l’Imam Hamzah de Koufa.',
  },
  {
    id: 18,
    slug: 'warsh-azraq',
    riwayaName: 'Warsh (voie Al-Azraq)',
    qiraaReader: 'Nafi‘ al-Madani (Médine)',
    shortLabel: 'Warsh (Al-Azraq)',
    regionNote: 'Voie classique de la transmission de Warsh, majoritaire au Maghreb.',
    description: 'Voie transmise par Yusuf al-Azraq d’après Warsh ‘an Nafi‘.',
  },
  {
    id: 10,
    slug: 'warsh-asbahani',
    riwayaName: 'Warsh (voie Al-Asbahani)',
    qiraaReader: 'Nafi‘ al-Madani (Médine)',
    shortLabel: 'Warsh (Al-Asbahani)',
    regionNote: 'Voie reconnue de la transmission de Warsh.',
    description: 'Voie transmise par Abu Bakr al-Asbahani d’après Warsh ‘an Nafi‘.',
  },
  {
    id: 8,
    slug: 'qalun-abi-nasheet',
    riwayaName: 'Qalun (voie Abi Nashit)',
    qiraaReader: 'Nafi‘ al-Madani (Médine)',
    shortLabel: 'Qalun (Abi Nashit)',
    regionNote: 'Voie transmise par Abu Nashit d’après Qalun ‘an Nafi‘.',
    description: 'Transmission de Qalun ‘an Nafi‘ par la voie d’Abu Nashit.',
  },
  {
    id: 9,
    slug: 'ruways-rawh-yaqub',
    riwayaName: 'Ruways & Rawh',
    qiraaReader: 'Ya‘qub al-Hadrami (Bassorah)',
    shortLabel: 'Ruways & Rawh ‘an Ya‘qub',
    regionNote: 'Lecture canonique parmi les dix lectures (Al-Qira’at al-‘Ashr).',
    description: 'Les deux transmissions canoniques de l’Imam Ya‘qub al-Hadrami.',
  },
  {
    id: 11,
    slug: 'al-bazzi-qunbul-ibn-kathir',
    riwayaName: 'Al-Bazzi & Qunbul',
    qiraaReader: 'Ibn Kathir al-Makki (La Mecque)',
    shortLabel: 'Ibn Kathir (2 transmissions)',
    regionNote: 'Enregistrement réunissant les deux transmissions d’Ibn Kathir.',
    description: 'Lecture de La Mecque attribuée à Ibn Kathir al-Makki.',
  },
  {
    id: 16,
    slug: 'ibn-dhakwan-ibn-amir',
    riwayaName: 'Ibn Dhakwan',
    qiraaReader: 'Ibn ‘Amir ad-Dimashqi (Damas)',
    shortLabel: 'Ibn Dhakwan ‘an Ibn ‘Amir',
    regionNote: 'Transmise dans la tradition des sept lectures canoniques.',
    description: 'Transmission d’Ibn Dhakwan d’après Ibn ‘Amir de Damas.',
  },
  {
    id: 19,
    slug: 'hisham-ibn-amir',
    riwayaName: 'Hisham',
    qiraaReader: 'Ibn ‘Amir ad-Dimashqi (Damas)',
    shortLabel: 'Hisham ‘an Ibn ‘Amir',
    regionNote: 'Transmise dans la tradition des sept lectures canoniques.',
    description: 'Transmission de Hisham ibn ‘Ammar d’après Ibn ‘Amir de Damas.',
  },
  {
    id: 20,
    slug: 'ibn-jammaz-abi-jafar',
    riwayaName: 'Ibn Jammaz',
    qiraaReader: 'Abu Ja‘far al-Madani (Médine)',
    shortLabel: 'Ibn Jammaz ‘an Abi Ja‘far',
    regionNote: 'Parmi les dix lectures canoniques.',
    description: 'Transmission d’Ibn Jammaz d’après Abu Ja‘far de Médine.',
  },
];

export const RIWAYA_BY_ID = new Map<number, RiwayaInfo>(RIWAYAT_CATALOG.map((r) => [r.id, r]));

export function getRiwayaInfo(rewayaId: number, fallbackLabel?: string): {
  riwayaLabel: string;
  qiraaReader: string;
} {
  const found = RIWAYA_BY_ID.get(rewayaId);
  if (found) {
    return {
      riwayaLabel: found.shortLabel,
      qiraaReader: found.qiraaReader,
    };
  }
  return {
    riwayaLabel: fallbackLabel || 'Non précisée',
    qiraaReader: 'Non précisé',
  };
}

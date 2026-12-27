export type GeoPlaceKind = 'country' | 'island' | 'region' | 'city' | 'village';

export interface GeoLocationItem {
  id: string;
  name: string;
  displayName: string;
  country: string;
  countryCode: string;
  territoryOrIsland?: string;
  region?: string;
  department?: string;
  city?: string;
  village?: string;
  placeType: GeoPlaceKind;
  latitude: number;
  longitude: number;
  source: 'curated_seed' | 'openstreetmap';
  attribution: string;
}

export interface CountryOption {
  code: string;
  name: string;
}

/**
 * Codes ISO-3166-1 alpha-2 officiels (pays et territoires habités du monde entier).
 * Les noms localisés en français sont produits nativement par Intl.DisplayNames(['fr'], { type: 'region' }).
 */
const ISO_REGION_CODES: readonly string[] = [
  'AF','AL','DZ','AS','AD','AO','AI','AG','AR','AM','AW','AU','AT','AZ',
  'BS','BH','BD','BB','BY','BE','BZ','BJ','BM','BT','BO','BQ','BA','BW','BR','BN','BG','BF','BI',
  'CV','KH','CM','CA','KY','CF','TD','CL','CN','CO','KM','CG','CD','CK','CR','CI','HR','CU','CW','CY','CZ',
  'DK','DJ','DM','DO',
  'EC','EG','SV','GQ','ER','EE','SZ','ET',
  'FK','FO','FJ','FI','FR','GF','PF',
  'GA','GM','GE','DE','GH','GI','GR','GL','GD','GP','GU','GT','GG','GN','GW','GY',
  'HT','HN','HK','HU',
  'IS','IN','ID','IR','IQ','IE','IM','IL','IT',
  'JM','JP','JE','JO',
  'KZ','KE','KI','KP','KR','KW','KG',
  'LA','LV','LB','LS','LR','LY','LI','LT','LU',
  'MO','MG','MW','MY','MV','ML','MT','MH','MQ','MR','MU','YT','MX','FM','MD','MC','MN','ME','MS','MA','MZ','MM',
  'NA','NR','NP','NL','NC','NZ','NI','NE','NG','NU','MK','MP','NO',
  'OM',
  'PK','PW','PS','PA','PG','PY','PE','PH','PL','PT','PR',
  'QA',
  'RE','RO','RU','RW',
  'BL','SH','KN','LC','MF','PM','VC','WS','SM','ST','SA','SN','RS','SC','SL','SG','SX','SK','SI','SB','SO','ZA','SS','ES','LK','SD','SR','SE','CH','SY',
  'TW','TJ','TZ','TH','TL','TG','TO','TT','TN','TR','TM','TC','TV',
  'UG','UA','AE','GB','US','UY','UZ',
  'VU','VA','VE','VN','VG','VI',
  'WF','EH','YE','ZM','ZW',
];

let cachedCountries: CountryOption[] | null = null;

export function getWorldCountriesFr(): CountryOption[] {
  if (cachedCountries) return cachedCountries;
  const display =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames(['fr'], { type: 'region' })
      : null;

  const list = ISO_REGION_CODES.map((code) => ({
    code,
    name: display?.of(code) ?? code,
  })).filter((entry) => entry.name && entry.name !== entry.code);

  list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  cachedCountries = list;
  return list;
}

/**
 * Sélection de repères vérifiés immédiatement disponibles même hors connexion
 * (notamment l'océan Indien demandé, la France et de grandes villes mondiales).
 * La recherche complète de pays, îles, régions, villes et villages repose en direct sur OpenStreetMap.
 */
export const FEATURED_LOCATIONS: GeoLocationItem[] = [
  {
    id: 'seed_yt_mamoudzou',
    name: 'Mamoudzou',
    displayName: 'Mamoudzou, Mayotte',
    country: 'France',
    countryCode: 'YT',
    territoryOrIsland: 'Mayotte',
    region: 'Mayotte',
    city: 'Mamoudzou',
    placeType: 'city',
    latitude: -12.7806,
    longitude: 45.2279,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM / IGN)',
  },
  {
    id: 'seed_yt_dzaoudzi',
    name: 'Dzaoudzi (Petite-Terre)',
    displayName: 'Dzaoudzi, Petite-Terre, Mayotte',
    country: 'France',
    countryCode: 'YT',
    territoryOrIsland: 'Petite-Terre · Mayotte',
    region: 'Mayotte',
    city: 'Dzaoudzi',
    placeType: 'island',
    latitude: -12.7888,
    longitude: 45.2699,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM / IGN)',
  },
  {
    id: 'seed_km_moroni',
    name: 'Moroni',
    displayName: 'Moroni, Grande Comore, Comores',
    country: 'Comores',
    countryCode: 'KM',
    territoryOrIsland: 'Grande Comore (Ngazidja)',
    region: 'Ngazidja',
    city: 'Moroni',
    placeType: 'city',
    latitude: -11.7172,
    longitude: 43.2473,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_km_mutsamudu',
    name: 'Mutsamudu',
    displayName: 'Mutsamudu, Anjouan, Comores',
    country: 'Comores',
    countryCode: 'KM',
    territoryOrIsland: 'Anjouan (Ndzuwani)',
    region: 'Anjouan',
    city: 'Mutsamudu',
    placeType: 'island',
    latitude: -12.1667,
    longitude: 44.3994,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_km_fomboni',
    name: 'Fomboni',
    displayName: 'Fomboni, Mohéli, Comores',
    country: 'Comores',
    countryCode: 'KM',
    territoryOrIsland: 'Mohéli (Mwali)',
    region: 'Mohéli',
    city: 'Fomboni',
    placeType: 'island',
    latitude: -12.28,
    longitude: 43.7425,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_re_saint_denis',
    name: 'Saint-Denis',
    displayName: 'Saint-Denis, La Réunion',
    country: 'France',
    countryCode: 'RE',
    territoryOrIsland: 'La Réunion',
    region: 'La Réunion',
    city: 'Saint-Denis',
    placeType: 'island',
    latitude: -20.8823,
    longitude: 55.4504,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM / IGN)',
  },
  {
    id: 'seed_mg_antananarivo',
    name: 'Antananarivo',
    displayName: 'Antananarivo, Madagascar',
    country: 'Madagascar',
    countryCode: 'MG',
    territoryOrIsland: 'Madagascar',
    region: 'Analamanga',
    city: 'Antananarivo',
    placeType: 'city',
    latitude: -18.8792,
    longitude: 47.5079,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_mu_port_louis',
    name: 'Port-Louis',
    displayName: 'Port-Louis, Maurice',
    country: 'Maurice',
    countryCode: 'MU',
    territoryOrIsland: 'Île Maurice',
    region: 'Port-Louis',
    city: 'Port-Louis',
    placeType: 'island',
    latitude: -20.1609,
    longitude: 57.5012,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_sc_victoria',
    name: 'Victoria',
    displayName: 'Victoria, Mahé, Seychelles',
    country: 'Seychelles',
    countryCode: 'SC',
    territoryOrIsland: 'Mahé · Seychelles',
    region: 'Mahé',
    city: 'Victoria',
    placeType: 'island',
    latitude: -4.6191,
    longitude: 55.4513,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_fr_paris',
    name: 'Paris',
    displayName: 'Paris, Île-de-France, France',
    country: 'France',
    countryCode: 'FR',
    region: 'Île-de-France',
    city: 'Paris',
    placeType: 'city',
    latitude: 48.8566,
    longitude: 2.3522,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM / IGN)',
  },
  {
    id: 'seed_fr_marseille',
    name: 'Marseille',
    displayName: 'Marseille, Provence-Alpes-Côte d’Azur, France',
    country: 'France',
    countryCode: 'FR',
    region: 'Provence-Alpes-Côte d’Azur',
    city: 'Marseille',
    placeType: 'city',
    latitude: 43.2965,
    longitude: 5.3698,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_fr_lyon',
    name: 'Lyon',
    displayName: 'Lyon, Auvergne-Rhône-Alpes, France',
    country: 'France',
    countryCode: 'FR',
    region: 'Auvergne-Rhône-Alpes',
    city: 'Lyon',
    placeType: 'city',
    latitude: 45.764,
    longitude: 4.8357,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_yt_boueni',
    name: 'Bouéni',
    displayName: 'Bouéni, Mayotte',
    country: 'France',
    countryCode: 'YT',
    territoryOrIsland: 'Mayotte',
    region: 'Mayotte',
    village: 'Bouéni',
    placeType: 'village',
    latitude: -12.9056,
    longitude: 45.0786,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_sn_dakar',
    name: 'Dakar',
    displayName: 'Dakar, Sénégal',
    country: 'Sénégal',
    countryCode: 'SN',
    region: 'Dakar',
    city: 'Dakar',
    placeType: 'city',
    latitude: 14.7167,
    longitude: -17.4677,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_ma_casablanca',
    name: 'Casablanca',
    displayName: 'Casablanca, Maroc',
    country: 'Maroc',
    countryCode: 'MA',
    region: 'Casablanca-Settat',
    city: 'Casablanca',
    placeType: 'city',
    latitude: 33.5731,
    longitude: -7.5898,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_dz_alger',
    name: 'Alger',
    displayName: 'Alger, Algérie',
    country: 'Algérie',
    countryCode: 'DZ',
    region: 'Alger',
    city: 'Alger',
    placeType: 'city',
    latitude: 36.7538,
    longitude: 3.0588,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_tn_tunis',
    name: 'Tunis',
    displayName: 'Tunis, Tunisie',
    country: 'Tunisie',
    countryCode: 'TN',
    region: 'Tunis',
    city: 'Tunis',
    placeType: 'city',
    latitude: 36.8065,
    longitude: 10.1815,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_be_bruxelles',
    name: 'Bruxelles',
    displayName: 'Bruxelles, Belgique',
    country: 'Belgique',
    countryCode: 'BE',
    region: 'Région de Bruxelles-Capitale',
    city: 'Bruxelles',
    placeType: 'city',
    latitude: 50.8503,
    longitude: 4.3517,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_ca_montreal',
    name: 'Montréal',
    displayName: 'Montréal, Québec, Canada',
    country: 'Canada',
    countryCode: 'CA',
    region: 'Québec',
    city: 'Montréal',
    placeType: 'city',
    latitude: 45.5017,
    longitude: -73.5673,
    source: 'curated_seed',
    attribution: 'Coordonnées géographiques de référence (OSM)',
  },
  {
    id: 'seed_sa_mecca',
    name: 'La Mecque',
    displayName: 'La Mecque, Arabie Saoudite',
    country: 'Arabie saoudite',
    countryCode: 'SA',
    region: 'La Mecque',
    city: 'La Mecque',
    placeType: 'city',
    latitude: 21.422487,
    longitude: 39.826206,
    source: 'curated_seed',
    attribution: 'Coordonnées officielles de la Kaaba',
  },
];

export const INDIAN_OCEAN_SHORTCUTS: GeoLocationItem[] = FEATURED_LOCATIONS.filter((l) =>
  ['YT', 'KM', 'RE', 'MG', 'MU', 'SC', 'FR'].includes(l.countryCode),
).slice(0, 9);

export function filterFeaturedLocations(
  query: string,
  countryCode?: string,
  type?: GeoPlaceKind | 'all',
): GeoLocationItem[] {
  const q = query.trim().toLowerCase();
  return FEATURED_LOCATIONS.filter((item) => {
    if (countryCode && item.countryCode.toUpperCase() !== countryCode.toUpperCase()) {
      return false;
    }
    if (type && type !== 'all' && item.placeType !== type) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.name,
      item.displayName,
      item.country,
      item.territoryOrIsland,
      item.region,
      item.city,
      item.village,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

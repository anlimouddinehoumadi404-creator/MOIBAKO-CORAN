import type { GeoLocationItem, GeoPlaceKind } from '../data/worldLocations';

export interface GeoSearchResponse {
  results: GeoLocationItem[];
  page: number;
  hasMore: boolean;
  provider: string;
  attribution: string;
}

export interface GeoReverseResponse {
  location: GeoLocationItem | null;
  provider: string;
  attribution: string;
}

export interface MagneticDeclinationData {
  declinationDeg: number;
  inclinationDeg: number | null;
  horizontalIntensityNt: number | null;
  totalIntensityNt: number | null;
  model: string;
  date: string;
  source: string;
}

export interface ElevationData {
  elevationMeters: number;
  source: string;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error || `Erreur réseau (${res.status})`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchWorldLocations(params: {
  query: string;
  countryCode?: string;
  type?: GeoPlaceKind | 'all';
  page?: number;
  limit?: number;
}): Promise<GeoSearchResponse> {
  const qs = new URLSearchParams();
  qs.set('q', params.query.trim());
  if (params.countryCode) qs.set('countryCode', params.countryCode.toLowerCase());
  if (params.type && params.type !== 'all') qs.set('type', params.type);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 12));
  return fetchJsonWithTimeout<GeoSearchResponse>(`/api/geo/search?${qs.toString()}`);
}

export async function reverseGeocodePosition(
  latitude: number,
  longitude: number,
): Promise<GeoReverseResponse> {
  const qs = new URLSearchParams({
    lat: String(Number(latitude.toFixed(5))),
    lon: String(Number(longitude.toFixed(5))),
  });
  return fetchJsonWithTimeout<GeoReverseResponse>(`/api/geo/reverse?${qs.toString()}`);
}

export async function fetchMagneticDeclination(
  latitude: number,
  longitude: number,
): Promise<MagneticDeclinationData> {
  const qs = new URLSearchParams({
    lat: String(Number(latitude.toFixed(3))),
    lon: String(Number(longitude.toFixed(3))),
  });
  return fetchJsonWithTimeout<MagneticDeclinationData>(`/api/geo/declination?${qs.toString()}`);
}

export async function fetchElevation(
  latitude: number,
  longitude: number,
): Promise<ElevationData> {
  const qs = new URLSearchParams({
    lat: String(Number(latitude.toFixed(4))),
    lon: String(Number(longitude.toFixed(4))),
  });
  return fetchJsonWithTimeout<ElevationData>(`/api/geo/elevation?${qs.toString()}`);
}

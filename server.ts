import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SlidingWindowRateLimiter, sanitizeGeoQuery } from './src/utils/securityUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline HTTP security headers (keeps X-Frame-Options unset for iframe preview & COOP popup-safe for Firebase Auth)
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(self), camera=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const geoRateLimiter = new SlidingWindowRateLimiter(45, 60_000, 1000);
  app.use('/api/geo', (req: Request, res: Response, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'anonymous';
    const check = geoRateLimiter.check(clientIp);
    res.setHeader('X-RateLimit-Remaining', String(check.remaining));
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSeconds));
      res.status(429).json({
        error: 'Trop de requêtes géographiques. Veuillez patienter quelques secondes.',
      });
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    try {
      const pkgPath = path.resolve(__dirname, 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
      let version = typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '1.0.0';
      let buildId: string | null = null;
      let builtAt: string | null = null;

      if (isProduction) {
        const versionJsonPath = path.resolve(__dirname, 'dist', 'version.json');
        if (fs.existsSync(versionJsonPath)) {
          const buildMeta = JSON.parse(fs.readFileSync(versionJsonPath, 'utf-8')) as {
            version?: string;
            buildId?: string;
            builtAt?: string;
          };
          if (typeof buildMeta.version === 'string' && buildMeta.version.trim()) {
            version = buildMeta.version.trim();
          }
          if (typeof buildMeta.buildId === 'string' && buildMeta.buildId.trim()) {
            buildId = buildMeta.buildId.trim();
          }
          if (typeof buildMeta.builtAt === 'string' && buildMeta.builtAt.trim()) {
            builtAt = buildMeta.builtAt.trim();
          }
        }
      }

      res.json({
        version,
        buildId,
        builtAt,
        environment: isProduction ? 'production' : 'development',
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Version endpoint error:', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'Impossible de lire la version serveur.' });
    }
  });

  // ---- Geographic, WMM 2025 Declination & Elevation Proxies (Open Data, zero API keys) ----
  const GEO_UA = 'MOIBAKO-CORAN/1.0 (educational Islamic web app)';
  const OSM_ATTRIBUTION = 'Données © OpenStreetMap contributors (ODbL 1.0)';
  const MAX_CACHE_ENTRIES = 300;
  const geoCache = new Map<string, { expiresAt: number; payload: unknown }>();

  function getCached(key: string): unknown | null {
    const entry = geoCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      geoCache.delete(key);
      return null;
    }
    return entry.payload;
  }

  function setCached(key: string, payload: unknown, ttlMs: number): void {
    if (geoCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = geoCache.keys().next().value;
      if (oldestKey) geoCache.delete(oldestKey);
    }
    geoCache.set(key, { expiresAt: Date.now() + ttlMs, payload });
  }

  function parseCoord(raw: unknown, min: number, max: number): number | null {
    if (typeof raw !== 'string') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return n;
  }

  function inferPlaceKind(
    typeRaw: string | undefined,
    classRaw: string | undefined,
    address: Record<string, string | undefined>,
  ): 'country' | 'island' | 'region' | 'city' | 'village' {
    const t = (typeRaw || '').toLowerCase();
    const c = (classRaw || '').toLowerCase();
    if (t === 'country' || (c === 'boundary' && t === 'administrative' && !address.state && !address.city && !address.town && !address.village && address.country)) {
      return 'country';
    }
    if (t === 'island' || t === 'islet' || t === 'archipelago' || t === 'atoll') {
      return 'island';
    }
    if (t === 'village' || t === 'hamlet' || t === 'suburb' || t === 'locality' || t === 'neighbourhood' || t === 'quarter') {
      return 'village';
    }
    if (t === 'state' || t === 'region' || t === 'province' || t === 'county' || t === 'district' || t === 'administrative') {
      return 'region';
    }
    return 'city';
  }

  function normalizeNominatimItem(item: {
    place_id?: number;
    osm_id?: number;
    osm_type?: string;
    name?: string;
    display_name?: string;
    lat?: string;
    lon?: string;
    type?: string;
    addresstype?: string;
    class?: string;
    address?: Record<string, string | undefined>;
  }) {
    const address = item.address ?? {};
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

    const placeType = inferPlaceKind(item.addresstype || item.type, item.class, address);
    const city = address.city || address.town || address.municipality || undefined;
    const village = address.village || address.hamlet || address.suburb || address.locality || undefined;
    const territoryOrIsland =
      address.island ||
      address.archipelago ||
      address.territory ||
      (address.state && ['Mayotte', 'La Réunion', 'Réunion', 'Anjouan', 'Grande Comore', 'Mohéli', 'Guadeloupe', 'Martinique'].includes(address.state)
        ? address.state
        : undefined);
    const region = address.state || address.region || address.province || undefined;
    const department = address.county || address.state_district || undefined;
    const country = address.country || '';
    const countryCode = (address.country_code || '').toUpperCase();
    const displayName = item.display_name || item.name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    const primaryName =
      item.name ||
      village ||
      city ||
      territoryOrIsland ||
      region ||
      country ||
      displayName.split(',')[0]?.trim() ||
      displayName;

    return {
      id: `osm_${item.osm_type || 'x'}_${item.osm_id || item.place_id || `${lat}_${lon}`}`,
      name: primaryName,
      displayName,
      country,
      countryCode,
      territoryOrIsland,
      region,
      department,
      city,
      village,
      placeType,
      latitude: lat,
      longitude: lon,
      source: 'openstreetmap' as const,
      attribution: OSM_ATTRIBUTION,
    };
  }

  app.get('/api/geo/search', async (req: Request, res: Response) => {
    try {
      const q = sanitizeGeoQuery(req.query.q, 120);
      const countryCodeRaw =
        typeof req.query.countryCode === 'string' ? req.query.countryCode.trim().toLowerCase() : '';
      const countryCode = /^[a-z]{2}$/.test(countryCodeRaw) ? countryCodeRaw : '';
      const typeRaw = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'all';
      const allowedTypes = new Set(['all', 'country', 'island', 'region', 'city', 'village']);
      const typeFilter = allowedTypes.has(typeRaw) ? typeRaw : 'all';
      const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
      const page = Number.isInteger(pageRaw) && pageRaw >= 1 && pageRaw <= 10 ? pageRaw : 1;
      const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 12;
      const limit = Number.isInteger(limitRaw) && limitRaw >= 1 && limitRaw <= 20 ? limitRaw : 12;

      if (!q && !countryCode) {
        res.status(400).json({ error: 'Veuillez saisir un lieu ou choisir un pays.' });
        return;
      }

      const cacheKey = `search:${q.toLowerCase()}|${countryCode}|${typeFilter}|${page}|${limit}`;
      const hit = getCached(cacheKey);
      if (hit) {
        res.json(hit);
        return;
      }

      const fetchCount = Math.min(40, limit * page + 1);
      const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
      nomUrl.searchParams.set('format', 'jsonv2');
      nomUrl.searchParams.set('addressdetails', '1');
      nomUrl.searchParams.set('accept-language', 'fr');
      nomUrl.searchParams.set('limit', String(fetchCount));

      if (q) {
        const enrichedQuery =
          typeFilter === 'island' && !q.toLowerCase().includes('île') && !q.toLowerCase().includes('island')
            ? `${q}`
            : q;
        nomUrl.searchParams.set('q', enrichedQuery);
      } else if (countryCode) {
        nomUrl.searchParams.set('q', countryCode.toUpperCase());
      }
      if (countryCode) {
        nomUrl.searchParams.set('countrycodes', countryCode);
      }

      let normalized: Array<NonNullable<ReturnType<typeof normalizeNominatimItem>>> = [];
      let provider = 'OpenStreetMap Nominatim';

      try {
        const nomRes = await fetch(nomUrl.toString(), {
          headers: { 'User-Agent': GEO_UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(9000),
        });
        if (nomRes.ok) {
          const rows = (await nomRes.json()) as Array<Parameters<typeof normalizeNominatimItem>[0]>;
          if (Array.isArray(rows)) {
            normalized = rows
              .map((row) => normalizeNominatimItem(row))
              .filter((item): item is NonNullable<typeof item> => item !== null);
          }
        }
      } catch (err) {
        console.warn('Nominatim search fallback triggered:', err instanceof Error ? err.message : String(err));
      }

      // Photon (OpenStreetMap) fallback when Nominatim returns nothing or times out
      if (normalized.length === 0 && q) {
        provider = 'Photon (OpenStreetMap)';
        const phUrl = new URL('https://photon.komoot.io/api/');
        phUrl.searchParams.set('q', q);
        phUrl.searchParams.set('lang', 'fr');
        phUrl.searchParams.set('limit', String(Math.min(30, limit * page + 1)));
        const phRes = await fetch(phUrl.toString(), {
          headers: { 'User-Agent': GEO_UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(9000),
        });
        if (phRes.ok) {
          const data = (await phRes.json()) as {
            features?: Array<{
              geometry?: { coordinates?: [number, number] };
              properties?: {
                osm_id?: number;
                osm_type?: string;
                osm_key?: string;
                osm_value?: string;
                type?: string;
                name?: string;
                country?: string;
                countrycode?: string;
                state?: string;
                county?: string;
                city?: string;
                district?: string;
              };
            }>;
          };
          const feats = data.features ?? [];
          normalized = feats
            .map((f) => {
              const p = f.properties;
              const coords = f.geometry?.coordinates;
              if (!p || !coords || coords.length < 2) return null;
              const lon = Number(coords[0]);
              const lat = Number(coords[1]);
              if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
              const cc = (p.countrycode || '').toUpperCase();
              if (countryCode && cc.toLowerCase() !== countryCode) return null;
              const placeType = inferPlaceKind(p.osm_value || p.type, p.osm_key, {
                state: p.state,
                city: p.city,
                country: p.country,
              });
              const displayParts = [p.name, p.city !== p.name ? p.city : undefined, p.state, p.country].filter(Boolean);
              return {
                id: `ph_${p.osm_type || 'x'}_${p.osm_id || `${lat}_${lon}`}`,
                name: p.name || p.city || p.country || 'Lieu',
                displayName: displayParts.join(', '),
                country: p.country || '',
                countryCode: cc,
                territoryOrIsland: p.state || undefined,
                region: p.state || undefined,
                department: p.county || undefined,
                city: p.city || (placeType === 'city' ? p.name : undefined),
                village: p.district || (placeType === 'village' ? p.name : undefined),
                placeType,
                latitude: lat,
                longitude: lon,
                source: 'openstreetmap' as const,
                attribution: OSM_ATTRIBUTION,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
        }
      }

      const filtered =
        typeFilter === 'all'
          ? normalized
          : normalized.filter((item) => item.placeType === typeFilter);
      const effectiveList = filtered.length > 0 ? filtered : normalized;

      const start = (page - 1) * limit;
      const sliced = effectiveList.slice(start, start + limit);
      const payload = {
        results: sliced,
        page,
        hasMore: effectiveList.length > start + limit,
        provider,
        attribution: OSM_ATTRIBUTION,
      };
      setCached(cacheKey, payload, 15 * 60 * 1000);
      res.json(payload);
    } catch (err) {
      console.error('Geo search API error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'Impossible d’interroger la base géographique mondiale pour le moment.',
      });
    }
  });

  app.get('/api/geo/reverse', async (req: Request, res: Response) => {
    try {
      const lat = parseCoord(req.query.lat, -90, 90);
      const lon = parseCoord(req.query.lon, -180, 180);
      if (lat === null || lon === null) {
        res.status(400).json({ error: 'Coordonnées géographiques invalides.' });
        return;
      }

      const cacheKey = `rev:${lat.toFixed(3)}|${lon.toFixed(3)}`;
      const hit = getCached(cacheKey);
      if (hit) {
        res.json(hit);
        return;
      }

      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('accept-language', 'fr');
      url.searchParams.set('lat', String(lat));
      url.searchParams.set('lon', String(lon));

      const nomRes = await fetch(url.toString(), {
        headers: { 'User-Agent': GEO_UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(9000),
      });
      if (!nomRes.ok) {
        res.status(502).json({ error: 'Géocodage inverse temporairement indisponible.' });
        return;
      }
      const data = (await nomRes.json()) as Parameters<typeof normalizeNominatimItem>[0];
      const location = normalizeNominatimItem(data);
      const payload = {
        location,
        provider: 'OpenStreetMap Nominatim',
        attribution: OSM_ATTRIBUTION,
      };
      setCached(cacheKey, payload, 60 * 60 * 1000);
      res.json(payload);
    } catch (err) {
      console.error('Geo reverse API error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Impossible d’identifier la localité depuis ces coordonnées.' });
    }
  });

  app.get('/api/geo/declination', async (req: Request, res: Response) => {
    try {
      const lat = parseCoord(req.query.lat, -90, 90);
      const lon = parseCoord(req.query.lon, -180, 180);
      if (lat === null || lon === null) {
        res.status(400).json({ error: 'Coordonnées géographiques invalides.' });
        return;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const cacheKey = `decl:${lat.toFixed(1)}|${lon.toFixed(1)}|${todayIso}`;
      const hit = getCached(cacheKey);
      if (hit) {
        res.json(hit);
        return;
      }

      const bgsUrl = new URL('https://geomag.bgs.ac.uk/web_service/GMModels/wmm/2025');
      bgsUrl.searchParams.set('latitude', String(Number(lat.toFixed(4))));
      bgsUrl.searchParams.set('longitude', String(Number(lon.toFixed(4))));
      bgsUrl.searchParams.set('altitude', '0');
      bgsUrl.searchParams.set('date', todayIso);
      bgsUrl.searchParams.set('format', 'json');

      const bgsRes = await fetch(bgsUrl.toString(), {
        headers: { 'User-Agent': GEO_UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(9000),
      });
      if (!bgsRes.ok) {
        res.status(502).json({ error: 'Déclinaison magnétique WMM temporairement indisponible.' });
        return;
      }
      const json = (await bgsRes.json()) as {
        'geomagnetic-field-model-result'?: {
          model?: string;
          model_revision?: string;
          date?: { value?: string };
          'field-value'?: {
            declination?: { value?: number };
            inclination?: { value?: number };
            'horizontal-intensity'?: { value?: number };
            'total-intensity'?: { value?: number };
          };
        };
      };

      const result = json['geomagnetic-field-model-result'];
      const decl = result?.['field-value']?.declination?.value;
      if (typeof decl !== 'number' || !Number.isFinite(decl)) {
        res.status(502).json({ error: 'Données géomagnétiques incomplètes.' });
        return;
      }

      const payload = {
        declinationDeg: decl,
        inclinationDeg: result?.['field-value']?.inclination?.value ?? null,
        horizontalIntensityNt: result?.['field-value']?.['horizontal-intensity']?.value ?? null,
        totalIntensityNt: result?.['field-value']?.['total-intensity']?.value ?? null,
        model: `WMM ${result?.model_revision || '2025'}`,
        date: result?.date?.value || todayIso,
        source: 'British Geological Survey (WMM 2025)',
      };
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      res.json(payload);
    } catch (err) {
      console.error('Geo declination API error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Impossible de calculer la déclinaison magnétique WMM.' });
    }
  });

  app.get('/api/geo/elevation', async (req: Request, res: Response) => {
    try {
      const lat = parseCoord(req.query.lat, -90, 90);
      const lon = parseCoord(req.query.lon, -180, 180);
      if (lat === null || lon === null) {
        res.status(400).json({ error: 'Coordonnées géographiques invalides.' });
        return;
      }

      const cacheKey = `elev:${lat.toFixed(3)}|${lon.toFixed(3)}`;
      const hit = getCached(cacheKey);
      if (hit) {
        res.json(hit);
        return;
      }

      const elevUrl = new URL('https://api.open-meteo.com/v1/elevation');
      elevUrl.searchParams.set('latitude', String(Number(lat.toFixed(4))));
      elevUrl.searchParams.set('longitude', String(Number(lon.toFixed(4))));

      const elevRes = await fetch(elevUrl.toString(), {
        headers: { 'User-Agent': GEO_UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (!elevRes.ok) {
        res.status(502).json({ error: 'Altitude temporairement indisponible.' });
        return;
      }
      const json = (await elevRes.json()) as { elevation?: number[] };
      const elev = json.elevation?.[0];
      if (typeof elev !== 'number' || !Number.isFinite(elev)) {
        res.status(502).json({ error: 'Altitude introuvable pour ce point.' });
        return;
      }

      const payload = {
        elevationMeters: Math.round(elev),
        source: 'Open-Meteo Elevation (Copernicus DEM)',
      };
      setCached(cacheKey, payload, 24 * 60 * 60 * 1000);
      res.json(payload);
    } catch (err) {
      console.error('Geo elevation API error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({ error: 'Impossible de récupérer l’altitude.' });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use(async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MOIBAKO CORAN server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import React, { useMemo, useState } from 'react';
import { ChevronRight, Globe, Loader2, MapPin, Search, WifiOff } from 'lucide-react';
import {
  INDIAN_OCEAN_SHORTCUTS,
  filterFeaturedLocations,
  getWorldCountriesFr,
  type GeoLocationItem,
  type GeoPlaceKind,
} from '../../data/worldLocations';
import { searchWorldLocations } from '../../lib/geoApi';
import { buildHierarchyParts } from '../../utils/compassMath';

interface WorldLocationSearchProps {
  selectedLocation: { latitude: number; longitude: number };
  onSelectLocation: (loc: GeoLocationItem) => void;
  isOnline: boolean;
}

const TYPE_TABS: Array<{ id: GeoPlaceKind | 'all'; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'country', label: 'Pays' },
  { id: 'island', label: 'Îles / Territoires' },
  { id: 'region', label: 'Régions' },
  { id: 'city', label: 'Villes' },
  { id: 'village', label: 'Villages' },
];

const PLACE_TYPE_LABELS: Record<GeoPlaceKind, string> = {
  country: 'Pays',
  island: 'Île / Territoire',
  region: 'Région',
  city: 'Ville',
  village: 'Village',
};

export const WorldLocationSearch: React.FC<WorldLocationSearchProps> = ({
  selectedLocation,
  onSelectLocation,
  isOnline,
}) => {
  const countries = useMemo(() => getWorldCountriesFr(), []);
  const [query, setQuery] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [placeType, setPlaceType] = useState<GeoPlaceKind | 'all'>('all');
  const [results, setResults] = useState<GeoLocationItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);

  const featuredFiltered = useMemo(
    () => filterFeaturedLocations(query, countryCode || undefined, placeType),
    [query, countryCode, placeType],
  );

  const runSearch = async (targetPage = 1, append = false, overrideCountry?: string, overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    const cc = overrideCountry ?? countryCode;
    if (!q && !cc) {
      setError('Saisissez un nom de pays, île, région, ville ou village, ou choisissez un pays.');
      return;
    }

    setError(null);
    setSearchedOnce(true);

    if (!isOnline) {
      setResults(filterFeaturedLocations(q, cc || undefined, placeType));
      setHasMore(false);
      setProviderLabel('Repères locaux hors connexion');
      return;
    }

    setLoading(true);
    try {
      const data = await searchWorldLocations({
        query: q || countries.find((c) => c.code === cc)?.name || cc,
        countryCode: cc || undefined,
        type: placeType,
        page: targetPage,
        limit: 10,
      });
      setPage(data.page);
      setHasMore(data.hasMore);
      setProviderLabel(data.provider);
      setResults((prev) => (append ? [...prev, ...data.results] : data.results));
    } catch (err) {
      const fallback = filterFeaturedLocations(q, cc || undefined, placeType);
      if (fallback.length > 0) {
        setResults(fallback);
        setProviderLabel('Repères locaux (réseau indisponible)');
      } else {
        setResults([]);
      }
      setHasMore(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Données géographiques indisponibles. Vérifiez votre connexion Internet.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(1, false);
  };

  const listToRender = searchedOnce ? results : featuredFiltered;

  return (
    <section
      aria-label="Recherche géographique mondiale"
      className="bg-[#121212] border border-[#333333] p-4 sm:p-6 space-y-5"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-semibold text-white inline-flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#E50914]" aria-hidden="true" />
            <span>Base géographique mondiale</span>
          </h2>
          <span className="text-xs text-[#9A9A9A]">
            {countries.length} pays &amp; territoires · Données OpenStreetMap
          </span>
        </div>
        <p className="text-xs text-[#A3A3A3]">
          Recherche hiérarchique en direct : Pays → Territoire / Île → Région → Ville → Village.
        </p>
      </div>

      {/* Offline warning */}
      {!isOnline && (
        <div className="px-3.5 py-2.5 bg-[#232323] border border-[#333333] text-xs text-[#E5E5E5] flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-[#E50914] shrink-0" aria-hidden="true" />
          <span>Connexion indisponible : seuls les repères préchargés (océan Indien, France et grandes villes) sont accessibles.</span>
        </div>
      )}

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search
            className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim() && !countryCode) {
                setSearchedOnce(false);
                setResults([]);
                setError(null);
              }
            }}
            placeholder="Pays, île, ville ou village (ex: Anjouan, Bouéni…)"
            aria-label="Rechercher un pays, une île, une ville ou un village"
            className="w-full min-h-[44px] pl-10 pr-3 bg-[#000000] border border-[#333333] text-sm text-white placeholder:text-[#737373] focus:outline-none focus:border-[#E50914]"
          />
        </div>

        <div className="md:col-span-4">
          <select
            aria-label="Filtrer par pays ou territoire"
            value={countryCode}
            onChange={(e) => {
              const cc = e.target.value;
              setCountryCode(cc);
              if (cc) {
                const cName = countries.find((c) => c.code === cc)?.name ?? '';
                void runSearch(1, false, cc, query.trim() || cName);
              } else {
                setSearchedOnce(false);
                setResults([]);
              }
            }}
            className="w-full min-h-[44px] px-3 bg-[#000000] border border-[#333333] text-sm text-white focus:outline-none focus:border-[#E50914]"
          >
            <option value="">Tous les pays ({countries.length})</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="md:col-span-3 min-h-[44px] px-4 bg-[#E50914] hover:bg-[#F6121D] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Recherche…</span>
            </>
          ) : (
            <span>Rechercher</span>
          )}
        </button>
      </form>

      {/* Hierarchical Type Filter Tabs */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par type de lieu">
        {TYPE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPlaceType(tab.id)}
            className={`min-h-[38px] px-3 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              placeType === tab.id
                ? 'bg-[#E50914] border-[#E50914] text-white'
                : 'bg-[#232323] border-[#333333] text-[#D4D4D4] hover:border-[#737373]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Quick access shortcuts (Indian Ocean islands & territories highlighted in request) */}
      <div className="space-y-2">
        <p className="text-xs text-[#9A9A9A]">Accès rapide (océan Indien &amp; France)</p>
        <div className="flex flex-wrap gap-1.5">
          {INDIAN_OCEAN_SHORTCUTS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => onSelectLocation(loc)}
              className="min-h-[36px] px-3 text-xs bg-[#1C1C1C] border border-[#333333] text-[#E5E5E5] hover:border-[#E50914] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {loc.name}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 bg-[#232323] border border-[#E50914]/60 text-xs text-white"
        >
          {error}
        </div>
      )}

      {/* Results list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[#9A9A9A]">
          <span>
            {searchedOnce
              ? `${listToRender.length} résultat${listToRender.length > 1 ? 's' : ''}${providerLabel ? ` · ${providerLabel}` : ''}`
              : `Repères vérifiés (${listToRender.length})`}
          </span>
          {searchedOnce && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCountryCode('');
                setSearchedOnce(false);
                setResults([]);
                setHasMore(false);
                setError(null);
              }}
              className="text-[#E50914] hover:underline cursor-pointer"
            >
              Réinitialiser
            </button>
          )}
        </div>

        {listToRender.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#9A9A9A] border border-[#232323] bg-[#0A0A0A]">
            {loading
              ? 'Interrogation d’OpenStreetMap en cours…'
              : 'Aucun lieu trouvé. Essayez une autre orthographe ou retirez le filtre de type.'}
          </div>
        ) : (
          <ul className="divide-y divide-[#232323] border border-[#333333] bg-[#0A0A0A]">
            {listToRender.map((item) => {
              const isSelected =
                Math.abs(item.latitude - selectedLocation.latitude) < 0.005 &&
                Math.abs(item.longitude - selectedLocation.longitude) < 0.005;
              const hierarchy = buildHierarchyParts(item).join(' → ');
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectLocation(item)}
                    className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer min-h-[56px] ${
                      isSelected ? 'bg-[#232323]' : 'hover:bg-[#191919]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <MapPin
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-[#E50914]' : 'text-[#8C8C8C]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-white truncate">{item.name}</span>
                        <span className="text-[11px] text-[#9A9A9A]">
                          · {PLACE_TYPE_LABELS[item.placeType]}
                        </span>
                      </div>
                      <p className="text-xs text-[#A3A3A3] truncate pl-5">
                        {hierarchy || item.displayName}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#737373] pl-5">
                        {item.latitude.toFixed(4)}°, {item.longitude.toFixed(4)}°
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#737373] shrink-0" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {hasMore && (
          <button
            type="button"
            onClick={() => void runSearch(page + 1, true)}
            disabled={loading}
            className="w-full min-h-[44px] px-4 border border-[#333333] bg-[#232323] text-sm font-medium text-white hover:border-[#E50914] transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Chargement…' : 'Charger plus de lieux'}
          </button>
        )}
      </div>

      <p className="text-[11px] text-[#737373] leading-relaxed">
        Source : OpenStreetMap (via Nominatim &amp; Photon) — © OpenStreetMap contributors (licence ODbL 1.0). Les lieux du monde entier sont interrogés en ligne à la demande ; seuls les repères rapides ci-dessus sont embarqués hors connexion.
      </p>
    </section>
  );
};

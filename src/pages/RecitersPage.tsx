import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Download,
  Heart,
  Headphones,
  Info,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type { RecitationStyle, ReciterEra, ReciterProfile, SurahAudioTrack } from '../types';
import { useApp } from '../context/AppContext';
import { RIWAYAT_CATALOG } from '../data/riwayatData';
import {
  buildSurahAudioUrl,
  filterAndSortReciters,
  formatBytes,
  formatDuration,
  isSurahAvailable,
  normalizeText,
  type ReciterFilters,
} from '../utils/reciterUtils';
import { buildOfflineAudioKey } from '../lib/offlineStore';

const PAGE_STEP = 24;

function eraLabel(era: ReciterEra): string {
  if (era === 'ancien') return 'Ancien / Historique';
  if (era === 'moderne') return 'Contemporain';
  return 'Époque non précisée';
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0 && !/^(al|el|ar|as|ad|abdul|abdel)[- ]?$/i.test(p));
  const first = parts[0]?.[0] ?? name[0] ?? 'R';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

export const RecitersPage: React.FC = () => {
  const {
    reciters,
    recitersLoading,
    recitersError,
    recitersFromCache,
    loadRecitersCatalog,
    surahCatalog,
    selectedReciterId,
    setSelectedReciterId,
    isFavorited,
    toggleFavorite,
    audio,
    currentSurahTrack,
    playSurahQueue,
    togglePlayPause,
    downloadSurahAudio,
    removeOfflineAudio,
    isSurahAudioOffline,
    offlineAudioList,
    offlineAudioTotalBytes,
    playbackResume,
    resumeLastPlayback,
    updatePrefs,
    navigate,
    showToast,
  } = useApp();

  const [filters, setFilters] = useState<ReciterFilters>({
    query: '',
    country: 'all',
    era: 'all',
    riwayaId: 'all',
    style: 'all',
    surahNumber: null,
    completeness: 'all',
    sort: 'featured',
  });
  const [showFilters, setShowFilters] = useState(false);
  const [showRiwayatGuide, setShowRiwayatGuide] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  // Detail view state
  const [activeMushafIndex, setActiveMushafIndex] = useState(0);
  const [surahFilterMode, setSurahFilterMode] = useState<'all' | 'available' | 'missing'>('all');
  const [surahSearch, setSurahSearch] = useState('');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadProgressText, setDownloadProgressText] = useState<string>('');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [selectedSurahNums, setSelectedSurahNums] = useState<Set<number>>(new Set());
  const [batchDownloading, setBatchDownloading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
    currentName: string;
  } | null>(null);
  const batchCancelRef = useRef(false);

  useEffect(() => {
    void loadRecitersCatalog(false);
  }, [loadRecitersCatalog]);

  useEffect(() => {
    setActiveMushafIndex(0);
    setSurahFilterMode('all');
    setSurahSearch('');
    setDownloadError(null);
    setSelectedSurahNums(new Set());
    batchCancelRef.current = true;
  }, [selectedReciterId]);

  useEffect(() => {
    setSelectedSurahNums(new Set());
    batchCancelRef.current = true;
  }, [activeMushafIndex]);

  // Available countries strictly from verified metadata
  const verifiedCountries = useMemo(() => {
    const set = new Set<string>();
    for (const r of reciters) {
      if (r.verifiedCountry) set.add(r.verifiedCountry);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [reciters]);

  // Riwayat actually present in loaded catalog
  const availableRiwayat = useMemo(() => {
    const counts = new Map<number, { label: string; count: number }>();
    for (const r of reciters) {
      const seenForReciter = new Set<number>();
      for (const m of r.mushafs) {
        if (seenForReciter.has(m.rewayaId)) continue;
        seenForReciter.add(m.rewayaId);
        const existing = counts.get(m.rewayaId);
        counts.set(m.rewayaId, {
          label: m.riwayaLabel,
          count: (existing?.count ?? 0) + 1,
        });
      }
    }
    return Array.from(counts.entries())
      .map(([id, info]) => ({ id, ...info }))
      .sort((a, b) => b.count - a.count);
  }, [reciters]);

  const filteredReciters = useMemo(
    () => filterAndSortReciters(reciters, filters),
    [reciters, filters],
  );

  const selectedReciter: ReciterProfile | null = useMemo(
    () => (selectedReciterId ? reciters.find((r) => r.id === selectedReciterId) ?? null : null),
    [reciters, selectedReciterId],
  );

  const allSurahs = useMemo(() => {
    if (surahCatalog.length === 114) return surahCatalog;
    return Array.from({ length: 114 }, (_, idx) => ({
      number: idx + 1,
      name: '',
      englishName: `Sourate ${idx + 1}`,
      englishNameTranslation: '',
      numberOfAyahs: 0,
      revelationType: '',
    }));
  }, [surahCatalog]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.country !== 'all') n += 1;
    if (filters.era !== 'all') n += 1;
    if (filters.riwayaId !== 'all') n += 1;
    if (filters.style !== 'all') n += 1;
    if (filters.surahNumber !== null) n += 1;
    if (filters.completeness !== 'all') n += 1;
    return n;
  }, [filters]);

  const resetFilters = () => {
    setFilters({
      query: '',
      country: 'all',
      era: 'all',
      riwayaId: 'all',
      style: 'all',
      surahNumber: null,
      completeness: 'all',
      sort: 'featured',
    });
    setVisibleCount(PAGE_STEP);
  };

  // ---- Individual Reciter Profile View ----
  if (selectedReciter) {
    const activeMushaf = selectedReciter.mushafs[activeMushafIndex] ?? selectedReciter.mushafs[0];
    const reciterFav = isFavorited('reciter', selectedReciter.id);

    const handleToggleReciterFav = () => {
      void toggleFavorite({
        kind: 'reciter',
        targetId: selectedReciter.id,
        title: selectedReciter.name,
        subtitle: [
          selectedReciter.verifiedCountry ?? 'Pays non précisé',
          `${selectedReciter.mushafs.length} lecture(s)`,
        ].join(' · '),
        arabic: '',
        excerpt: activeMushaf
          ? `${activeMushaf.riwayaLabel} · ${activeMushaf.surahTotal}/114 sourates`
          : '',
      });
    };

    const handlePlaySurah = (surahNum: number) => {
      if (!activeMushaf) return;
      const availableNums = activeMushaf.surahNumbers;
      if (!isSurahAvailable(availableNums, surahNum)) return;

      // Toggle if already playing this exact track
      if (
        audio.mode === 'surah' &&
        currentSurahTrack?.mushafId === activeMushaf.id &&
        currentSurahTrack?.surahNumber === surahNum
      ) {
        togglePlayPause();
        return;
      }

      const queue: SurahAudioTrack[] = availableNums
        .map((n) => {
          const url = buildSurahAudioUrl(activeMushaf, n);
          if (!url) return null;
          const info = allSurahs.find((s) => s.number === n);
          return {
            reciterId: selectedReciter.id,
            reciterName: selectedReciter.name,
            mushafId: activeMushaf.id,
            mushafLabel: activeMushaf.label,
            riwayaLabel: activeMushaf.riwayaLabel,
            surahNumber: n,
            surahName: info?.englishName ?? `Sourate ${n}`,
            surahArabicName: info?.name ?? '',
            url,
            offlineKey: buildOfflineAudioKey(activeMushaf.id, n),
            sourceName: activeMushaf.sourceName,
            licenseNote: activeMushaf.licenseNote,
          } satisfies SurahAudioTrack;
        })
        .filter((x): x is SurahAudioTrack => x !== null);

      const startIndex = queue.findIndex((t) => t.surahNumber === surahNum);
      if (startIndex >= 0) {
        void playSurahQueue(queue, startIndex, 0);
      }
    };

    const handleDownloadSurah = async (surahNum: number) => {
      if (!activeMushaf) return;
      const url = buildSurahAudioUrl(activeMushaf, surahNum);
      if (!url) {
        setDownloadError('URL audio invalide ou non sécurisée.');
        return;
      }
      const key = buildOfflineAudioKey(activeMushaf.id, surahNum);
      if (isSurahAudioOffline(activeMushaf.id, surahNum)) {
        try {
          await removeOfflineAudio(key);
        } catch {
          showToast('Impossible de supprimer ce fichier.');
        }
        return;
      }

      const info = allSurahs.find((s) => s.number === surahNum);
      setDownloadError(null);
      setDownloadingKey(key);
      setDownloadProgressText('0 %');
      try {
        await downloadSurahAudio(
          {
            reciterId: selectedReciter.id,
            reciterName: selectedReciter.name,
            mushafId: activeMushaf.id,
            mushafLabel: activeMushaf.label,
            riwayaLabel: activeMushaf.riwayaLabel,
            surahNumber: surahNum,
            surahName: info?.englishName ?? `Sourate ${surahNum}`,
            surahArabicName: info?.name ?? '',
            url,
            sourceName: activeMushaf.sourceName,
            licenseNote: activeMushaf.licenseNote,
          },
          (p) => {
            if (p.total && p.total > 0) {
              setDownloadProgressText(`${Math.min(100, Math.round((p.loaded / p.total) * 100))} %`);
            } else {
              setDownloadProgressText(formatBytes(p.loaded));
            }
          },
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Échec du téléchargement.';
        setDownloadError(msg);
        showToast(msg);
      } finally {
        setDownloadingKey(null);
        setDownloadProgressText('');
      }
    };

    const handleToggleSurahSelect = (surahNum: number) => {
      setSelectedSurahNums((prev) => {
        const next = new Set(prev);
        if (next.has(surahNum)) next.delete(surahNum);
        else next.add(surahNum);
        return next;
      });
    };

    const filteredSurahs = allSurahs.filter((s) => {
      const avail = activeMushaf ? isSurahAvailable(activeMushaf.surahNumbers, s.number) : false;
      if (surahFilterMode === 'available' && !avail) return false;
      if (surahFilterMode === 'missing' && avail) return false;
      if (surahSearch.trim()) {
        const q = normalizeText(surahSearch);
        const hay = normalizeText(`${s.number} ${s.englishName} ${s.englishNameTranslation} ${s.name}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedReciterId(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à la bibliothèque
          </button>

          <div className="flex items-center gap-2">
            {selectedReciter.ayahReciterId && (
              <button
                type="button"
                onClick={() => {
                  updatePrefs({ reciterId: selectedReciter.ayahReciterId! });
                  navigate('quran', { surahNumber: 1 });
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[var(--brand-emerald)]" />
                Lire verset par verset
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleReciterFav}
              aria-pressed={reciterFav}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border transition-colors cursor-pointer ${
                reciterFav
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Heart className={`w-4 h-4 ${reciterFav ? 'fill-current' : ''}`} />
              {reciterFav ? 'Récitateur favori' : 'Ajouter aux favoris'}
            </button>
          </div>
        </div>

        {/* Profile Header */}
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start">
          {selectedReciter.photoUrl ? (
            <img
              src={selectedReciter.photoUrl}
              alt={selectedReciter.name}
              className="w-24 h-24 object-cover border border-[var(--border-hairline)] shrink-0"
            />
          ) : (
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-[var(--brand-emerald-soft)] border border-[var(--brand-emerald)]/30 flex items-center justify-center shrink-0">
              <span className="font-display text-2xl sm:text-3xl font-bold text-[var(--brand-emerald)]">
                {getInitials(selectedReciter.name)}
              </span>
            </div>
          )}

          <div className="space-y-3 min-w-0 flex-1">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)]">
                {selectedReciter.name}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {selectedReciter.verifiedCountry ?? 'Pays d’origine non précisé'} ·{' '}
                {eraLabel(selectedReciter.era)}
              </p>
            </div>

            {selectedReciter.biography ? (
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] max-w-3xl">
                {selectedReciter.biography}
              </p>
            ) : (
              <p className="text-xs italic text-[var(--text-muted)]">
                Biographie non renseignée pour ce récitateur (aucune information biographique non
                vérifiée n’est affichée).
              </p>
            )}

            <div className="pt-2 border-t border-[var(--border-hairline)] text-xs text-[var(--text-muted)] space-y-1">
              <p>
                <strong className="text-[var(--text-secondary)]">Source :</strong>{' '}
                {activeMushaf?.sourceName ?? selectedReciter.sourceName}
              </p>
              <p>{activeMushaf?.licenseNote ?? selectedReciter.licenseNote}</p>
            </div>
          </div>
        </div>

        {/* Mushaf / Riwaya Selector */}
        {selectedReciter.mushafs.length === 0 ? (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
            Aucun enregistrement audio disponible pour ce récitateur pour le moment.
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Lectures et transmissions disponibles ({selectedReciter.mushafs.length})
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {selectedReciter.mushafs.map((m, idx) => {
                  const active = idx === activeMushafIndex;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveMushafIndex(idx)}
                      className={`p-4 text-left border transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {m.riwayaLabel}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Lecteur (Qira’a) : {m.qiraaReader}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Style : {m.style}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            m.isComplete ? 'text-[var(--brand-emerald)]' : 'text-[var(--accent-gold)]'
                          }`}
                        >
                          {m.isComplete ? 'Complet' : 'Partiel'} ({m.surahTotal}/114)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {downloadError && (
              <div
                role="alert"
                className="border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
              >
                {downloadError}
              </div>
            )}

            {/* Surah Catalog Toolbar (all 114 surahs) */}
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Sourates du Coran (<span className="font-sans tabular-nums">114</span>) —{' '}
                <span className="font-sans text-[var(--brand-emerald)] tabular-nums">
                  {activeMushaf?.surahTotal ?? 0} disponible(s)
                </span>
              </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={surahSearch}
                      onChange={(e) => setSurahSearch(e.target.value)}
                      placeholder="Chercher une sourate…"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    />
                  </div>
                  {(['all', 'available', 'missing'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSurahFilterMode(mode)}
                      className={`px-3 py-2 text-xs font-medium border cursor-pointer transition-colors ${
                        surahFilterMode === mode
                          ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald)] text-white'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {mode === 'all'
                        ? 'Toutes (114)'
                        : mode === 'available'
                          ? `Disponibles (${activeMushaf?.surahTotal ?? 0})`
                          : `Indisponibles (${114 - (activeMushaf?.surahTotal ?? 0)})`}
                    </button>
                  ))}
                </div>
              </div>

              {activeMushaf && (() => {
                const selectableSurahs = filteredSurahs.filter((s) =>
                  isSurahAvailable(activeMushaf.surahNumbers, s.number),
                );
                const selectedInView = selectableSurahs.filter((s) =>
                  selectedSurahNums.has(s.number),
                );
                const allSelected =
                  selectableSurahs.length > 0 && selectedInView.length === selectableSurahs.length;
                const someSelected =
                  selectedInView.length > 0 && selectedInView.length < selectableSurahs.length;

                const handleToggleAllVisible = () => {
                  setSelectedSurahNums((prev) => {
                    const next = new Set(prev);
                    if (allSelected) {
                      for (const s of selectableSurahs) next.delete(s.number);
                    } else {
                      for (const s of selectableSurahs) next.add(s.number);
                    }
                    return next;
                  });
                };

                const handleBatchDownloadSurahs = async () => {
                  const targets = selectableSurahs
                    .filter((s) => selectedSurahNums.has(s.number))
                    .map((s) => s.number);
                  if (targets.length === 0) return;

                  batchCancelRef.current = false;
                  setDownloadError(null);
                  setBatchDownloading(true);
                  let ok = 0;
                  let skipped = 0;
                  let failed = 0;

                  try {
                    for (let i = 0; i < targets.length; i += 1) {
                      if (batchCancelRef.current) break;
                      const surahNum = targets[i];
                      const info = allSurahs.find((s) => s.number === surahNum);
                      const label = info?.englishName ?? `Sourate ${surahNum}`;
                      setBatchProgress({ done: i, total: targets.length, currentName: label });

                      if (isSurahAudioOffline(activeMushaf.id, surahNum)) {
                        skipped += 1;
                        continue;
                      }

                      const url = buildSurahAudioUrl(activeMushaf, surahNum);
                      if (!url) {
                        failed += 1;
                        continue;
                      }

                      const key = buildOfflineAudioKey(activeMushaf.id, surahNum);
                      setDownloadingKey(key);
                      setDownloadProgressText('0 %');
                      try {
                        await downloadSurahAudio(
                          {
                            reciterId: selectedReciter.id,
                            reciterName: selectedReciter.name,
                            mushafId: activeMushaf.id,
                            mushafLabel: activeMushaf.label,
                            riwayaLabel: activeMushaf.riwayaLabel,
                            surahNumber: surahNum,
                            surahName: label,
                            surahArabicName: info?.name ?? '',
                            url,
                            sourceName: activeMushaf.sourceName,
                            licenseNote: activeMushaf.licenseNote,
                          },
                          (p) => {
                            if (p.total && p.total > 0) {
                              setDownloadProgressText(`${Math.min(100, Math.round((p.loaded / p.total) * 100))} %`);
                            } else {
                              setDownloadProgressText(formatBytes(p.loaded));
                            }
                          },
                        );
                        ok += 1;
                      } catch {
                        failed += 1;
                      } finally {
                        setDownloadingKey(null);
                        setDownloadProgressText('');
                      }
                    }

                    const wasCancelled = batchCancelRef.current;
                    if (wasCancelled) {
                      showToast(`Téléchargement arrêté (${ok} enregistrée(s), ${skipped} déjà hors ligne).`);
                    } else if (failed === 0) {
                      showToast(`${ok} sourate(s) téléchargée(s) hors ligne${skipped > 0 ? ` (${skipped} déjà enregistrée(s))` : ''}.`);
                    } else {
                      showToast(`${ok} téléchargée(s), ${skipped} déjà présente(s), ${failed} en échec.`);
                    }
                  } finally {
                    setBatchDownloading(false);
                    setBatchProgress(null);
                    setDownloadingKey(null);
                    setDownloadProgressText('');
                  }
                };

                return (
                  <div className="border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-4 py-3 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someSelected;
                            }}
                            disabled={batchDownloading || selectableSurahs.length === 0}
                            onChange={handleToggleAllVisible}
                            aria-label="Tout sélectionner pour télécharger"
                            className="w-4 h-4 accent-[var(--brand-emerald)] cursor-pointer"
                          />
                          <span>Tout sélectionner ({selectableSurahs.length})</span>
                        </label>
                        {selectedInView.length > 0 && (
                          <span className="text-xs text-[var(--accent-gold)] font-medium tabular-nums">
                            {selectedInView.length} sélectionnée{selectedInView.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {selectedInView.length > 0 && !batchDownloading && (
                          <button
                            type="button"
                            onClick={() => setSelectedSurahNums(new Set())}
                            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                          >
                            Effacer
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {batchDownloading ? (
                          <button
                            type="button"
                            onClick={() => {
                              batchCancelRef.current = true;
                            }}
                            className="h-9 px-3 inline-flex items-center gap-1.5 border border-red-500/40 text-red-600 bg-[var(--bg-surface)] text-xs font-medium cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>Arrêter</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={selectedInView.length === 0 || downloadingKey !== null}
                            onClick={() => void handleBatchDownloadSurahs()}
                            className="h-9 px-3.5 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-40 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              Télécharger la sélection ({selectedInView.length})
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {batchProgress && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                          <span>
                            Téléchargement : <strong>{batchProgress.currentName}</strong>
                          </span>
                          <span>
                            {batchProgress.done + 1} / {batchProgress.total}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[var(--border-hairline)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--brand-emerald)] transition-all duration-200"
                            style={{
                              width: `${Math.min(100, Math.round(((batchProgress.done + 1) / batchProgress.total) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
                {filteredSurahs.map((s) => {
                  const avail = activeMushaf
                    ? isSurahAvailable(activeMushaf.surahNumbers, s.number)
                    : false;
                  const offlineKey = activeMushaf
                    ? buildOfflineAudioKey(activeMushaf.id, s.number)
                    : '';
                  const isOffline = activeMushaf
                    ? isSurahAudioOffline(activeMushaf.id, s.number)
                    : false;
                  const isCurrent =
                    audio.mode === 'surah' &&
                    activeMushaf &&
                    currentSurahTrack?.mushafId === activeMushaf.id &&
                    currentSurahTrack?.surahNumber === s.number;
                  const isPlayingThis = isCurrent && audio.isPlaying;
                  const isDownloadingThis = downloadingKey === offlineKey;
                  const favTargetId = `${activeMushaf?.id ?? selectedReciter.id}_${s.number}`;
                  const isSurahFav = isFavorited('surah', favTargetId);

                  return (
                    <div
                      key={s.number}
                      className={`px-4 py-3 flex items-center justify-between gap-3 ${
                        avail ? '' : 'opacity-60 bg-[var(--bg-subtle)]/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {avail ? (
                          <input
                            type="checkbox"
                            checked={selectedSurahNums.has(s.number)}
                            disabled={batchDownloading}
                            onChange={() => handleToggleSurahSelect(s.number)}
                            aria-label={`Sélectionner ${s.englishName}`}
                            className="w-4 h-4 accent-[var(--brand-emerald)] shrink-0 cursor-pointer"
                          />
                        ) : (
                          <span className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span className="w-8 h-8 flex items-center justify-center border border-[var(--border-hairline)] text-xs font-semibold tabular-nums text-[var(--text-secondary)] shrink-0">
                          {s.number}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2 truncate">
                            <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {s.englishName}
                            </span>
                            {s.name && (
                              <span className="hidden sm:inline font-arabic text-base text-[var(--brand-emerald)] shrink-0">
                                {s.name}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span>{avail ? 'Disponible' : 'Indisponible dans ce mushaf'}</span>
                            {isOffline && (
                              <span className="inline-flex items-center gap-1 text-[var(--brand-emerald)] font-medium">
                                <WifiOff className="w-3 h-3" />
                                Hors ligne
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {avail ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePlaySurah(s.number)}
                            aria-label={isPlayingThis ? `Pause ${s.englishName}` : `Écouter ${s.englishName}`}
                            className={`h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
                              isCurrent
                                ? 'bg-[var(--brand-emerald)] text-white'
                                : 'border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            {isPlayingThis ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              {isPlayingThis ? 'Pause' : 'Écouter'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={downloadingKey !== null && !isDownloadingThis}
                            onClick={() => void handleDownloadSurah(s.number)}
                            title={isOffline ? 'Supprimer du stockage hors ligne' : 'Télécharger pour écoute hors ligne'}
                            aria-label={
                              isOffline
                                ? `Supprimer ${s.englishName} hors ligne`
                                : `Télécharger ${s.englishName} hors ligne`
                            }
                            className={`h-9 px-2.5 inline-flex items-center gap-1 text-xs border cursor-pointer disabled:opacity-40 transition-colors ${
                              isOffline
                                ? 'border-[var(--brand-emerald)] text-[var(--brand-emerald)] hover:bg-red-500/10 hover:text-red-600 hover:border-red-500/40'
                                : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            {isDownloadingThis ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span className="tabular-nums">{downloadProgressText}</span>
                              </>
                            ) : isOffline ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <Trash2 className="w-3 h-3" />
                              </>
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void toggleFavorite({
                                kind: 'surah',
                                targetId: favTargetId,
                                title: `${s.number}. ${s.englishName}`,
                                subtitle: `${selectedReciter.name} · ${activeMushaf?.riwayaLabel ?? ''}`,
                                arabic: s.name,
                                excerpt: activeMushaf?.label ?? '',
                              })
                            }
                            aria-pressed={isSurahFav}
                            aria-label={`Favori ${s.englishName}`}
                            className={`h-9 w-9 flex items-center justify-center border cursor-pointer transition-colors ${
                              isSurahFav
                                ? 'border-[var(--accent-gold)] text-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                                : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isSurahFav ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)] shrink-0">Non enregistré</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ---- Main Worldwide Library View ----
  const visibleReciters = filteredReciters.slice(0, visibleCount);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs uppercase tracking-[0.14em] text-[var(--accent-gold)] font-semibold">
            Bibliothèque audio mondiale
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)]">
            Récitateurs du Saint Coran
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Catalogue dynamique issu de l’API officielle MP3Quran.net v3 — récitateurs anciens et
            contemporains, différentes traditions et Riwayat authentiques. Aucune biographie ni
            donnée non vérifiée n’est fabriquée.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRiwayatGuide((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Info className="w-4 h-4 text-[var(--brand-emerald)]" />
            Guide des Riwayat
          </button>
          <button
            type="button"
            onClick={() => void loadRecitersCatalog(true)}
            disabled={recitersLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${recitersLoading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Catalogue</p>
          <p className="text-2xl font-sans font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
            {reciters.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            récitateurs {recitersFromCache ? '(cache hors ligne)' : '(en direct)'}
          </p>
        </div>
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Riwayat</p>
          <p className="text-2xl font-sans font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
            {availableRiwayat.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">transmissions disponibles</p>
        </div>
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Résultats</p>
          <p className="text-2xl font-sans font-bold tabular-nums text-[var(--brand-emerald)] mt-0.5">
            {filteredReciters.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">selon vos filtres</p>
        </div>
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Hors ligne</p>
          <p className="text-2xl font-sans font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
            {offlineAudioList.length}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            audio(s) · {formatBytes(offlineAudioTotalBytes)}
          </p>
        </div>
      </div>

      {/* Resume Playback Banner */}
      {playbackResume && (
        <div className="border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Headphones className="w-5 h-5 text-[var(--accent-gold)] shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                Reprendre : {playbackResume.surahName}
                {playbackResume.mode === 'ayah' && playbackResume.ayahNumber
                  ? ` · Verset ${playbackResume.ayahNumber}`
                  : ''}
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {playbackResume.reciterName}
                {playbackResume.positionSeconds > 0
                  ? ` · à ${formatDuration(playbackResume.positionSeconds)}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void resumeLastPlayback()}
            className="px-4 py-2 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer shrink-0"
          >
            Reprendre l’écoute
          </button>
        </div>
      )}

      {/* Scholarly Riwayat vs Qira'at Guide */}
      {showRiwayatGuide && (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Lecteurs (Qira’at) et Transmetteurs (Riwayat)
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Dans les sciences coraniques, un <strong>récitateur moderne ou ancien</strong> récite
              selon une <strong>Riwaya</strong> (transmission, ex. Hafs, Warsh, Qalun) issue d’un{' '}
              <strong>Imam lecteur</strong> (Qira’a, ex. ‘Asim, Nafi‘, Abu ‘Amr). Les deux notions
              sont strictement distinguées dans ce catalogue.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {RIWAYAT_CATALOG.slice(0, 9).map((info) => (
              <div
                key={info.id}
                className="p-3.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-1"
              >
                <p className="text-sm font-semibold text-[var(--text-primary)]">{info.shortLabel}</p>
                <p className="text-xs text-[var(--brand-emerald)]">
                  Transmetteur : {info.riwayaName}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Lecteur (Qira’a) : {info.qiraaReader}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">{info.regionNote}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, query: e.target.value }));
                setVisibleCount(PAGE_STEP);
              }}
              placeholder="Rechercher un récitateur, un pays ou une Riwaya (ex. Sudais, Husary, Warsh)…"
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
            />
          </div>

          <select
            aria-label="Trier les récitateurs"
            value={filters.sort}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, sort: e.target.value as ReciterFilters['sort'] }))
            }
            className="px-3.5 py-2.5 text-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
          >
            <option value="featured">Mis en avant</option>
            <option value="alpha-asc">Alphabétique (A–Z)</option>
            <option value="alpha-desc">Alphabétique (Z–A)</option>
            <option value="surahs-desc">Plus de sourates</option>
          </select>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>
        </div>

        {showFilters && (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Pays d’origine (vérifié uniquement)</span>
              <select
                value={filters.country}
                onChange={(e) => setFilters((prev) => ({ ...prev, country: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              >
                <option value="all">Tous les pays</option>
                {verifiedCountries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="non_precise">Non précisé (non vérifié)</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Époque</span>
              <select
                value={filters.era}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, era: e.target.value as ReciterFilters['era'] }))
                }
                className="w-full px-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              >
                <option value="all">Toutes les époques</option>
                <option value="ancien">Ancien / Historique</option>
                <option value="moderne">Contemporain</option>
                <option value="non_precise">Non précisée</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Riwaya / Transmission</span>
              <select
                value={filters.riwayaId}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    riwayaId: e.target.value === 'all' ? 'all' : Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              >
                <option value="all">Toutes les Riwayat</option>
                {availableRiwayat.map((rw) => (
                  <option key={rw.id} value={rw.id}>
                    {rw.label} ({rw.count})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Style de récitation</span>
              <select
                value={filters.style}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    style: e.target.value as 'all' | RecitationStyle,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              >
                <option value="all">Tous les styles</option>
                <option value="Murattal">Murattal / Psalmodié</option>
                <option value="Mujawwad">Mujawwad</option>
                <option value="Muallim">Muallim / Éducateur</option>
                <option value="Non précisé">Non précisé</option>
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Disponibilité d’une sourate</span>
              <select
                value={filters.surahNumber ?? ''}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    surahNumber: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              >
                <option value="">Toutes les sourates</option>
                {allSurahs.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.englishName}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Complétude du mushaf</span>
              <select
                value={filters.completeness}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    completeness: e.target.value as ReciterFilters['completeness'],
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              >
                <option value="all">Complets et partiels</option>
                <option value="complete">Coran complet (114 / 114)</option>
                <option value="partial">Enregistrements partiels</option>
              </select>
            </label>

            {activeFilterCount > 0 && (
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer"
                >
                  Réinitialiser tous les filtres
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Loading / Error / Empty / Grid */}
      {recitersLoading && reciters.length === 0 ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--brand-emerald)]" />
          <span>Chargement du catalogue mondial depuis MP3Quran.net…</span>
        </div>
      ) : recitersError && reciters.length === 0 ? (
        <div className="border border-red-500/40 bg-red-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-red-700 dark:text-red-300">{recitersError}</p>
          <button
            type="button"
            onClick={() => void loadRecitersCatalog(true)}
            className="px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      ) : filteredReciters.length === 0 ? (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            Aucun récitateur ne correspond à votre recherche ou aux filtres sélectionnés.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Effacer les filtres
          </button>
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleReciters.map((reciter) => {
              const fav = isFavorited('reciter', reciter.id);
              const riwayatLabels = Array.from(new Set(reciter.mushafs.map((m) => m.riwayaLabel)));
              const hasComplete = reciter.mushafs.some((m) => m.isComplete);
              return (
                <article
                  key={reciter.id}
                  className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--brand-emerald)]/50 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 bg-[var(--brand-emerald-soft)] border border-[var(--brand-emerald)]/25 flex items-center justify-center shrink-0">
                          <span className="font-display text-sm font-bold text-[var(--brand-emerald)]">
                            {getInitials(reciter.name)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-base text-[var(--text-primary)] leading-snug">
                            {reciter.name}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                            {reciter.verifiedCountry ?? 'Pays non précisé'}
                            {reciter.era !== 'non_precise' ? ` · ${eraLabel(reciter.era)}` : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void toggleFavorite({
                            kind: 'reciter',
                            targetId: reciter.id,
                            title: reciter.name,
                            subtitle: reciter.verifiedCountry ?? 'Pays non précisé',
                            arabic: '',
                            excerpt: riwayatLabels.join(' · '),
                          })
                        }
                        aria-label={`Favori ${reciter.name}`}
                        aria-pressed={fav}
                        className={`w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          fav
                            ? 'text-[var(--accent-gold)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <div className="space-y-1 text-xs text-[var(--text-secondary)]">
                      <p className="truncate">
                        {riwayatLabels.length > 0
                          ? riwayatLabels.slice(0, 2).join(' · ') +
                            (riwayatLabels.length > 2 ? ` (+${riwayatLabels.length - 2})` : '')
                          : 'Aucune lecture audio'}
                      </p>
                      <div className="flex items-center gap-3 text-[var(--text-muted)]">
                        <span
                          className={`font-medium tabular-nums ${
                            hasComplete ? 'text-[var(--brand-emerald)]' : 'text-[var(--accent-gold)]'
                          }`}
                        >
                          {reciter.totalMaxSurahs} / 114 sourates
                        </span>
                        {reciter.ayahReciterId && (
                          <span className="text-[var(--text-secondary)]">· Verset par verset</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedReciterId(reciter.id)}
                    className="w-full py-2 border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--brand-emerald)] hover:text-white hover:border-[var(--brand-emerald)] transition-colors cursor-pointer"
                  >
                    Ouvrir la fiche &amp; écouter
                  </button>
                </article>
              );
            })}
          </div>

          {visibleCount < filteredReciters.length && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                Affichage de {visibleReciters.length} sur {filteredReciters.length} récitateurs
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
                className="px-6 py-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Afficher plus de récitateurs
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};

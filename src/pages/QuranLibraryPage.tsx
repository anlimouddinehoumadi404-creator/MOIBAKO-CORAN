import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Clock,
  Download,
  Eye,
  Heart,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type { QuranCollectionId, QuranEditionDefinition } from '../types';
import {
  EDITION_COVERS,
  QURAN_CALLIGRAPHIES,
  QURAN_COLLECTIONS,
  QURAN_EDITIONS_CATALOG,
} from '../data/quranLibraryCatalog';
import { downloadEditionSurahOffline } from '../lib/quranLibraryApi';
import { buildOfflineEditionKey } from '../lib/offlineStore';
import { computeReadingProgress, filterLibraryEditions } from '../utils/quranLibraryUtils';
import { useApp } from '../context/AppContext';
import { QuranEditionPreviewModal } from '../components/QuranEditionPreviewModal';
import { QuranLibraryReader } from '../components/QuranLibraryReader';

const ESSENTIAL_LIB_SURAHS = [1, 18, 36, 67, 112, 113, 114];
type LibraryDownloadScope = 'fatiha' | 'essentials' | 'all_114';

export const QuranLibraryPage: React.FC = () => {
  const {
    prefs,
    libraryPrefs,
    updateLibraryPrefs,
    libraryOpenRequest,
    clearLibraryOpenRequest,
    isFavorited,
    toggleFavorite,
    bookmarks,
    toggleBookmark,
    updateBookmarkNote,
    readingHistory,
    offlineEditions,
    refreshOfflineEditions,
    showToast,
  } = useApp();

  const [collection, setCollection] = useState<QuranCollectionId>('all');
  const [query, setQuery] = useState('');
  const [previewEdition, setPreviewEdition] = useState<QuranEditionDefinition | null>(null);
  const [activeTab, setActiveTab] = useState<'editions' | 'bookmarks' | 'history'>('editions');

  const [readerState, setReaderState] = useState<{
    edition: QuranEditionDefinition;
    surahNumber: number;
    ayahNumber: number;
    pageNumber: number;
    viewMode?: 'surah' | 'page';
  } | null>(null);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');

  // Batch edition download state
  const [selectedEditionIds, setSelectedEditionIds] = useState<Set<string>>(new Set());
  const [downloadScope, setDownloadScope] = useState<LibraryDownloadScope>('essentials');
  const [batchDownloading, setBatchDownloading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
    label: string;
  } | null>(null);
  const batchCancelRef = useRef(false);

  // Respond to external navigation requests (Home, Favorites, Bookmarks)
  useEffect(() => {
    if (!libraryOpenRequest) return;
    const req = libraryOpenRequest;
    clearLibraryOpenRequest();
    const targetEd =
      QURAN_EDITIONS_CATALOG.find((e) => e.id === (req.editionId ?? libraryPrefs.selectedEditionId)) ??
      QURAN_EDITIONS_CATALOG[0];
    if (req.openReader !== false) {
      setReaderState({
        edition: targetEd,
        surahNumber: req.surahNumber ?? libraryPrefs.lastSurahNumber ?? 1,
        ayahNumber: req.ayahNumber ?? 1,
        pageNumber: req.pageNumber ?? libraryPrefs.lastPageNumber ?? 1,
        viewMode: req.viewMode,
      });
    }
  }, [libraryOpenRequest, clearLibraryOpenRequest, libraryPrefs.selectedEditionId, libraryPrefs.lastSurahNumber, libraryPrefs.lastPageNumber]);

  const filteredEditions = useMemo(
    () => filterLibraryEditions(QURAN_EDITIONS_CATALOG, collection, query),
    [collection, query],
  );

  const progress = useMemo(
    () => computeReadingProgress(libraryPrefs.pagesRead, 604),
    [libraryPrefs.pagesRead],
  );

  const lastEdition = useMemo(
    () =>
      QURAN_EDITIONS_CATALOG.find((e) => e.id === libraryPrefs.lastEditionId) ??
      QURAN_EDITIONS_CATALOG.find((e) => e.id === libraryPrefs.selectedEditionId) ??
      QURAN_EDITIONS_CATALOG[0],
    [libraryPrefs.lastEditionId, libraryPrefs.selectedEditionId],
  );

  const applyEditionSelection = (ed: QuranEditionDefinition) => {
    updateLibraryPrefs({
      selectedEditionId: ed.id,
      calligraphy: ed.defaultCalligraphy,
      primaryTranslation: ed.defaultPrimaryTranslation,
      secondaryTranslation: ed.defaultSecondaryTranslation,
      tafsirId: ed.defaultTafsir,
      showTransliteration: ed.defaultShowTranslit,
      showWordByWord: ed.defaultShowWordByWord,
      sideBySide: ed.defaultSideBySide,
      viewMode: ed.defaultViewMode,
    });
    showToast(`Édition « ${ed.title} » sélectionnée.`);
  };

  const openEditionReader = (ed: QuranEditionDefinition, resume = false) => {
    applyEditionSelection(ed);
    setPreviewEdition(null);
    setReaderState({
      edition: ed,
      surahNumber: resume ? libraryPrefs.lastSurahNumber : 1,
      ayahNumber: resume ? libraryPrefs.lastAyahNumber : 1,
      pageNumber: resume ? libraryPrefs.lastPageNumber : 1,
      viewMode: resume ? libraryPrefs.viewMode : ed.defaultViewMode,
    });
  };

  const handleToggleEditionFavorite = (ed: QuranEditionDefinition) => {
    void toggleFavorite({
      kind: 'edition',
      targetId: ed.id,
      title: ed.title,
      subtitle: ed.subtitle,
      arabic: '',
      excerpt: ed.origin,
    });
  };

  const handleToggleEditionSelect = (id: string) => {
    setSelectedEditionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedFilteredEditions = useMemo(
    () => filteredEditions.filter((ed) => selectedEditionIds.has(ed.id)),
    [filteredEditions, selectedEditionIds],
  );
  const allFilteredSelected =
    filteredEditions.length > 0 && selectedFilteredEditions.length === filteredEditions.length;
  const someFilteredSelected =
    selectedFilteredEditions.length > 0 && selectedFilteredEditions.length < filteredEditions.length;

  const handleToggleAllEditions = () => {
    setSelectedEditionIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const ed of filteredEditions) next.delete(ed.id);
      } else {
        for (const ed of filteredEditions) next.add(ed.id);
      }
      return next;
    });
  };

  const handleBatchDownloadEditions = async () => {
    const targets = selectedFilteredEditions;
    if (targets.length === 0) return;
    const surahNums =
      downloadScope === 'fatiha'
        ? [1]
        : downloadScope === 'essentials'
          ? ESSENTIAL_LIB_SURAHS
          : Array.from({ length: 114 }, (_, i) => i + 1);

    const existingKeys = new Set(offlineEditions.map((m) => m.key));
    const totalJobs = targets.length * surahNums.length;
    batchCancelRef.current = false;
    setBatchDownloading(true);
    let done = 0;
    let saved = 0;
    let skipped = 0;
    let failed = 0;

    try {
      for (const ed of targets) {
        for (const sNum of surahNums) {
          if (batchCancelRef.current) break;
          setBatchProgress({
            done,
            total: totalJobs,
            label: `${ed.title} · Sourate ${sNum}`,
          });
          const key = buildOfflineEditionKey(ed.id, ed.defaultCalligraphy, sNum);
          if (existingKeys.has(key)) {
            skipped += 1;
            done += 1;
            continue;
          }
          try {
            await downloadEditionSurahOffline(ed, sNum, {
              calligraphy: ed.defaultCalligraphy,
              primaryTranslation: ed.defaultPrimaryTranslation,
              secondaryTranslation: ed.defaultSecondaryTranslation,
              tafsirId: ed.defaultTafsir,
              showTransliteration: ed.defaultShowTranslit,
              showWordByWord: ed.defaultShowWordByWord,
            });
            existingKeys.add(key);
            saved += 1;
          } catch {
            failed += 1;
          }
          done += 1;
        }
        if (batchCancelRef.current) break;
      }

      await refreshOfflineEditions();
      if (batchCancelRef.current) {
        showToast(`Téléchargement arrêté (${saved} enregistrée(s), ${skipped} déjà hors ligne).`);
      } else if (failed === 0) {
        showToast(`${saved} sourate(s) enregistrée(s) hors ligne${skipped > 0 ? ` (${skipped} déjà présente(s))` : ''}.`);
      } else {
        showToast(`${saved} enregistrée(s), ${skipped} déjà présente(s), ${failed} en échec.`);
      }
    } finally {
      setBatchDownloading(false);
      setBatchProgress(null);
    }
  };

  if (readerState) {
    return (
      <QuranLibraryReader
        edition={readerState.edition}
        initialSurah={readerState.surahNumber}
        initialAyah={readerState.ayahNumber}
        initialPage={readerState.pageNumber}
        initialViewMode={readerState.viewMode}
        onBack={() => {
          setReaderState(null);
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-10">
      {/* Header */}
      <header className="space-y-4 border-b border-[var(--border-hairline)] pb-8">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Médine · Uthmani · Indo-Pak · Tajwid · Tafsir · Multilingue
        </p>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)] leading-tight">
              Bibliothèque de Corans
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)]">
              Choisissez votre édition, votre calligraphie et vos traductions. Chaque texte provient de sources authentiques vérifiées, sans altération.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openEditionReader(lastEdition, true)}
            className="inline-flex items-center gap-2.5 px-5 py-3 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer shrink-0 self-start lg:self-auto"
          >
            <BookOpen className="w-4 h-4 text-[#D4AF5F]" />
            <span>
              Reprendre · Page {libraryPrefs.lastPageNumber} (S. {libraryPrefs.lastSurahNumber})
            </span>
          </button>
        </div>

        {/* Crisp Tabular KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 divide-x divide-[var(--border-hairline)]">
          <div className="p-4">
            <p className="text-xs text-[var(--text-muted)]">Éditions authentiques</p>
            <p className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {QURAN_EDITIONS_CATALOG.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[var(--text-muted)]">Styles calligraphiques</p>
            <p className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {QURAN_CALLIGRAPHIES.length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[var(--text-muted)]">Progression (604 pages)</p>
            <p className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[var(--brand-emerald)]">
              {progress.uniquePages} / 604
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[var(--text-muted)]">Signets &amp; hors ligne</p>
            <p className="mt-1 font-sans text-2xl font-semibold tabular-nums text-[var(--accent-gold)]">
              {bookmarks.length} · {offlineEditions.length}
            </p>
          </div>
        </div>
      </header>

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 gap-1">
          {[
            { id: 'editions' as const, label: `Éditions (${QURAN_EDITIONS_CATALOG.length})` },
            { id: 'bookmarks' as const, label: `Mes signets (${bookmarks.length})` },
            { id: 'history' as const, label: `Historique (${readingHistory.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                activeTab === tab.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                  : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'editions' && (
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer les éditions…"
              aria-label="Filtrer les éditions de la bibliothèque"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-emerald)]"
            />
          </div>
        )}
      </div>

      {/* TAB 1: Editions Gallery */}
      {activeTab === 'editions' && (
        <div className="space-y-8">
          {/* Collection Filter Tabs */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Collections coraniques">
            {QURAN_COLLECTIONS.map((col) => {
              const active = collection === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setCollection(col.id)}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--brand-emerald)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {col.label}
                </button>
              );
            })}
          </div>

          {/* Batch Selection & Download Bar */}
          {filteredEditions.length > 0 && (
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someFilteredSelected;
                      }}
                      disabled={batchDownloading}
                      onChange={handleToggleAllEditions}
                      aria-label="Tout sélectionner les éditions pour télécharger"
                      className="w-4 h-4 accent-[var(--brand-emerald)] cursor-pointer"
                    />
                    <span>Tout sélectionner ({filteredEditions.length})</span>
                  </label>
                  {selectedFilteredEditions.length > 0 && (
                    <span className="text-xs font-medium text-[var(--accent-gold)] tabular-nums">
                      {selectedFilteredEditions.length} sélectionnée{selectedFilteredEditions.length > 1 ? 's' : ''}
                    </span>
                  )}
                  {selectedFilteredEditions.length > 0 && !batchDownloading && (
                    <button
                      type="button"
                      onClick={() => setSelectedEditionIds(new Set())}
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                    >
                      Effacer
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={downloadScope}
                    disabled={batchDownloading}
                    onChange={(e) => setDownloadScope(e.target.value as LibraryDownloadScope)}
                    aria-label="Portée du téléchargement hors ligne"
                    className="h-9 px-2.5 text-xs border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  >
                    <option value="fatiha">Sourate 1 (Al-Fatiha)</option>
                    <option value="essentials">7 sourates essentielles</option>
                    <option value="all_114">Toutes les 114 sourates</option>
                  </select>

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
                      disabled={selectedFilteredEditions.length === 0}
                      onClick={() => void handleBatchDownloadEditions()}
                      className="h-9 px-3.5 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger la sélection ({selectedFilteredEditions.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {batchProgress && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums gap-2">
                    <span className="truncate">{batchProgress.label}</span>
                    <span className="shrink-0">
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
          )}

          {filteredEditions.length === 0 ? (
            <div className="py-16 text-center text-sm text-[var(--text-muted)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              Aucune édition ne correspond à votre filtre.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredEditions.map((ed) => {
                const isSelected = libraryPrefs.selectedEditionId === ed.id;
                const isChecked = selectedEditionIds.has(ed.id);
                const isFav = isFavorited('edition', ed.id);
                return (
                  <article
                    key={ed.id}
                    className={`relative flex flex-col border bg-[var(--bg-surface)] transition-colors ${
                      isChecked
                        ? 'border-[var(--accent-gold)] ring-1 ring-[var(--accent-gold)]/40'
                        : isSelected
                          ? 'border-[var(--brand-emerald)]'
                          : 'border-[var(--border-hairline)]'
                    }`}
                  >
                    <label
                      className="absolute top-2.5 left-2.5 z-10 inline-flex items-center justify-center w-8 h-8 bg-[var(--bg-surface)]/95 border border-[var(--border-hairline)] shadow-sm cursor-pointer"
                      title={`Sélectionner ${ed.title} pour télécharger`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={batchDownloading}
                        onChange={() => handleToggleEditionSelect(ed.id)}
                        aria-label={`Sélectionner ${ed.title} pour télécharger`}
                        className="w-4 h-4 accent-[var(--brand-emerald)] cursor-pointer"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPreviewEdition(ed)}
                      className="relative aspect-[3/4] overflow-hidden bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] cursor-pointer group text-left"
                      aria-label={`Prévisualiser ${ed.title}`}
                    >
                      <img
                        src={EDITION_COVERS[ed.coverKey]}
                        alt={`Couverture ${ed.title}`}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <span className="sr-only">Prévisualiser {ed.title}</span>
                    </button>

                    <div className="p-4 flex flex-col flex-1 space-y-3">
                      <div className="space-y-1 flex-1">
                        <p className="text-[11px] uppercase tracking-wider text-[var(--accent-gold)] font-medium">
                          {ed.digitalAvailability === 'complete_online_offline'
                            ? 'En ligne & hors ligne'
                            : 'Complet en ligne'}
                        </p>
                        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight">
                          {ed.title}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">{ed.subtitle}</p>
                        <p className="text-[11px] text-[var(--text-muted)] pt-1 leading-snug">
                          Source : {ed.sourceName}
                        </p>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-[var(--border-hairline)]">
                        <button
                          type="button"
                          onClick={() => openEditionReader(ed, false)}
                          className="w-full py-2 px-3 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Lire maintenant</span>
                        </button>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyEditionSelection(ed)}
                            className={`py-1.5 px-2 border text-[11px] font-medium cursor-pointer flex items-center justify-center gap-1 ${
                              isSelected
                                ? 'border-[var(--brand-emerald)] text-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)]'
                                : 'border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                            <span>{isSelected ? 'Choisie' : 'Choisir'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewEdition(ed)}
                            className="py-1.5 px-2 border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)] cursor-pointer flex items-center justify-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Aperçu</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleEditionFavorite(ed)}
                          className={`w-full py-1.5 px-2 border text-[11px] font-medium cursor-pointer flex items-center justify-center gap-1.5 ${
                            isFav
                              ? 'border-[var(--accent-gold)] text-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                              : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Heart className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                          <span>{isFav ? 'Dans mes favoris' : 'Ajouter à mes favoris'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Calligraphies Reference Overview */}
          <section className="pt-6 border-t border-[var(--border-hairline)] space-y-4">
            <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
              Calligraphies &amp; écritures disponibles
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {QURAN_CALLIGRAPHIES.map((cal) => (
                <div
                  key={cal.id}
                  className="p-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2"
                >
                  <p className="text-xs font-semibold text-[var(--brand-emerald)]">{cal.shortLabel}</p>
                  <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">{cal.label}</p>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">{cal.description}</p>
                  <p className="text-[11px] text-[var(--accent-gold)] pt-1">{cal.sourceNote}</p>
                </div>
              ))}
            </div>
          </section>

          <p className="text-xs text-[var(--text-muted)] border-t border-[var(--border-hairline)] pt-4">
            Authenticité &amp; droits : tous les textes arabes proviennent sans altération de <strong>Al-Quran Cloud API</strong> et <strong>Quran.com API v4</strong>. Les traductions et exégèses (Tafsir) restent distinctes du texte coranique et créditent explicitement leurs auteurs.
          </p>
        </div>
      )}

      {/* TAB 2: Bookmarks */}
      {activeTab === 'bookmarks' && (
        <div className="space-y-4">
          {bookmarks.length === 0 ? (
            <div className="p-12 text-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
              Aucun signet posé pour le moment. Ouvrez une édition et cliquez sur « Signet » sur n’importe quel verset.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {bookmarks.map((bm) => {
                const ed = QURAN_EDITIONS_CATALOG.find((e) => e.id === bm.editionId) ?? QURAN_EDITIONS_CATALOG[0];
                const isEditing = editingNoteId === bm.id;
                return (
                  <article key={bm.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[var(--accent-gold)] font-medium tabular-nums">
                          {bm.editionTitle} · Page {bm.pageNumber}
                        </p>
                        <h3 className="text-lg font-semibold font-sans text-[var(--text-primary)]">
                          {bm.surahName} ({bm.surahNumber}:{bm.ayahNumber})
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setReaderState({
                              edition: ed,
                              surahNumber: bm.surahNumber,
                              ayahNumber: bm.ayahNumber,
                              pageNumber: bm.pageNumber,
                              viewMode: 'surah',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>Ouvrir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleBookmark(bm)}
                          aria-label={`Supprimer le signet ${bm.surahNumber}:${bm.ayahNumber}`}
                          className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {bm.arabicSnippet && (
                      <p className="font-arabic-medina text-2xl text-[var(--text-primary)]" dir="rtl">
                        {bm.arabicSnippet}
                      </p>
                    )}
                    {bm.translationSnippet && (
                      <p className="text-sm text-[var(--text-secondary)]">{bm.translationSnippet}</p>
                    )}

                    {isEditing ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Note personnelle…"
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void updateBookmarkNote(bm.id, noteDraft);
                            setEditingNoteId(null);
                          }}
                          className="px-3 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
                        >
                          Enregistrer
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="px-3 py-1.5 border border-[var(--border-hairline)] text-xs cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span>{bm.note ? `Note : ${bm.note}` : 'Aucune note personnelle'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(bm.id);
                            setNoteDraft(bm.note);
                          }}
                          className="underline cursor-pointer hover:text-[var(--text-primary)]"
                        >
                          {bm.note ? 'Modifier la note' : 'Ajouter une note'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Reading History */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {readingHistory.length === 0 ? (
            <div className="p-12 text-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
              Votre historique de lecture apparaîtra ici dès l’ouverture d’une sourate ou d’une page.
            </div>
          ) : (
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
              {readingHistory.map((item) => {
                const ed = QURAN_EDITIONS_CATALOG.find((e) => e.id === item.editionId) ?? QURAN_EDITIONS_CATALOG[0];
                return (
                  <div key={item.id} className="px-5 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {item.surahNumber}. {item.surahName} · Page {item.pageNumber}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] truncate flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>
                          {item.editionTitle} · {item.viewMode === 'page' ? 'Page par page' : 'Sourate'}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReaderState({
                          edition: ed,
                          surahNumber: item.surahNumber,
                          ayahNumber: item.ayahNumber,
                          pageNumber: item.pageNumber,
                          viewMode: item.viewMode,
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer shrink-0"
                    >
                      <span>Reprendre</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Edition Preview Modal */}
      <QuranEditionPreviewModal
        edition={previewEdition}
        isSelected={previewEdition ? libraryPrefs.selectedEditionId === previewEdition.id : false}
        isFavorite={previewEdition ? isFavorited('edition', previewEdition.id) : false}
        isDarkApp={prefs.theme === 'dark'}
        onClose={() => setPreviewEdition(null)}
        onSelect={applyEditionSelection}
        onToggleFavorite={handleToggleEditionFavorite}
        onReadNow={(ed) => openEditionReader(ed, false)}
      />
    </div>
  );
};

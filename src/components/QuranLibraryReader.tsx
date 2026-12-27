import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Maximize2,
  Minimize2,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  LibraryVerseItem,
  QuranCalligraphyId,
  QuranDisplayMode,
  QuranEditionDefinition,
  QuranSearchResult,
} from '../types';
import {
  ARABIC_FONT_OPTIONS,
  QURAN_CALLIGRAPHIES,
  QURAN_TAFSIRS,
  QURAN_TRANSLATIONS,
  READER_SURFACES,
  READING_FORMATS,
  TEXT_COLOR_MODES,
} from '../data/quranLibraryCatalog';
import {
  downloadEditionSurahOffline,
  fetchLibraryPage,
  fetchLibrarySurah,
  searchQuranFullText,
} from '../lib/quranLibraryApi';
import { buildOfflineEditionKey } from '../lib/offlineStore';
import {
  computeReadingProgress,
  parseLibrarySearchIntent,
  parseWordByWordEntries,
} from '../utils/quranLibraryUtils';
import { formatBytes } from '../utils/reciterUtils';
import { useApp } from '../context/AppContext';
import { TajweedArabicText, TajweedLegend } from './TajweedArabicText';
import { JUZ_STARTS } from '../utils/juzData';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { AutoScrollBar } from './AutoScrollBar';

interface QuranLibraryReaderProps {
  edition: QuranEditionDefinition;
  initialSurah?: number;
  initialAyah?: number;
  initialPage?: number;
  initialViewMode?: 'surah' | 'page';
  onBack: () => void;
}

export const QuranLibraryReader: React.FC<QuranLibraryReaderProps> = ({
  edition,
  initialSurah = 1,
  initialAyah = 1,
  initialPage = 1,
  initialViewMode,
  onBack,
}) => {
  const {
    prefs,
    toggleTheme,
    libraryPrefs,
    updateLibraryPrefs,
    surahCatalog,
    isBookmarked,
    toggleBookmark,
    isFavorited,
    toggleFavorite,
    recordReadingProgress,
    offlineEditions,
    refreshOfflineEditions,
    removeOfflineEdition,
    showToast,
  } = useApp();

  const [viewMode, setViewMode] = useState<'surah' | 'page'>(
    initialViewMode ?? libraryPrefs.viewMode ?? edition.defaultViewMode,
  );
  const [surahNumber, setSurahNumber] = useState<number>(initialSurah);
  const [pageNumber, setPageNumber] = useState<number>(initialPage);
  const [pageInput, setPageInput] = useState<string>(String(initialPage));
  const [highlightAyahKey, setHighlightAyahKey] = useState<string | null>(
    initialAyah > 1 ? `${initialSurah}:${initialAyah}` : null,
  );

  const [verses, setVerses] = useState<LibraryVerseItem[]>([]);
  const [surahTitle, setSurahTitle] = useState<{ arabic: string; french: string; rev: string }>({
    arabic: '',
    french: '',
    rev: '',
  });
  const [currentJuz, setCurrentJuz] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [fromOffline, setFromOffline] = useState<boolean>(false);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showTajweedLegend, setShowTajweedLegend] = useState<boolean>(false);
  const [expandedTafsirKey, setExpandedTafsirKey] = useState<string | null>(null);
  const [savingOffline, setSavingOffline] = useState<boolean>(false);
  const [displayMode, setDisplayMode] = useState<QuranDisplayMode>(
    libraryPrefs.sideBySide ? 'side_by_side' : 'stacked',
  );

  // Search state
  const [searchText, setSearchText] = useState<string>('');
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<QuranSearchResult[] | null>(null);
  const [searchCount, setSearchCount] = useState<number>(0);

  const readerRootRef = useRef<HTMLDivElement | null>(null);
  const autoScroll = useAutoScroll({ containerRef: readerRootRef });

  const activeCalligraphy = useMemo(
    () => QURAN_CALLIGRAPHIES.find((c) => c.id === libraryPrefs.calligraphy) ?? QURAN_CALLIGRAPHIES[0],
    [libraryPrefs.calligraphy],
  );

  const activeSurface = useMemo(
    () => READER_SURFACES.find((s) => s.id === libraryPrefs.surface) ?? READER_SURFACES[0],
    [libraryPrefs.surface],
  );

  const isDarkSurface =
    activeSurface.id === 'emerald' ||
    activeSurface.id === 'obsidian' ||
    (activeSurface.id === 'theme' && prefs.theme === 'dark');

  const activeFontOption = useMemo(
    () => ARABIC_FONT_OPTIONS.find((f) => f.id === libraryPrefs.arabicFont) ?? ARABIC_FONT_OPTIONS[0],
    [libraryPrefs.arabicFont],
  );

  const activeTextColor = useMemo(() => {
    const mode = TEXT_COLOR_MODES.find((m) => m.id === libraryPrefs.textColorMode);
    if (!mode || mode.id === 'auto') return activeSurface.text;
    return isDarkSurface ? mode.colorDark : mode.colorLight;
  }, [libraryPrefs.textColorMode, activeSurface.text, isDarkSurface]);

  const activeFormat = useMemo(
    () => READING_FORMATS.find((f) => f.id === libraryPrefs.format) ?? READING_FORMATS[1],
    [libraryPrefs.format],
  );

  const isFullscreen = libraryPrefs.format === 'fullscreen';

  const primaryTransOption = useMemo(
    () => QURAN_TRANSLATIONS.find((t) => t.id === libraryPrefs.primaryTranslation),
    [libraryPrefs.primaryTranslation],
  );
  const secondaryTransOption = useMemo(
    () => QURAN_TRANSLATIONS.find((t) => t.id === libraryPrefs.secondaryTranslation),
    [libraryPrefs.secondaryTranslation],
  );
  const tafsirOption = useMemo(
    () => QURAN_TAFSIRS.find((t) => t.id === libraryPrefs.tafsirId),
    [libraryPrefs.tafsirId],
  );

  const offlineKey = buildOfflineEditionKey(edition.id, libraryPrefs.calligraphy, surahNumber);
  const offlineMeta = useMemo(
    () => offlineEditions.find((item) => item.key === offlineKey) ?? null,
    [offlineEditions, offlineKey],
  );

  const progress = useMemo(
    () => computeReadingProgress(libraryPrefs.pagesRead, 604),
    [libraryPrefs.pagesRead],
  );

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError(null);
    setFromOffline(false);
    const options = {
      calligraphy: libraryPrefs.calligraphy,
      primaryTranslation: libraryPrefs.primaryTranslation,
      secondaryTranslation: libraryPrefs.secondaryTranslation,
      tafsirId: libraryPrefs.tafsirId,
      showTransliteration: libraryPrefs.showTransliteration,
      showWordByWord: libraryPrefs.showWordByWord,
      editionId: edition.id,
    };

    try {
      if (viewMode === 'page') {
        const res = await fetchLibraryPage(pageNumber, options);
        setVerses(res.verses);
        setCurrentJuz(res.juz);
        const first = res.verses[0];
        if (first) {
          setSurahTitle({
            arabic: first.surahArabicName,
            french: first.surahFrenchName,
            rev: '',
          });
          setSurahNumber(first.surahNumber);
          setPageInput(String(res.pageNumber));
          recordReadingProgress({
            editionId: edition.id,
            editionTitle: edition.title,
            calligraphy: libraryPrefs.calligraphy,
            viewMode: 'page',
            surahNumber: first.surahNumber,
            surahName: first.surahFrenchName,
            ayahNumber: first.numberInSurah,
            pageNumber: res.pageNumber,
          });
        }
      } else {
        const res = await fetchLibrarySurah(surahNumber, options);
        setVerses(res.verses);
        setSurahTitle({
          arabic: res.arabicName,
          french: res.englishName,
          rev: res.revelationType,
        });
        setFromOffline(res.fromOffline);
        const first = res.verses[0];
        if (first) {
          setCurrentJuz(first.juz);
          setPageNumber(first.page);
          setPageInput(String(first.page));
          recordReadingProgress({
            editionId: edition.id,
            editionTitle: edition.title,
            calligraphy: libraryPrefs.calligraphy,
            viewMode: 'surah',
            surahNumber: res.surahNumber,
            surahName: res.englishName,
            ayahNumber: initialAyah && res.surahNumber === initialSurah ? initialAyah : first.numberInSurah,
            pageNumber: first.page,
          });
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Impossible de charger le texte coranique (${err.message}). Vérifiez votre connexion ou ouvrez une sourate enregistrée hors ligne.`
          : 'Impossible de charger le texte coranique.',
      );
      setVerses([]);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    viewMode,
    surahNumber,
    pageNumber,
    edition.id,
    edition.title,
    libraryPrefs.calligraphy,
    libraryPrefs.primaryTranslation,
    libraryPrefs.secondaryTranslation,
    libraryPrefs.tafsirId,
    libraryPrefs.showTransliteration,
    libraryPrefs.showWordByWord,
  ]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  useEffect(() => {
    if (!initialAyah || initialAyah <= 1) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edition.id]);

  useEffect(() => {
    if (!highlightAyahKey || loading) return;
    const el = document.getElementById(`lib-ayah-${highlightAyahKey}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightAyahKey, loading, verses]);

  const handleToggleFullscreen = () => {
    if (isFullscreen) {
      updateLibraryPrefs({ format: 'medium' });
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    } else {
      updateLibraryPrefs({ format: 'fullscreen' });
      if (readerRootRef.current?.requestFullscreen) {
        void readerRootRef.current.requestFullscreen().catch(() => {});
      }
    }
  };

  const handleSwitchViewMode = (mode: 'surah' | 'page') => {
    setViewMode(mode);
    updateLibraryPrefs({ viewMode: mode });
  };

  const handleSwitchCalligraphy = (id: QuranCalligraphyId) => {
    const opt = QURAN_CALLIGRAPHIES.find((c) => c.id === id);
    updateLibraryPrefs({
      calligraphy: id,
      arabicFont: opt?.fontFamily ?? libraryPrefs.arabicFont,
    });
  };

  const handleOfflineToggle = async () => {
    if (viewMode !== 'surah') {
      handleSwitchViewMode('surah');
      showToast('Passez en vue sourate pour sauvegarder une sourate complète hors ligne.');
      return;
    }
    setSavingOffline(true);
    try {
      if (offlineMeta) {
        await removeOfflineEdition(offlineMeta.key);
      } else {
        const meta = await downloadEditionSurahOffline(edition, surahNumber, {
          calligraphy: libraryPrefs.calligraphy,
          primaryTranslation: libraryPrefs.primaryTranslation,
          secondaryTranslation: libraryPrefs.secondaryTranslation,
          tafsirId: libraryPrefs.tafsirId,
          showTransliteration: libraryPrefs.showTransliteration,
          showWordByWord: libraryPrefs.showWordByWord,
          editionId: edition.id,
        });
        await refreshOfflineEditions();
        showToast(`${meta.surahName} (${edition.title}) enregistrée hors ligne (${formatBytes(meta.sizeBytes)}).`);
      }
    } catch {
      showToast('Échec de la sauvegarde hors ligne (vérifiez votre connexion).');
    } finally {
      setSavingOffline(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const intent = parseLibrarySearchIntent(searchText);
    setSearchError(null);

    if (intent.type === 'empty') {
      setSearchResults(null);
      return;
    }
    if (intent.type === 'ayah') {
      setSearchResults(null);
      setViewMode('surah');
      setSurahNumber(intent.surah);
      setHighlightAyahKey(`${intent.surah}:${intent.ayah}`);
      showToast(`Accès au verset ${intent.surah}:${intent.ayah}.`);
      return;
    }
    if (intent.type === 'page') {
      setSearchResults(null);
      setViewMode('page');
      setPageNumber(intent.page);
      setPageInput(String(intent.page));
      showToast(`Page ${intent.page} ouverte.`);
      return;
    }
    if (intent.type === 'surah') {
      setSearchResults(null);
      setViewMode('surah');
      setSurahNumber(intent.surah);
      setHighlightAyahKey(null);
      return;
    }

    // Match surah name locally first
    const norm = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    const qNorm = norm(intent.keyword);
    const matchedSurah =
      qNorm.length >= 3
        ? surahCatalog.find(
            (s) =>
              norm(s.englishName) === qNorm ||
              norm(s.englishName).includes(qNorm) ||
              s.name.includes(intent.keyword),
          )
        : undefined;

    setSearchLoading(true);
    try {
      const res = await searchQuranFullText(intent.keyword, libraryPrefs.primaryTranslation);
      setSearchCount(res.count);
      setSearchResults(res.results);
      if (res.results.length === 0 && matchedSurah) {
        setViewMode('surah');
        setSurahNumber(matchedSurah.number);
        setSearchResults(null);
      }
    } catch {
      if (matchedSurah) {
        setViewMode('surah');
        setSurahNumber(matchedSurah.number);
        setSearchResults(null);
      } else {
        setSearchError('Recherche plein texte indisponible (vérifiez votre connexion).');
      }
    } finally {
      setSearchLoading(false);
    }
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(pageInput);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 604) {
      setViewMode('page');
      setPageNumber(parsed);
      setHighlightAyahKey(null);
    } else {
      showToast('Veuillez entrer un numéro de page entre 1 et 604.');
    }
  };

  const showDualColumns =
    libraryPrefs.sideBySide &&
    libraryPrefs.primaryTranslation !== 'none' &&
    libraryPrefs.secondaryTranslation !== 'none';

  const hasCustomSurface = activeSurface.isCustom;

  const readerShellStyle: React.CSSProperties = hasCustomSurface
    ? {
        backgroundColor: activeSurface.bg,
        color: activeSurface.text,
      }
    : {};

  return (
    <div
      ref={readerRootRef}
      style={readerShellStyle}
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-canvas)]'
          : 'min-h-[calc(100vh-4rem)]'
      } transition-colors duration-200`}
    >
      {/* Top Reader Toolbar */}
      <div
        className={`sticky ${isFullscreen ? 'top-0' : 'top-14 lg:top-16'} z-30 border-b backdrop-blur-md ${
          hasCustomSurface
            ? 'border-black/10'
            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/95'
        }`}
        style={
          hasCustomSurface
            ? { backgroundColor: activeSurface.bg, borderColor: activeSurface.border }
            : undefined
        }
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (isFullscreen) {
                  updateLibraryPrefs({ format: 'medium' });
                  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                }
                onBack();
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Bibliothèque</span>
            </button>
            <div className="h-4 w-px bg-current opacity-20 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{edition.title}</p>
              <p className="text-[11px] opacity-70 truncate tabular-nums">
                {activeCalligraphy.shortLabel} ·{' '}
                {viewMode === 'page'
                  ? `Page ${pageNumber} / 604 · Juz ${currentJuz}`
                  : `S. ${surahNumber} ${surahTitle.french} · Page ${pageNumber}`}
                {fromOffline ? ' · Hors ligne' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* View Mode Toggle: Surah / Page */}
            <div
              className="inline-flex border text-xs"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={() => handleSwitchViewMode('surah')}
                className={`px-2.5 py-1.5 font-medium cursor-pointer ${
                  viewMode === 'surah' ? 'bg-[var(--brand-emerald)] text-white' : 'opacity-75 hover:opacity-100'
                }`}
              >
                Sourate
              </button>
              <button
                type="button"
                onClick={() => handleSwitchViewMode('page')}
                className={`px-2.5 py-1.5 font-medium cursor-pointer ${
                  viewMode === 'page' ? 'bg-[var(--brand-emerald)] text-white' : 'opacity-75 hover:opacity-100'
                }`}
              >
                Page
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium cursor-pointer ${
                settingsOpen ? 'border-[var(--accent-gold)] text-[var(--accent-gold)]' : 'opacity-85 hover:opacity-100'
              }`}
              style={{ borderColor: settingsOpen ? undefined : hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Personnaliser</span>
            </button>

            <button
              type="button"
              onClick={() => void handleOfflineToggle()}
              disabled={savingOffline}
              title={offlineMeta ? 'Retirer du mode hors ligne' : 'Télécharger cette sourate hors ligne'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium cursor-pointer opacity-85 hover:opacity-100"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              {offlineMeta ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--brand-emerald)]" />
                  <span className="hidden md:inline">Hors ligne</span>
                  <Trash2 className="w-3 h-3 opacity-60" />
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
                  <span className="hidden md:inline">{savingOffline ? 'Sauvegarde…' : 'Hors ligne'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => (autoScroll.isOpen ? autoScroll.close() : autoScroll.open())}
              aria-pressed={autoScroll.isOpen}
              aria-label="Défilement automatique"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-medium cursor-pointer ${
                autoScroll.isOpen ? 'border-[var(--accent-gold)] text-[var(--accent-gold)]' : 'opacity-85 hover:opacity-100'
              }`}
              style={{ borderColor: autoScroll.isOpen ? undefined : hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              <ArrowDownWideNarrow className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Défilement auto</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Quitter le plein écran' : 'Activer le plein écran'}
              className="w-8 h-8 flex items-center justify-center border cursor-pointer opacity-85 hover:opacity-100"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Reading Progress Bar */}
        <div className="h-[2px] w-full bg-black/10 dark:bg-white/10">
          <div
            className="h-full bg-[var(--accent-gold)] transition-all duration-300"
            style={{ width: `${Math.max(0.5, progress.percentage)}%` }}
            aria-label={`Progression de lecture : ${progress.uniquePages} sur 604 pages`}
          />
        </div>
      </div>

      {/* Live Calligraphy & Navigation Bar */}
      <div className={`${activeFormat.containerClass} mx-auto px-4 sm:px-6 pt-6 space-y-4`}>
        {/* Direct Calligraphy Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Style de calligraphie">
            <span className="text-[11px] uppercase tracking-wider opacity-65 mr-1">Calligraphie :</span>
            {QURAN_CALLIGRAPHIES.map((cal) => {
              const active = libraryPrefs.calligraphy === cal.id;
              return (
                <button
                  key={cal.id}
                  type="button"
                  onClick={() => handleSwitchCalligraphy(cal.id)}
                  className={`px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    borderColor: active
                      ? undefined
                      : hasCustomSurface
                        ? activeSurface.border
                        : 'var(--border-hairline)',
                  }}
                >
                  {cal.shortLabel}
                </button>
              );
            })}
          </div>

          <p className="text-xs tabular-nums opacity-70">
            Progression : <strong>{progress.uniquePages}</strong> / 604 pages ({progress.percentage} %)
          </p>
        </div>

        {/* Navigation & Smart Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Mode de lecture traduction">
            {(
              [
                { id: 'stacked', label: 'Empilé' },
                { id: 'side_by_side', label: 'Côte à côte' },
                { id: 'arabic_only', label: 'Arabe seul' },
                { id: 'translation_only', label: 'Traduction seule' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setDisplayMode(m.id);
                  if (m.id === 'side_by_side') updateLibraryPrefs({ sideBySide: true });
                  if (m.id === 'stacked') updateLibraryPrefs({ sideBySide: false });
                }}
                aria-pressed={displayMode === m.id}
                className={`px-2.5 py-1 text-xs font-medium border cursor-pointer transition-colors ${
                  displayMode === m.id
                    ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                    : 'opacity-80 hover:opacity-100'
                }`}
                style={{
                  borderColor:
                    displayMode === m.id
                      ? undefined
                      : hasCustomSurface
                        ? activeSurface.border
                        : 'var(--border-hairline)',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Naviguer par Juz (1–30)"
            value={currentJuz}
            onChange={(e) => {
              const info = JUZ_STARTS[Number(e.target.value) - 1];
              if (!info) return;
              setCurrentJuz(info.juz);
              setViewMode('page');
              setPageNumber(info.pageNumber);
              setPageInput(String(info.pageNumber));
              setHighlightAyahKey(null);
            }}
            className="px-2.5 py-1 text-xs font-medium border bg-transparent cursor-pointer"
            style={{
              borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
              color: hasCustomSurface ? activeSurface.text : 'var(--text-primary)',
              backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
            }}
          >
            {JUZ_STARTS.map((j) => (
              <option key={j.juz} value={j.juz}>
                Juz {j.juz} — {j.arabicName} (p. {j.pageNumber})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto] gap-3 items-center">
          <form onSubmit={(e) => void handleSearchSubmit(e)} className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Verset (2:255), page (p.604), sourate (36) ou mot…"
                aria-label="Rechercher par sourate, verset, page ou mot"
                className="w-full pl-9 pr-3 py-2 text-sm border bg-transparent focus:outline-none focus:border-[var(--brand-emerald)]"
                style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading}
              className="px-3.5 py-2 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer shrink-0"
            >
              {searchLoading ? '…' : 'Aller'}
            </button>
          </form>

          <select
            value={surahNumber}
            onChange={(e) => {
              setViewMode('surah');
              setSurahNumber(Number(e.target.value));
              setHighlightAyahKey(null);
            }}
            aria-label="Choisir une sourate"
            className="px-3 py-2 text-sm border bg-transparent cursor-pointer"
            style={{
              borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
              color: hasCustomSurface ? activeSurface.text : 'var(--text-primary)',
              backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
            }}
          >
            {(surahCatalog.length > 0
              ? surahCatalog
              : Array.from({ length: 114 }, (_, i) => ({
                  number: i + 1,
                  englishName: `Sourate ${i + 1}`,
                  name: '',
                  numberOfAyahs: 0,
                }))
            ).map((s) => (
              <option key={s.number} value={s.number}>
                {s.number}. {s.englishName}
              </option>
            ))}
          </select>

          <form onSubmit={handleJumpPage} className="flex items-center gap-1.5">
            <label htmlFor="lib-page-jump" className="text-xs opacity-70 whitespace-nowrap">
              Page
            </label>
            <input
              id="lib-page-jump"
              type="number"
              min={1}
              max={604}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="w-16 px-2 py-2 text-sm tabular-nums border bg-transparent text-center"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            />
            <button
              type="submit"
              className="px-2.5 py-2 border text-xs font-medium cursor-pointer"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              OK
            </button>
          </form>
        </div>

        {/* Full-text Search Results Drawer */}
        {searchError && (
          <p className="text-xs text-red-600 dark:text-red-400">{searchError}</p>
        )}
        {searchResults && (
          <div
            className="border p-4 space-y-3"
            style={{
              borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
              backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tabular-nums">
                {searchCount} résultat{searchCount > 1 ? 's' : ''} trouvé{searchCount > 1 ? 's' : ''}
                {searchCount > searchResults.length ? ` (affichage des ${searchResults.length} premiers)` : ''}
              </p>
              <button
                type="button"
                onClick={() => setSearchResults(null)}
                aria-label="Fermer les résultats de recherche"
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {searchResults.length === 0 ? (
              <p className="text-xs opacity-70">Aucun verset trouvé pour cette recherche.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-current/10">
                {searchResults.map((r, i) => (
                  <button
                    key={`${r.surahNumber}-${r.numberInSurah}-${i}`}
                    type="button"
                    onClick={() => {
                      setViewMode('surah');
                      setSurahNumber(r.surahNumber);
                      setHighlightAyahKey(`${r.surahNumber}:${r.numberInSurah}`);
                      setSearchResults(null);
                    }}
                    className="w-full py-2.5 text-left hover:bg-black/5 dark:hover:bg-white/5 px-2 cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-[var(--accent-gold)] tabular-nums">
                      {r.surahName} ({r.surahNumber}:{r.numberInSurah}) · {r.editionLabel}
                    </p>
                    <p className="text-xs opacity-85 line-clamp-2 mt-0.5">{r.text}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Customization Panel */}
        {settingsOpen && (
          <div
            className="border p-5 space-y-5"
            style={{
              borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
              backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-current/10">
              <h2 className="font-display text-2xl font-semibold">Personnalisation de lecture</h2>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-3 py-1.5 border text-xs font-medium cursor-pointer"
                style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
              >
                {prefs.theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--accent-gold)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--brand-emerald)]" />}
                <span>{prefs.theme === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
              <label className="space-y-1.5">
                <span className="opacity-75 block tabular-nums">
                  Taille arabe : <strong>{libraryPrefs.arabicFontSize} px</strong>
                </span>
                <input
                  type="range"
                  min={20}
                  max={52}
                  value={libraryPrefs.arabicFontSize}
                  onChange={(e) => updateLibraryPrefs({ arabicFontSize: Number(e.target.value) })}
                  className="w-full accent-[var(--brand-emerald)]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="opacity-75 block tabular-nums">
                  Taille traduction : <strong>{libraryPrefs.translationFontSize} px</strong>
                </span>
                <input
                  type="range"
                  min={13}
                  max={26}
                  value={libraryPrefs.translationFontSize}
                  onChange={(e) => updateLibraryPrefs({ translationFontSize: Number(e.target.value) })}
                  className="w-full accent-[var(--brand-emerald)]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="opacity-75 block tabular-nums">
                  Interligne arabe : <strong>{libraryPrefs.lineHeight.toFixed(2)}</strong>
                </span>
                <input
                  type="range"
                  min={1.7}
                  max={3.2}
                  step={0.05}
                  value={libraryPrefs.lineHeight}
                  onChange={(e) => updateLibraryPrefs({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-[var(--brand-emerald)]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="opacity-75 block">Police arabe</span>
                <select
                  value={libraryPrefs.arabicFont}
                  onChange={(e) => updateLibraryPrefs({ arabicFont: e.target.value as typeof libraryPrefs.arabicFont })}
                  className="w-full px-2.5 py-2 border bg-transparent text-xs"
                  style={{
                    borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                    backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
                    color: hasCustomSurface ? activeSurface.text : 'var(--text-primary)',
                  }}
                >
                  {ARABIC_FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label} ({f.note})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
              <div className="space-y-2">
                <span className="opacity-75 block">Format d’affichage</span>
                <div className="flex flex-wrap gap-1.5">
                  {READING_FORMATS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => updateLibraryPrefs({ format: fmt.id })}
                      className={`px-3 py-1.5 border text-xs font-medium whitespace-nowrap cursor-pointer ${
                        libraryPrefs.format === fmt.id ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]' : ''
                      }`}
                      style={{
                        borderColor:
                          libraryPrefs.format === fmt.id
                            ? undefined
                            : hasCustomSurface
                              ? activeSurface.border
                              : 'var(--border-hairline)',
                      }}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="opacity-75 block">Couleur du fond</span>
                <div className="flex flex-wrap gap-1.5">
                  {READER_SURFACES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateLibraryPrefs({ surface: s.id })}
                      className={`px-2.5 py-1.5 border text-[11px] font-medium cursor-pointer ${
                        libraryPrefs.surface === s.id ? 'ring-1 ring-[var(--accent-gold)] border-[var(--accent-gold)]' : ''
                      }`}
                      style={{
                        backgroundColor: s.isCustom ? s.bg : undefined,
                        color: s.isCustom ? s.text : undefined,
                        borderColor: s.isCustom ? s.border : 'var(--border-hairline)',
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="opacity-75 block">Couleur du texte arabe</span>
                <div className="flex flex-wrap gap-1.5">
                  {TEXT_COLOR_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateLibraryPrefs({ textColorMode: m.id })}
                      className={`px-2.5 py-1.5 border text-[11px] font-medium cursor-pointer ${
                        libraryPrefs.textColorMode === m.id ? 'border-[var(--accent-gold)] text-[var(--accent-gold)]' : ''
                      }`}
                      style={{
                        borderColor:
                          libraryPrefs.textColorMode === m.id
                            ? undefined
                            : hasCustomSurface
                              ? activeSurface.border
                              : 'var(--border-hairline)',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-3 border-t border-current/10">
              <label className="space-y-1">
                <span className="opacity-75 block">Traduction principale</span>
                <select
                  value={libraryPrefs.primaryTranslation}
                  onChange={(e) => updateLibraryPrefs({ primaryTranslation: e.target.value })}
                  className="w-full px-2.5 py-2 border bg-transparent"
                  style={{
                    borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                    backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
                    color: hasCustomSurface ? activeSurface.text : 'var(--text-primary)',
                  }}
                >
                  {QURAN_TRANSLATIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="opacity-75 block">Seconde traduction (côte à côte)</span>
                <select
                  value={libraryPrefs.secondaryTranslation}
                  onChange={(e) => updateLibraryPrefs({ secondaryTranslation: e.target.value })}
                  className="w-full px-2.5 py-2 border bg-transparent"
                  style={{
                    borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                    backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
                    color: hasCustomSurface ? activeSurface.text : 'var(--text-primary)',
                  }}
                >
                  {QURAN_TRANSLATIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="opacity-75 block">Tafsir / Exégèse</span>
                <select
                  value={libraryPrefs.tafsirId}
                  onChange={(e) => updateLibraryPrefs({ tafsirId: e.target.value })}
                  className="w-full px-2.5 py-2 border bg-transparent"
                  style={{
                    borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                    backgroundColor: hasCustomSurface ? activeSurface.bg : 'var(--bg-surface)',
                    color: hasCustomSurface ? activeSurface.text : 'var(--text-primary)',
                  }}
                >
                  {QURAN_TAFSIRS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => updateLibraryPrefs({ sideBySide: !libraryPrefs.sideBySide })}
                aria-pressed={libraryPrefs.sideBySide}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border font-medium cursor-pointer ${
                  libraryPrefs.sideBySide ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]' : ''
                }`}
                style={{
                  borderColor: libraryPrefs.sideBySide ? undefined : hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                }}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Affichage côte à côte</span>
              </button>

              <button
                type="button"
                onClick={() => updateLibraryPrefs({ showTransliteration: !libraryPrefs.showTransliteration })}
                aria-pressed={libraryPrefs.showTransliteration}
                className={`px-3 py-1.5 border font-medium cursor-pointer ${
                  libraryPrefs.showTransliteration ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]' : ''
                }`}
                style={{
                  borderColor: libraryPrefs.showTransliteration ? undefined : hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                }}
              >
                Translittération
              </button>

              <button
                type="button"
                onClick={() => updateLibraryPrefs({ showWordByWord: !libraryPrefs.showWordByWord })}
                aria-pressed={libraryPrefs.showWordByWord}
                className={`px-3 py-1.5 border font-medium cursor-pointer ${
                  libraryPrefs.showWordByWord ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]' : ''
                }`}
                style={{
                  borderColor: libraryPrefs.showWordByWord ? undefined : hasCustomSurface ? activeSurface.border : 'var(--border-hairline)',
                }}
              >
                Mot à mot (EN)
              </button>
            </div>
          </div>
        )}

        {/* Tajwid Legend Toggle when Tajwid Calligraphy is active */}
        {libraryPrefs.calligraphy === 'tajweed_color' && (
          <div
            className="border p-3.5 text-xs space-y-2"
            style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--accent-gold)]">
                Mode Tajwid en couleurs actif — Le texte arabe est préservé à l’identique.
              </span>
              <button
                type="button"
                onClick={() => setShowTajweedLegend((v) => !v)}
                className="underline cursor-pointer shrink-0"
              >
                {showTajweedLegend ? 'Masquer la légende' : 'Voir la légende'}
              </button>
            </div>
            {showTajweedLegend && <TajweedLegend isDarkSurface={isDarkSurface} />}
          </div>
        )}

        {/* Reading Surface Body */}
        {loading ? (
          <div className="py-20 text-center text-sm opacity-70">
            Chargement de l’édition authentique ({activeCalligraphy.label})…
          </div>
        ) : error ? (
          <div
            className="p-8 border text-center space-y-4"
            style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
          >
            <p className="text-sm opacity-85">{error}</p>
            <button
              type="button"
              onClick={() => void loadContent()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Réessayer</span>
            </button>
          </div>
        ) : (
          <article className="pb-16 space-y-6">
            {/* Header Banner */}
            <header
              className="text-center py-8 border-y space-y-3"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              <p className="text-xs opacity-65 tabular-nums">
                {viewMode === 'page'
                  ? `Page ${pageNumber} sur 604 · Juz ${currentJuz} · ${activeCalligraphy.shortLabel}`
                  : `Sourate ${surahNumber} · ${surahTitle.rev === 'Meccan' ? 'Mecquoise' : surahTitle.rev === 'Medinan' ? 'Médinoise' : ''} · ${verses.length} versets · ${activeCalligraphy.shortLabel}`}
              </p>
              <h1
                className="text-4xl sm:text-5xl leading-[1.9] pt-2"
                style={{ fontFamily: activeFontOption.cssFamily, color: isDarkSurface ? '#63C29F' : '#0F4C3A' }}
                dir="rtl"
              >
                {surahTitle.arabic}
              </h1>
              <p className="font-display text-2xl sm:text-3xl font-semibold">{surahTitle.french}</p>
              {viewMode === 'surah' &&
                surahNumber !== 1 &&
                surahNumber !== 9 &&
                libraryPrefs.calligraphy !== 'tajweed_color' && (
                  <p
                    className="text-2xl sm:text-3xl pt-3 text-[var(--accent-gold)]"
                    style={{ fontFamily: activeFontOption.cssFamily }}
                    dir="rtl"
                  >
                    بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                  </p>
                )}
            </header>

            {/* Verses Stream */}
            <div className="divide-y divide-current/10">
              {verses.map((v, idx) => {
                const verseKey = `${v.surahNumber}:${v.numberInSurah}`;
                const bookmarked = isBookmarked(v.surahNumber, v.numberInSurah);
                const fav = isFavorited('ayah', verseKey);
                const prevSurah = idx > 0 ? verses[idx - 1].surahNumber : v.surahNumber;
                const startsNewSurahOnPage = viewMode === 'page' && idx > 0 && v.surahNumber !== prevSurah;
                const highlighted = highlightAyahKey === verseKey;
                const wbwEntries = libraryPrefs.showWordByWord && v.wordByWordRaw
                  ? parseWordByWordEntries(v.wordByWordRaw)
                  : [];
                const showTafsirBlock = Boolean(v.tafsirText && libraryPrefs.tafsirId !== 'none');
                const tafsirOpen = expandedTafsirKey === verseKey || verses.length <= 10;

                return (
                  <React.Fragment key={`${v.globalNumber}-${verseKey}`}>
                    {startsNewSurahOnPage && (
                      <div className="py-6 text-center space-y-1">
                        <p className="text-xs uppercase tracking-widest text-[var(--accent-gold)]">
                          Nouvelle sourate · {v.surahNumber}. {v.surahFrenchName}
                        </p>
                        <p
                          className="text-3xl"
                          style={{ fontFamily: activeFontOption.cssFamily, color: isDarkSurface ? '#63C29F' : '#0F4C3A' }}
                          dir="rtl"
                        >
                          {v.surahArabicName}
                        </p>
                      </div>
                    )}

                    <section
                      id={`lib-ayah-${verseKey}`}
                      className={`py-7 space-y-4 transition-colors ${
                        highlighted ? 'bg-[var(--accent-gold-soft)] -mx-4 px-4' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs tabular-nums font-medium text-[var(--accent-gold)]">
                          {v.surahNumber}:{v.numberInSurah} · Juz {v.juz} · Page {v.page}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleBookmark({
                                editionId: edition.id,
                                editionTitle: edition.title,
                                surahNumber: v.surahNumber,
                                surahName: v.surahFrenchName,
                                ayahNumber: v.numberInSurah,
                                pageNumber: v.page,
                                arabicSnippet: v.arabic.slice(0, 220),
                                translationSnippet: (v.primaryTranslation ?? '').slice(0, 220),
                                note: '',
                              })
                            }
                            aria-label={
                              bookmarked
                                ? `Retirer le signet ${verseKey}`
                                : `Poser un signet sur ${verseKey}`
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 text-xs cursor-pointer ${
                              bookmarked ? 'text-[var(--brand-emerald)] font-semibold' : 'opacity-65 hover:opacity-100'
                            }`}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} />
                            <span className="hidden sm:inline">{bookmarked ? 'Signet posé' : 'Signet'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void toggleFavorite({
                                kind: 'ayah',
                                targetId: verseKey,
                                title: `${v.surahFrenchName} (${verseKey})`,
                                subtitle: `${edition.title} · ${primaryTransOption?.translator || 'Arabe'}`,
                                arabic: v.arabic,
                                excerpt: v.primaryTranslation ?? '',
                              })
                            }
                            aria-label={fav ? `Retirer ${verseKey} des favoris` : `Ajouter ${verseKey} aux favoris`}
                            className={`p-1.5 cursor-pointer ${fav ? 'text-[var(--accent-gold)]' : 'opacity-65 hover:opacity-100'}`}
                          >
                            <BookOpen className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Sacred Arabic Text — Strictly Separated */}
                      {displayMode !== 'translation_only' && (
                        <div className="py-1">
                          {v.tajweedRaw ? (
                            <TajweedArabicText
                              raw={v.tajweedRaw}
                              isDarkSurface={isDarkSurface}
                              style={{
                                fontFamily: activeFontOption.cssFamily,
                                fontSize: `${libraryPrefs.arabicFontSize}px`,
                                lineHeight: libraryPrefs.lineHeight,
                                color: activeTextColor,
                              }}
                            />
                          ) : (
                            <p
                              dir="rtl"
                              style={{
                                fontFamily: activeFontOption.cssFamily,
                                fontSize: `${libraryPrefs.arabicFontSize}px`,
                                lineHeight: libraryPrefs.lineHeight,
                                color: activeTextColor,
                              }}
                            >
                              {v.arabic}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Word-by-Word Breakdown (Clearly Labelled) */}
                      {wbwEntries.length > 0 && (
                        <div className="pt-2">
                          <p className="text-[11px] uppercase tracking-wider opacity-60 mb-2">
                            Analyse mot à mot (source : Al-Quran Cloud · anglais)
                          </p>
                          <div className="flex flex-wrap gap-2" dir="rtl">
                            {wbwEntries.map((w, wIdx) => (
                              <div
                                key={wIdx}
                                className="px-2.5 py-1.5 border text-center min-w-[70px]"
                                style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
                              >
                                <p className="text-lg leading-snug" style={{ fontFamily: activeFontOption.cssFamily }}>
                                  {w.arabic}
                                </p>
                                <p className="text-[10px] opacity-75 leading-tight" dir="ltr">
                                  {w.gloss}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Transliteration */}
                      {libraryPrefs.showTransliteration && v.transliteration && (
                        <p className="text-sm italic opacity-75 leading-relaxed">
                          {v.transliteration}
                        </p>
                      )}

                      {/* Translations — Single or Side-by-Side */}
                      {displayMode !== 'arabic_only' && (v.primaryTranslation || v.secondaryTranslation) && (
                        <div
                          className={`grid gap-4 pt-2 ${
                            showDualColumns || (displayMode === 'side_by_side' && v.primaryTranslation && v.secondaryTranslation)
                              ? 'grid-cols-1 md:grid-cols-2'
                              : 'grid-cols-1'
                          }`}
                        >
                          {v.primaryTranslation && libraryPrefs.primaryTranslation !== 'none' && (
                            <div
                              className={showDualColumns ? 'pr-0 md:pr-4 md:border-r border-current/10 space-y-1' : 'space-y-1'}
                            >
                              <p className="text-[10px] uppercase tracking-wider opacity-60">
                                Traduction · {primaryTransOption?.translator ?? libraryPrefs.primaryTranslation}
                              </p>
                              <p
                                className="leading-relaxed opacity-90"
                                style={{ fontSize: `${libraryPrefs.translationFontSize}px` }}
                                dir={primaryTransOption?.language === 'ur' ? 'rtl' : 'ltr'}
                              >
                                {v.primaryTranslation}
                              </p>
                            </div>
                          )}

                          {v.secondaryTranslation && libraryPrefs.secondaryTranslation !== 'none' && (
                            <div className="space-y-1">
                              <p className="text-[10px] uppercase tracking-wider opacity-60">
                                Traduction · {secondaryTransOption?.translator ?? libraryPrefs.secondaryTranslation}
                              </p>
                              <p
                                className="leading-relaxed opacity-90"
                                style={{ fontSize: `${libraryPrefs.translationFontSize}px` }}
                                dir={secondaryTransOption?.language === 'ur' ? 'rtl' : 'ltr'}
                              >
                                {v.secondaryTranslation}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Tafsir Commentary — Explicitly Separated from Sacred Text */}
                      {showTafsirBlock && (
                        <div
                          className="p-4 border-l-2 border-[var(--accent-gold)] bg-black/[0.03] dark:bg-white/[0.04] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] uppercase tracking-wider text-[var(--accent-gold)] font-semibold">
                              Tafsir (Commentaire humain) · {tafsirOption?.author ?? libraryPrefs.tafsirId}
                            </p>
                            {verses.length > 10 && (
                              <button
                                type="button"
                                onClick={() => setExpandedTafsirKey(tafsirOpen ? null : verseKey)}
                                className="text-xs underline cursor-pointer opacity-75 hover:opacity-100"
                              >
                                {tafsirOpen ? 'Réduire' : 'Lire'}
                              </button>
                            )}
                          </div>
                          {tafsirOpen && (
                            <p
                              className={`text-sm opacity-90 leading-relaxed whitespace-pre-line ${
                                tafsirOption?.language === 'ar' ? 'text-right text-lg leading-[2]' : ''
                              }`}
                              dir={tafsirOption?.language === 'ar' ? 'rtl' : 'ltr'}
                              style={tafsirOption?.language === 'ar' ? { fontFamily: activeFontOption.cssFamily } : undefined}
                            >
                              {v.tafsirText}
                            </p>
                          )}
                        </div>
                      )}
                    </section>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Footer Prev/Next Navigation */}
            <div
              className="pt-6 border-t flex items-center justify-between gap-4"
              style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
            >
              <button
                type="button"
                disabled={viewMode === 'page' ? pageNumber <= 1 : surahNumber <= 1}
                onClick={() => {
                  setHighlightAyahKey(null);
                  if (viewMode === 'page') setPageNumber((p) => Math.max(1, p - 1));
                  else setSurahNumber((s) => Math.max(1, s - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border text-sm font-medium disabled:opacity-35 cursor-pointer"
                style={{ borderColor: hasCustomSurface ? activeSurface.border : 'var(--border-hairline)' }}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{viewMode === 'page' ? 'Page précédente' : 'Sourate précédente'}</span>
              </button>

              <button
                type="button"
                disabled={viewMode === 'page' ? pageNumber >= 604 : surahNumber >= 114}
                onClick={() => {
                  setHighlightAyahKey(null);
                  if (viewMode === 'page') setPageNumber((p) => Math.min(604, p + 1));
                  else setSurahNumber((s) => Math.min(114, s + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium disabled:opacity-35 cursor-pointer"
              >
                <span>{viewMode === 'page' ? 'Page suivante' : 'Sourate suivante'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs opacity-60 text-center">
              Source active : {activeCalligraphy.sourceNote}. Texte sacré transmis sans altération automatique et strictement séparé des traductions et commentaires.
            </p>
          </article>
        )}
      </div>
      <AutoScrollBar controller={autoScroll} />
    </div>
  );
};

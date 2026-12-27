import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowDownWideNarrow,
  Bookmark,
  BookOpenCheck,
  Check,
  Download,
  Headphones,
  Languages,
  Library,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CachedSurah, QuranDisplayMode, SurahSummary } from '../types';
import { useApp } from '../context/AppContext';
import { fetchSurahDetail, fetchSurahList, RECITERS } from '../lib/islamicApi';
import { deleteCachedSurah } from '../lib/offlineStore';
import { filterSurahs } from '../utils/quizEngine';
import { JUZ_STARTS } from '../utils/juzData';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { AutoScrollBar } from '../components/AutoScrollBar';

export const QuranPage: React.FC = () => {
  const {
    selectedSurahNumber,
    setSelectedSurahNumber,
    autoOpenSurah,
    clearAutoOpenSurah,
    prefs,
    updatePrefs,
    favorites,
    isFavorited,
    toggleFavorite,
    cachedSurahNumbers,
    refreshCachedSurahs,
    markLastRead,
    playAyahQueue,
    currentTrack,
    audio,
    togglePlayPause,
    navigate,
    showToast,
  } = useApp();

  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [revelation, setRevelation] = useState<'ALL' | 'Meccan' | 'Medinan' | 'OFFLINE'>('ALL');

  const [readerOpen, setReaderOpen] = useState(false);
  const [activeSurah, setActiveSurah] = useState<CachedSurah | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [showTranslit, setShowTranslit] = useState(false);
  const [displayMode, setDisplayMode] = useState<QuranDisplayMode>('stacked');
  const [selectedJuz, setSelectedJuz] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);
  const [pendingScrollAyah, setPendingScrollAyah] = useState<number | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [showBookmarksPanel, setShowBookmarksPanel] = useState(false);
  const readerContainerRef = useRef<HTMLDivElement | null>(null);
  const activeSurahRef = useRef<CachedSurah | null>(null);
  activeSurahRef.current = activeSurah;
  const openSurahRef = useRef<(num: number, forceRefresh?: boolean, targetAyah?: number) => Promise<void>>(
    async () => {},
  );
  const autoScroll = useAutoScroll({
    containerRef: readerContainerRef,
    onReachEnd: () => {
      const current = activeSurahRef.current;
      if (current && current.number < 114) {
        void openSurahRef.current(current.number + 1);
      }
    },
  });

  const loadList = async () => {
    setListLoading(true);
    setListError(null);
    try {
      const data = await fetchSurahList();
      setSurahs(data);
    } catch {
      setListError('Impossible de charger la liste des sourates. Vérifiez votre connexion.');
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    void loadList();
  }, []);

  const openSurah = async (number: number, forceRefresh = false, targetAyah?: number) => {
    setSelectedSurahNumber(number);
    setReaderOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setPendingScrollAyah(targetAyah && targetAyah > 1 ? targetAyah : null);
    try {
      const detail = await fetchSurahDetail(number, forceRefresh);
      setActiveSurah(detail);
      markLastRead(detail.number, detail.englishName, targetAyah ?? 1);
      await refreshCachedSurahs();
    } catch {
      setDetailError(
        'Cette sourate n’est pas encore enregistrée hors connexion et le réseau est indisponible.',
      );
      setActiveSurah(null);
    } finally {
      setDetailLoading(false);
    }
  };
  openSurahRef.current = openSurah;

  useEffect(() => {
    if (!pendingScrollAyah || !activeSurah || detailLoading) return;
    const el = document.getElementById(`quran-ayah-${activeSurah.number}-${pendingScrollAyah}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setPendingScrollAyah(null);
    }
  }, [activeSurah, detailLoading, pendingScrollAyah]);

  // Synchronize scroll position smoothly with active audio recitation when enabled
  useEffect(() => {
    if (!readerOpen || !activeSurah || !currentTrack || !autoScroll.syncWithAudio) return;
    if (currentTrack.surahNumber !== activeSurah.number) return;
    const el = document.getElementById(
      `quran-ayah-${currentTrack.surahNumber}-${currentTrack.numberInSurah}`,
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      markLastRead(
        currentTrack.surahNumber,
        activeSurah.englishName,
        currentTrack.numberInSurah,
      );
    }
  }, [readerOpen, activeSurah, currentTrack, autoScroll.syncWithAudio, markLastRead]);

  const handleOpenJuz = (juzNum: number) => {
    const info = JUZ_STARTS[juzNum - 1];
    if (!info) return;
    setSelectedJuz(juzNum);
    void openSurah(info.surahNumber, false, info.ayahNumber);
  };

  const handleJumpToPage = (pageNum: number) => {
    const safePage = Math.max(1, Math.min(604, Math.round(pageNum) || 1));
    navigate('library', {
      libraryRequest: {
        pageNumber: safePage,
        openReader: true,
      },
    });
  };

  const shareText = async (title: string, text: string) => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, text });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast('Copié dans le presse-papiers pour partage.');
        return;
      }
      showToast('Partage non pris en charge sur ce navigateur.');
    } catch {
      // User cancelled share sheet
    }
  };

  const ayahBookmarks = useMemo(
    () => favorites.filter((f) => f.kind === 'ayah'),
    [favorites],
  );

  const isTranslationVisible = displayMode !== 'arabic_only';
  const toggleTranslationVisibility = () => {
    setDisplayMode((prev) => (prev === 'arabic_only' ? 'stacked' : 'arabic_only'));
  };

  const handleToggleFullscreen = () => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (next && readerContainerRef.current?.requestFullscreen) {
        void readerContainerRef.current.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  };

  // Sync only when navigated directly from Home / AudioBar / Favorites
  useEffect(() => {
    if (autoOpenSurah && selectedSurahNumber) {
      clearAutoOpenSurah();
      void openSurah(selectedSurahNumber);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenSurah, selectedSurahNumber]);

  const filtered = useMemo(() => {
    if (revelation === 'OFFLINE') {
      const offlineOnly = surahs.filter((s) => cachedSurahNumbers.includes(s.number));
      return filterSurahs(offlineOnly, query, 'ALL');
    }
    return filterSurahs(surahs, query, revelation);
  }, [surahs, query, revelation, cachedSurahNumbers]);

  const handleDownloadOffline = async () => {
    if (!activeSurah) return;
    setSavingOffline(true);
    try {
      if (cachedSurahNumbers.includes(activeSurah.number)) {
        await deleteCachedSurah(activeSurah.number);
        await refreshCachedSurahs();
        showToast(`${activeSurah.englishName} retirée du stockage hors connexion.`);
      } else {
        await fetchSurahDetail(activeSurah.number, true);
        await refreshCachedSurahs();
        showToast(`${activeSurah.englishName} enregistrée hors connexion.`);
      }
    } finally {
      setSavingOffline(false);
    }
  };

  const isCurrentSurahCached = activeSurah ? cachedSurahNumbers.includes(activeSurah.number) : false;

  if (readerOpen) {
    return (
      <div
        ref={readerContainerRef}
        className={`${
          isFullscreen ? 'fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-canvas)] px-4 sm:px-8 py-6' : 'max-w-4xl mx-auto px-4 sm:px-6 py-8'
        } pb-32 space-y-6`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <button
            type="button"
            onClick={() => {
              autoScroll.stop();
              if (isFullscreen) {
                setIsFullscreen(false);
                if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
              }
              setReaderOpen(false);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Liste des 114 sourates</span>
          </button>

          {activeSurah && (
            <div className="flex flex-wrap items-center gap-2 relative">
              <button
                type="button"
                onClick={() => {
                  if (currentTrack?.surahNumber === activeSurah.number) {
                    togglePlayPause();
                  } else {
                    playAyahQueue(activeSurah.ayahs, 0);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer whitespace-nowrap"
              >
                {currentTrack?.surahNumber === activeSurah.number && audio.isPlaying ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{currentTrack?.surahNumber === activeSurah.number ? 'Reprendre' : 'Écouter'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => (autoScroll.isOpen ? autoScroll.close() : autoScroll.open())}
                aria-pressed={autoScroll.isOpen}
                className={`inline-flex items-center gap-1.5 px-3 py-2 border text-sm font-medium cursor-pointer whitespace-nowrap ${
                  autoScroll.isOpen
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
                }`}
              >
                <ArrowDownWideNarrow className="w-4 h-4 text-[var(--accent-gold)]" />
                <span className="hidden sm:inline">Défilement auto</span>
              </button>
              <button
                type="button"
                onClick={toggleTranslationVisibility}
                aria-pressed={isTranslationVisible}
                title={isTranslationVisible ? 'Masquer la traduction française' : 'Afficher la traduction française'}
                className={`inline-flex items-center gap-1.5 px-3 py-2 border text-sm font-medium cursor-pointer whitespace-nowrap ${
                  isTranslationVisible
                    ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Languages className="w-4 h-4" />
                <span className="hidden md:inline">FR</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen((v) => !v);
                  setShowBookmarksPanel(false);
                }}
                aria-expanded={moreMenuOpen}
                aria-label="Menu Plus"
                data-testid="reader-more-menu-btn"
                className={`inline-flex items-center gap-1.5 px-3 py-2 border text-sm font-medium cursor-pointer whitespace-nowrap ${
                  moreMenuOpen
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
                <span>Plus</span>
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="Options supplémentaires du lecteur"
                  className="absolute right-0 top-full mt-2 w-64 border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl z-40 divide-y divide-[var(--border-hairline)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      if (autoScroll.isOpen) autoScroll.close();
                      else autoScroll.open();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <ArrowDownWideNarrow className="w-4 h-4 text-[var(--accent-gold)]" />
                    <span>{autoScroll.isOpen ? 'Fermer défilement auto' : 'Défilement automatique'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleTranslationVisibility();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Languages className="w-4 h-4 text-[var(--brand-emerald)]" />
                    <span>{isTranslationVisible ? 'Masquer la traduction FR' : 'Afficher la traduction FR'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowBookmarksPanel((v) => !v);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4 text-[var(--accent-gold)]" />
                    <span>Mes signets ({ayahBookmarks.length})</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      const text = `${activeSurah.englishName} (${activeSurah.name}) — Sourate ${activeSurah.number}, ${activeSurah.numberOfAyahs} versets · MOIBAKO CORAN`;
                      void shareText(activeSurah.englishName, text);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[var(--brand-emerald)]" />
                    <span>Partager la sourate</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      navigate('memorization');
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <BookOpenCheck className="w-4 h-4 text-[var(--brand-emerald)]" />
                    <span>Module de mémorisation</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      navigate('library', {
                        libraryRequest: {
                          editionId: 'tajweed_color',
                          surahNumber: activeSurah.number,
                          openReader: true,
                        },
                      });
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--brand-emerald)]" />
                    <span>Ouvrir avec couleurs Tajwid</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={savingOffline}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      void handleDownloadOffline();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {isCurrentSurahCached ? (
                      <>
                        <Trash2 className="w-4 h-4 text-[var(--text-muted)]" />
                        <span>Retirer du hors ligne</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 text-[var(--accent-gold)]" />
                        <span>Enregistrer hors ligne</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleToggleFullscreen();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-2.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    <span>{isFullscreen ? 'Quitter le plein écran' : 'Mode plein écran'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {showBookmarksPanel && (
          <section className="p-4 border border-[var(--accent-gold)]/50 bg-[var(--bg-surface)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[var(--accent-gold)]" />
                <span>Signets enregistrés ({ayahBookmarks.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowBookmarksPanel(false)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Fermer
              </button>
            </div>
            {ayahBookmarks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Touchez l’icône signet sur un verset pour le retrouver rapidement ici.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {ayahBookmarks.map((bm) => {
                  const [sStr, aStr] = bm.targetId.split(':');
                  const sNum = Number(sStr);
                  const aNum = Number(aStr);
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => {
                        setShowBookmarksPanel(false);
                        if (Number.isInteger(sNum) && sNum >= 1 && sNum <= 114) {
                          void openSurah(sNum, false, Number.isInteger(aNum) ? aNum : 1);
                        }
                      }}
                      className="p-2.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-left hover:border-[var(--brand-emerald)] cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[var(--brand-emerald)]">{bm.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{bm.excerpt}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Reading & Audio Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Récitateur</span>
            <select
              value={prefs.reciterId}
              onChange={(e) => updatePrefs({ reciterId: e.target.value })}
              className="w-full text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] px-3 py-2"
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Aller au Juz (1–30)</span>
            <select
              value={selectedJuz}
              aria-label="Choisir un Juz"
              onChange={(e) => handleOpenJuz(Number(e.target.value))}
              className="w-full text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] px-3 py-2"
            >
              {JUZ_STARTS.map((j) => (
                <option key={j.juz} value={j.juz}>
                  Juz {j.juz} — {j.arabicName}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs text-[var(--text-muted)]">
            <span>Taille de l’arabe ({prefs.arabicFontSize} px)</span>
            <input
              type="range"
              min={22}
              max={48}
              value={prefs.arabicFontSize}
              onChange={(e) => updatePrefs({ arabicFontSize: Number(e.target.value) })}
              className="w-full accent-[var(--brand-emerald)] mt-2"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setShowTranslit((v) => !v)}
              aria-pressed={showTranslit}
              className={`w-full px-3 py-2 text-sm font-medium border transition-colors cursor-pointer ${
                showTranslit
                  ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
              }`}
            >
              Phonétique : {showTranslit ? 'Affichée' : 'Masquée'}
            </button>
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Mode d'affichage arabe et traduction">
              <span className="text-xs text-[var(--text-muted)] mr-1">Affichage :</span>
              {(
                [
                  { id: 'stacked', label: 'Arabe + Traduction' },
                  { id: 'side_by_side', label: 'Côte à côte' },
                  { id: 'arabic_only', label: 'Arabe seul' },
                  { id: 'translation_only', label: 'Traduction seule' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setDisplayMode(mode.id)}
                  aria-pressed={displayMode === mode.id}
                  className={`px-2.5 py-1.5 text-xs font-medium border cursor-pointer transition-colors ${
                    displayMode === mode.id
                      ? 'bg-[var(--brand-emerald)] text-white border-[var(--brand-emerald)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                navigate('library', {
                  libraryRequest: {
                    surahNumber: activeSurah?.number ?? selectedSurahNumber,
                    openReader: true,
                  },
                })
              }
              className="text-xs text-[var(--brand-emerald)] hover:underline cursor-pointer"
            >
              Autres langues &amp; Tafsir →
            </button>
          </div>
        </div>

        {detailLoading ? (
          <div className="py-16 text-center text-sm text-[var(--text-muted)]">
            Chargement de la sourate (arabe Uthmani & traduction française Hamidullah)…
          </div>
        ) : detailError ? (
          <div className="py-12 px-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">{detailError}</p>
            <button
              type="button"
              onClick={() => void openSurah(selectedSurahNumber, true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Réessayer</span>
            </button>
          </div>
        ) : activeSurah ? (
          <article className="space-y-8">
            <header className="text-center py-8 border-b border-[var(--border-hairline)] space-y-4">
              <p className="text-xs text-[var(--text-muted)]">
                Sourate {activeSurah.number} · {activeSurah.revelationType === 'Meccan' ? 'Mecquoise' : 'Médinoise'} · {activeSurah.numberOfAyahs} versets
              </p>
              <h1 className="font-arabic text-4xl sm:text-5xl text-[var(--brand-emerald)] leading-[2.0] pt-3 pb-1">
                {activeSurah.name}
              </h1>
              <p className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
                {activeSurah.englishName}
              </p>
              {activeSurah.number !== 1 && activeSurah.number !== 9 && (
                <p className="font-arabic text-2xl sm:text-3xl pt-4 text-[var(--accent-gold)] leading-[2.1]">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>
              )}
            </header>

            <div className="divide-y divide-[var(--border-hairline)]">
              {activeSurah.ayahs.map((ayah, idx) => {
                const targetId = `${ayah.surahNumber}:${ayah.numberInSurah}`;
                const fav = isFavorited('ayah', targetId);
                const isThisTrack = currentTrack?.number === ayah.number;
                return (
                  <div
                    key={ayah.number}
                    id={`quran-ayah-${ayah.surahNumber}-${ayah.numberInSurah}`}
                    className={`py-7 space-y-4 transition-colors ${
                      isThisTrack ? 'bg-[var(--brand-emerald-soft)] -mx-4 px-4' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-xs tabular-nums font-medium text-[var(--accent-gold)]">
                        {ayah.surahNumber}:{ayah.numberInSurah} · Juz {ayah.juz} · Page {ayah.page}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            markLastRead(ayah.surahNumber, ayah.surahFrenchName, ayah.numberInSurah);
                            if (isThisTrack) {
                              togglePlayPause();
                            } else {
                              playAyahQueue(activeSurah.ayahs, idx);
                            }
                          }}
                          aria-label={
                            isThisTrack && audio.isPlaying
                              ? `Mettre en pause le verset ${ayah.numberInSurah}`
                              : `Écouter le verset ${ayah.numberInSurah}`
                          }
                          className="w-9 h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] cursor-pointer"
                        >
                          {isThisTrack && audio.isPlaying ? (
                            <Pause className="w-4 h-4 text-[var(--brand-emerald)]" />
                          ) : (
                            <Play className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleFavorite({
                              kind: 'ayah',
                              targetId,
                              title: `${ayah.surahFrenchName} (${targetId})`,
                              subtitle: 'Verset coranique · Hamidullah',
                              arabic: ayah.arabic,
                              excerpt: ayah.french,
                            })
                          }
                          aria-label={
                            fav
                              ? `Retirer le verset ${targetId} des favoris`
                              : `Ajouter le verset ${targetId} aux favoris`
                          }
                          className="w-9 h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                        >
                          <Bookmark
                            className={`w-4 h-4 ${fav ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const shareBody = `${ayah.arabic}\n\n« ${ayah.french} »\n— ${ayah.surahFrenchName} (${targetId}) · MOIBAKO CORAN`;
                            void shareText(`${ayah.surahFrenchName} (${targetId})`, shareBody);
                          }}
                          aria-label={`Partager le verset ${targetId}`}
                          className="w-9 h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div
                      className={
                        displayMode === 'side_by_side'
                          ? 'grid grid-cols-1 md:grid-cols-2 gap-6 items-start'
                          : 'space-y-4'
                      }
                    >
                      {displayMode !== 'translation_only' && (
                        <p
                          dir="rtl"
                          className={`font-arabic text-[var(--text-primary)] leading-[2.2] ${
                            displayMode === 'side_by_side' ? 'md:order-2' : ''
                          }`}
                          style={{ fontSize: `${prefs.arabicFontSize}px` }}
                        >
                          {ayah.arabic}
                        </p>
                      )}

                      {displayMode !== 'arabic_only' && (
                        <div className={`space-y-2 ${displayMode === 'side_by_side' ? 'md:order-1' : ''}`}>
                          {showTranslit && ayah.transliteration && (
                            <p className="text-sm italic text-[var(--text-muted)] leading-relaxed">
                              {ayah.transliteration}
                            </p>
                          )}
                          <p className="text-base text-[var(--text-secondary)] leading-relaxed">
                            {ayah.french}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 flex items-center justify-between gap-4 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                disabled={activeSurah.number <= 1}
                onClick={() => void openSurah(activeSurah.number - 1)}
                className="px-4 py-2.5 border border-[var(--border-hairline)] text-sm font-medium disabled:opacity-35 hover:border-[var(--brand-emerald)] cursor-pointer"
              >
                Sourate précédente
              </button>
              <button
                type="button"
                disabled={activeSurah.number >= 114}
                onClick={() => void openSurah(activeSurah.number + 1)}
                className="px-4 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium disabled:opacity-35 hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
              >
                Sourate suivante
              </button>
            </div>

            <p className="text-xs text-[var(--text-muted)] text-center">
              Source : Al-Quran Cloud API · Texte arabe Uthmani et traduction française de Muhammad Hamidullah.
            </p>
          </article>
        ) : null}
        <AutoScrollBar
          controller={autoScroll}
          onJumpToJuz={handleOpenJuz}
          onJumpToPage={handleJumpToPage}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
            Texte Uthmani · Traduction Hamidullah · Audio CDN
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
            Le Saint Coran
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
            Parcourez les 114 sourates, écoutez 15 récitateurs verset par verset et enregistrez des sourates pour une lecture intégrale hors connexion.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('library')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer"
          >
            <Library className="w-4 h-4 text-[#D4AF5F]" />
            Bibliothèque de Corans
          </button>
          <button
            type="button"
            onClick={() => navigate('reciters')}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] transition-colors cursor-pointer"
          >
            <Headphones className="w-4 h-4 text-[var(--brand-emerald)]" />
            Récitateurs du monde
          </button>
        </div>
      </header>

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom, traduction ou numéro…"
            aria-label="Rechercher une sourate"
            className="w-full pl-10 pr-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-emerald)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Aller directement au Juz"
            value=""
            onChange={(e) => {
              const num = Number(e.target.value);
              if (num >= 1 && num <= 30) handleOpenJuz(num);
            }}
            className="px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <option value="">Aller au Juz (1–30)…</option>
            {JUZ_STARTS.map((j) => (
              <option key={j.juz} value={j.juz}>
                Juz {j.juz} — {j.arabicName} (p. {j.pageNumber})
              </option>
            ))}
          </select>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {[
              { id: 'ALL' as const, label: 'Toutes (114)' },
              { id: 'Meccan' as const, label: 'Mecquoises' },
              { id: 'Medinan' as const, label: 'Médinoises' },
              { id: 'OFFLINE' as const, label: `Hors ligne (${cachedSurahNumbers.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRevelation(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  revelation === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {listLoading ? (
        <div className="py-16 text-center text-sm text-[var(--text-muted)]">
          Chargement des 114 sourates…
        </div>
      ) : listError ? (
        <div className="py-12 px-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">{listError}</p>
          <button
            type="button"
            onClick={() => void loadList()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-[var(--text-muted)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          Aucune sourate ne correspond à votre recherche.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 border-t border-[var(--border-hairline)]">
          {filtered.map((s) => {
            const cached = cachedSurahNumbers.includes(s.number);
            return (
              <button
                key={s.number}
                type="button"
                onClick={() => void openSurah(s.number)}
                className="py-4 px-2 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-9 h-9 border border-[var(--border-hairline)] flex items-center justify-center text-xs tabular-nums font-semibold text-[var(--accent-gold)] shrink-0">
                    {s.number}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {s.englishName}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {s.revelationType === 'Meccan' ? 'Mecquoise' : 'Médinoise'} · {s.numberOfAyahs} v.
                      {cached ? ' · Hors ligne' : ''}
                    </p>
                  </div>
                </div>
                <span className="font-arabic text-xl text-[var(--brand-emerald)] shrink-0">
                  {s.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

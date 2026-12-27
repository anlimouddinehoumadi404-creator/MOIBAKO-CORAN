import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Headphones,
  Play,
  Square,
  Trash2,
  User,
  WifiOff,
} from 'lucide-react';
import type { FavoriteKind } from '../types';
import { useApp } from '../context/AppContext';
import { fetchSurahDetail } from '../lib/islamicApi';
import { deleteCachedSurah } from '../lib/offlineStore';
import { formatBytes, formatDuration } from '../utils/reciterUtils';
import { computeReadingProgress } from '../utils/quranLibraryUtils';
import { PWAInstallButton } from '../components/PWAInstallButton';

const ESSENTIAL_OFFLINE_SURAHS = [
  { number: 1, label: 'Al-Fatiha' },
  { number: 18, label: 'Al-Kahf' },
  { number: 36, label: 'Ya-Sin' },
  { number: 67, label: 'Al-Mulk' },
  { number: 112, label: 'Al-Ikhlas' },
  { number: 113, label: 'Al-Falaq' },
  { number: 114, label: 'An-Nas' },
];

export const FavoritesOfflinePage: React.FC = () => {
  const {
    favorites,
    toggleFavorite,
    cachedSurahNumbers,
    refreshCachedSurahs,
    offlineAudioList,
    offlineAudioTotalBytes,
    removeOfflineAudio,
    playOfflineAudio,
    listeningHistory,
    playbackResume,
    resumeLastPlayback,
    libraryPrefs,
    bookmarks,
    toggleBookmark,
    readingHistory,
    offlineEditions,
    offlineEditionsTotalBytes,
    removeOfflineEdition,
    surahCatalog,
    navigate,
    user,
    signIn,
    signOut,
    authBusy,
    showToast,
  } = useApp();

  const readingProgress = computeReadingProgress(libraryPrefs.pagesRead, 604);

  const [kindFilter, setKindFilter] = useState<'ALL' | FavoriteKind>('ALL');
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [selectedSurahNums, setSelectedSurahNums] = useState<Set<number>>(new Set());
  const [showSurahSelectorGrid, setShowSurahSelectorGrid] = useState(false);
  const cancelBatchRef = useRef(false);

  const allSurahNumbers = useMemo(() => Array.from({ length: 114 }, (_, i) => i + 1), []);
  const allSurahsSelected = selectedSurahNums.size === 114;
  const someSurahsSelected = selectedSurahNums.size > 0 && selectedSurahNums.size < 114;

  const surahLabelByNum = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of surahCatalog) map.set(s.number, s.englishName);
    return map;
  }, [surahCatalog]);

  const filteredFavorites =
    kindFilter === 'ALL' ? favorites : favorites.filter((f) => f.kind === kindFilter);

  const downloadSurahBatch = async (targets: number[]) => {
    if (targets.length === 0) return;
    cancelBatchRef.current = false;
    setDownloading(true);
    setDownloadPercent(0);
    let okCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (cancelBatchRef.current) break;
        const num = targets[i];
        const label = surahLabelByNum.get(num) ?? `Sourate ${num}`;
        setDownloadProgress(`${i + 1}/${targets.length} (${label})`);
        setDownloadPercent(Math.min(100, Math.round(((i + 1) / targets.length) * 100)));
        try {
          if (cachedSurahNumbers.includes(num)) {
            skippedCount += 1;
          } else {
            await fetchSurahDetail(num, false);
            okCount += 1;
          }
        } catch {
          failedCount += 1;
        }
      }
      await refreshCachedSurahs();
      if (cancelBatchRef.current) {
        showToast(`Téléchargement arrêté (${okCount} ajoutée(s), ${skippedCount} déjà hors ligne).`);
      } else if (failedCount === 0) {
        showToast(`${okCount} sourate(s) téléchargée(s)${skippedCount > 0 ? ` (${skippedCount} déjà hors ligne)` : ''}.`);
      } else {
        showToast(`${okCount} enregistrée(s), ${skippedCount} déjà présente(s), ${failedCount} en échec.`);
      }
    } finally {
      setDownloading(false);
      setDownloadProgress(null);
      setDownloadPercent(0);
    }
  };

  const handleDownloadEssentials = async () => {
    await downloadSurahBatch(ESSENTIAL_OFFLINE_SURAHS.map((s) => s.number));
  };

  const handleToggleAllSurahs = () => {
    if (allSurahsSelected) {
      setSelectedSurahNums(new Set());
    } else {
      setSelectedSurahNums(new Set(allSurahNumbers));
    }
  };

  const handleToggleSurahNum = (num: number) => {
    setSelectedSurahNums((prev) => {
      const next = new Set(prev);
      if (next.has(num)) next.delete(num);
      else next.add(num);
      return next;
    });
  };

  const handleRemoveCached = async (surahNumber: number) => {
    await deleteCachedSurah(surahNumber);
    await refreshCachedSurahs();
    showToast(`Sourate ${surahNumber} retirée du cache local.`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-12">
      <header className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Sauvegarde locale &amp; Synchronisation cloud
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--text-primary)]">
          Favoris, Historique &amp; Hors ligne
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)]">
          Vos favoris, votre historique d’écoute et vos fichiers hors ligne fonctionnent sans inscription sur cet appareil. Connectez-vous avec Google pour les synchroniser entre vos appareils.
        </p>
      </header>

      {/* Account & Install */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <User className="w-4 h-4 text-[var(--accent-gold)]" />
            <span>Synchronisation cloud (Firebase)</span>
          </div>
          {user ? (
            <div className="space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                Connecté en tant que <strong className="text-[var(--text-primary)]">{user.email}</strong>. Vos favoris, scores et historique d’écoute sont sauvegardés dans Firestore.
              </p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-4 py-2 border border-[var(--border-hairline)] text-sm font-medium hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Se déconnecter
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                Optionnel : connectez-vous uniquement pour retrouver vos favoris, votre historique d’écoute et vos résultats sur plusieurs appareils.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signIn()}
                className="px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
              >
                Se connecter avec Google
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Application installable &amp; cache hors ligne
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            Installez MOIBAKO CORAN sur Android, iOS ou ordinateur et téléchargez les 7 sourates essentielles (texte) ou des récitations MP3 depuis la bibliothèque Récitateurs.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadEssentials()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? `Téléchargement ${downloadProgress ?? '…'}` : 'Télécharger les 7 essentielles'}</span>
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </section>

      {/* Favorites Section */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Mes favoris ({favorites.length})
          </h2>
          <div className="inline-flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {[
              { id: 'ALL' as const, label: 'Tous' },
              { id: 'edition' as const, label: 'Éditions' },
              { id: 'reciter' as const, label: 'Récitateurs' },
              { id: 'surah' as const, label: 'Sourates' },
              { id: 'ayah' as const, label: 'Versets' },
              { id: 'invocation' as const, label: 'Invocations' },
              { id: 'course' as const, label: 'Cours' },
              { id: 'story' as const, label: 'Histoires' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setKindFilter(t.id)}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  kindFilter === t.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] border border-transparent'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredFavorites.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-[var(--text-muted)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            Aucun favori enregistré dans cette catégorie. Utilisez le bouton signet ou cœur dans le Coran, les Récitateurs, les invocations, les cours ou les histoires.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {filteredFavorites.map((fav) => (
              <article key={fav.id} className="py-5 space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--text-muted)]">{fav.subtitle}</p>
                    <h3 className="text-lg font-semibold text-[var(--text-primary)] font-sans">
                      {fav.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {fav.kind === 'reciter' && (
                      <button
                        type="button"
                        onClick={() => navigate('reciters', { reciterId: fav.targetId })}
                        className="px-3 py-1.5 text-xs font-medium border border-[var(--border-hairline)] hover:border-[var(--brand-emerald)] cursor-pointer"
                      >
                        Ouvrir
                      </button>
                    )}
                    {fav.kind === 'edition' && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate('library', {
                            libraryRequest: { editionId: fav.targetId, openReader: true },
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-[var(--border-hairline)] hover:border-[var(--brand-emerald)] cursor-pointer"
                      >
                        Lire
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void toggleFavorite({
                          kind: fav.kind,
                          targetId: fav.targetId,
                          title: fav.title,
                          subtitle: fav.subtitle,
                          arabic: fav.arabic,
                          excerpt: fav.excerpt,
                        })
                      }
                      aria-label={`Supprimer ${fav.title} des favoris`}
                      className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {fav.arabic && (
                  <p className="font-arabic text-2xl text-[var(--text-primary)] leading-loose">
                    {fav.arabic}
                  </p>
                )}
                {fav.excerpt && (
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {fav.excerpt}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Listening History Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Historique d’écoute ({listeningHistory.length})
          </h2>
          {playbackResume && (
            <button
              type="button"
              onClick={() => void resumeLastPlayback()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Reprendre la dernière écoute
            </button>
          )}
        </div>
        {listeningHistory.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Aucune écoute enregistrée pour l’instant. Lancez une récitation dans le Coran ou la bibliothèque Récitateurs.
          </p>
        ) : (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
            {listeningHistory.slice(0, 15).map((entry) => (
              <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {entry.surahNumber}. {entry.surahName}
                    {entry.mode === 'ayah' && entry.ayahNumber ? ` · Verset ${entry.ayahNumber}` : ''}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] truncate">
                    {entry.reciterName}
                    {entry.riwayaLabel ? ` · ${entry.riwayaLabel}` : ''}
                    {entry.positionSeconds > 0 ? ` · ${formatDuration(entry.positionSeconds)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    entry.mode === 'surah'
                      ? navigate('reciters', { reciterId: entry.reciterId })
                      : navigate('quran', { surahNumber: entry.surahNumber })
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer shrink-0"
                >
                  <span>Ouvrir</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Offline Downloaded Audio Files Manager */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Audios téléchargés hors ligne ({offlineAudioList.length})
          </h2>
          <p className="text-xs font-medium tabular-nums text-[var(--brand-emerald)]">
            Espace réellement utilisé : {formatBytes(offlineAudioTotalBytes)}
          </p>
        </div>

        {offlineAudioList.length === 0 ? (
          <div className="p-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[var(--text-muted)]">
              Aucun fichier audio téléchargé pour l’instant. Ouvrez la fiche d’un récitateur pour télécharger réellement les sourates disponibles en MP3.
            </p>
            <button
              type="button"
              onClick={() => navigate('reciters')}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer shrink-0"
            >
              <Headphones className="w-4 h-4 text-[var(--brand-emerald)]" />
              Parcourir les récitateurs
            </button>
          </div>
        ) : (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
            {offlineAudioList.map((item) => (
              <div key={item.key} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 truncate">
                    <WifiOff className="w-3.5 h-3.5 text-[var(--brand-emerald)] shrink-0" />
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {item.surahNumber}. {item.surahName}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {item.reciterName} · {item.riwayaLabel} ·{' '}
                    <span className="tabular-nums">{formatBytes(item.sizeBytes)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void playOfflineAudio(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Lire
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeOfflineAudio(item.key)}
                    aria-label={`Supprimer l’audio hors ligne ${item.surahName}`}
                    className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-[var(--text-muted)]">
          Respect des droits : les fichiers téléchargés proviennent uniquement de sources audio publiques autorisées (ex. MP3Quran.net v3) et restent stockés localement dans votre navigateur (IndexedDB) pour un usage personnel et éducatif hors connexion.
        </p>
      </section>

      {/* Cached Surahs Text Manager */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Textes de sourates hors connexion ({cachedSurahNumbers.length} / 114)
          </h2>
          <button
            type="button"
            onClick={() => setShowSurahSelectorGrid((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer"
          >
            <span>{showSurahSelectorGrid ? 'Masquer la grille des 114 sourates' : 'Afficher les 114 sourates'}</span>
            {showSurahSelectorGrid ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Select-All Batch Downloader Bar */}
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allSurahsSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSurahsSelected;
                  }}
                  disabled={downloading}
                  onChange={handleToggleAllSurahs}
                  aria-label="Tout sélectionner les 114 sourates pour télécharger"
                  className="w-4 h-4 accent-[var(--brand-emerald)] cursor-pointer"
                />
                <span>Tout sélectionner (114)</span>
              </label>
              <button
                type="button"
                disabled={downloading}
                onClick={() => setSelectedSurahNums(new Set(ESSENTIAL_OFFLINE_SURAHS.map((s) => s.number)))}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] underline cursor-pointer disabled:opacity-40"
              >
                7 essentielles
              </button>
              <button
                type="button"
                disabled={downloading}
                onClick={() =>
                  setSelectedSurahNums(
                    new Set(allSurahNumbers.filter((n) => !cachedSurahNumbers.includes(n))),
                  )
                }
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] underline cursor-pointer disabled:opacity-40"
              >
                Non téléchargées ({114 - cachedSurahNumbers.length})
              </button>
              {selectedSurahNums.size > 0 && (
                <span className="text-xs font-medium text-[var(--accent-gold)] tabular-nums">
                  {selectedSurahNums.size} sélectionnée{selectedSurahNums.size > 1 ? 's' : ''}
                </span>
              )}
              {selectedSurahNums.size > 0 && !downloading && (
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
              {downloading ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelBatchRef.current = true;
                  }}
                  className="h-9 px-3 inline-flex items-center gap-1.5 border border-red-500/40 text-red-600 bg-[var(--bg-surface)] text-xs font-medium cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Arrêter</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={selectedSurahNums.size === 0}
                  onClick={() =>
                    void downloadSurahBatch(Array.from(selectedSurahNums).sort((a, b) => a - b))
                  }
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger la sélection ({selectedSurahNums.size})</span>
                </button>
              )}
            </div>
          </div>

          {downloading && downloadProgress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                <span>Téléchargement : {downloadProgress}</span>
                <span>{downloadPercent} %</span>
              </div>
              <div className="h-1.5 w-full bg-[var(--border-hairline)] overflow-hidden">
                <div
                  className="h-full bg-[var(--brand-emerald)] transition-all duration-200"
                  style={{ width: `${downloadPercent}%` }}
                />
              </div>
            </div>
          )}

          {showSurahSelectorGrid && (
            <div className="pt-2 border-t border-[var(--border-hairline)] grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-72 overflow-y-auto">
              {allSurahNumbers.map((num) => {
                const isCached = cachedSurahNumbers.includes(num);
                const checked = selectedSurahNums.has(num);
                const name = surahLabelByNum.get(num) ?? `Sourate ${num}`;
                return (
                  <label
                    key={num}
                    className={`px-2 py-1.5 border text-xs flex items-center gap-2 cursor-pointer select-none ${
                      checked
                        ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)]/50'
                        : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={downloading}
                      onChange={() => handleToggleSurahNum(num)}
                      className="w-3.5 h-3.5 accent-[var(--brand-emerald)] shrink-0 cursor-pointer"
                    />
                    <span className="truncate tabular-nums flex-1">
                      {num}. {name}
                    </span>
                    {isCached && <Check className="w-3 h-3 text-[var(--brand-emerald)] shrink-0" />}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {cachedSurahNumbers.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Aucune sourate enregistrée pour l’instant. Utilisez « Tout sélectionner », « 7 essentielles » ou ouvrez n’importe quelle sourate dans le lecteur.
          </p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {cachedSurahNumbers.map((num) => (
              <div
                key={num}
                className="inline-flex items-center gap-2 px-3 py-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm"
              >
                <button
                  type="button"
                  onClick={() => navigate('quran', { surahNumber: num })}
                  className="inline-flex items-center gap-1.5 font-medium tabular-nums text-[var(--text-primary)] hover:text-[var(--brand-emerald)] cursor-pointer"
                >
                  <span>Sourate {num}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemoveCached(num)}
                  aria-label={`Retirer la sourate ${num} du cache`}
                  className="text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quran Library Bookmarks, Reading History & Offline Editions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Signets &amp; lecture ({bookmarks.length})
          </h2>
          <p className="text-xs font-medium tabular-nums text-[var(--brand-emerald)]">
            Progression Bibliothèque : {readingProgress.uniquePages} / 604 pages ({readingProgress.percentage} %)
          </p>
        </div>

        {bookmarks.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Aucun signet posé. Utilisez le bouton « Signet » dans la Bibliothèque de Corans pour retrouver instantanément un verset ou une page.
          </p>
        ) : (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
            {bookmarks.slice(0, 12).map((bm) => (
              <div key={bm.id} className="px-4 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate flex items-center gap-2">
                    <Bookmark className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0" />
                    <span>{bm.surahName} ({bm.surahNumber}:{bm.ayahNumber}) · Page {bm.pageNumber}</span>
                  </p>
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {bm.editionTitle}
                    {bm.note ? ` · ${bm.note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      navigate('library', {
                        libraryRequest: {
                          editionId: bm.editionId,
                          surahNumber: bm.surahNumber,
                          ayahNumber: bm.ayahNumber,
                          pageNumber: bm.pageNumber,
                          viewMode: 'surah',
                          openReader: true,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer"
                  >
                    <span>Ouvrir</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleBookmark(bm)}
                    aria-label={`Supprimer le signet ${bm.surahNumber}:${bm.ayahNumber}`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {readingHistory.length > 0 && (
          <div className="pt-2 space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Historique récent de lecture ({readingHistory.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              {readingHistory.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    navigate('library', {
                      libraryRequest: {
                        editionId: item.editionId,
                        surahNumber: item.surahNumber,
                        ayahNumber: item.ayahNumber,
                        pageNumber: item.pageNumber,
                        viewMode: item.viewMode,
                        openReader: true,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer tabular-nums"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
                  <span>{item.surahName} · p.{item.pageNumber}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            Éditions hors ligne ({offlineEditions.length})
          </h2>
          <p className="text-xs font-medium tabular-nums text-[var(--brand-emerald)]">
            Espace réellement utilisé : {formatBytes(offlineEditionsTotalBytes)}
          </p>
        </div>

        {offlineEditions.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Aucune édition enregistrée depuis la Bibliothèque de Corans. Ouvrez une sourate et cliquez sur « Hors ligne » pour la conserver localement.
          </p>
        ) : (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
            {offlineEditions.map((meta) => (
              <div key={meta.key} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {meta.surahNumber}. {meta.surahName} — {meta.editionTitle}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
                    {meta.ayahCount} versets · {formatBytes(meta.sizeBytes)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      navigate('library', {
                        libraryRequest: {
                          editionId: meta.editionId,
                          surahNumber: meta.surahNumber,
                          viewMode: 'surah',
                          openReader: true,
                        },
                      })
                    }
                    className="px-3 py-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium cursor-pointer"
                  >
                    Lire
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeOfflineEdition(meta.key)}
                    aria-label={`Supprimer l'édition hors ligne ${meta.surahName}`}
                    className="p-2 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

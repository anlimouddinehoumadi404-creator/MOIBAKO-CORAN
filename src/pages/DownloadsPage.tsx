import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  HardDrive,
  Headphones,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Square,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ActiveDownloadTask,
  CachedSurah,
  DownloadTabId,
  OfflineAudioMeta,
  OfflineEditionMeta,
  OfflineInvocationAudioMeta,
  UnifiedDownloadItem,
} from '../types';
import { useApp } from '../context/AppContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  deleteCachedSurah,
  deleteOfflineAudio,
  deleteOfflineEdition,
  deleteOfflineInvocationAudio,
  getBrowserStorageEstimate,
  getOfflineAudioBlob,
  getOfflineInvocationAudio,
  listAllCachedSurahs,
  listOfflineAudioMeta,
  listOfflineEditionMeta,
  listOfflineInvocationAudioMeta,
  requestPersistentStorage,
  type BrowserStorageEstimate,
} from '../lib/offlineStore';
import { downloadManager, type AudioSurahDownloadSpec } from '../lib/downloadManager';
import {
  buildUnifiedDownloadList,
  computeStorageBreakdown,
  filterActiveTasks,
  filterDownloadItems,
  resolveOwnerId,
} from '../utils/downloadsUtils';
import { formatBytes } from '../utils/reciterUtils';
import {
  buildInvocationAudioSegments,
  formatTimeMMSS,
  resolvePreferredReciterForInvocation,
} from '../utils/invocationAudio';

const DOWNLOAD_TABS: Array<{ id: DownloadTabId; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'audio', label: 'Audio' },
  { id: 'quran', label: 'Coran' },
  { id: 'surahs', label: 'Sourates' },
  { id: 'translations', label: 'Traductions' },
  { id: 'invocations', label: 'Invocations et douas' },
];

interface StarterAudioItem {
  taskId: string;
  reciterId: string;
  reciterName: string;
  mushafId: string;
  mushafLabel: string;
  riwayaLabel: string;
  surahNumber: number;
  surahName: string;
  surahArabicName: string;
  url: string;
  sizeHint: string;
  sourceName: string;
  licenseNote: string;
}

const VERIFIED_STARTER_AUDIOS: StarterAudioItem[] = [
  {
    taskId: 'mp3q_afs_001',
    reciterId: 'mp3q_123',
    reciterName: 'Mishary Rashid Alafasy',
    mushafId: 'afs_hafs',
    mushafLabel: 'Murattal',
    riwayaLabel: 'Hafs ‘an ‘Asim',
    surahNumber: 1,
    surahName: 'Al-Fatiha',
    surahArabicName: 'الفاتحة',
    url: 'https://server8.mp3quran.net/afs/001.mp3',
    sizeHint: '~818 Ko',
    sourceName: 'MP3Quran.net v3',
    licenseNote: 'Audio public autorisé pour usage personnel et éducatif.',
  },
  {
    taskId: 'mp3q_afs_112',
    reciterId: 'mp3q_123',
    reciterName: 'Mishary Rashid Alafasy',
    mushafId: 'afs_hafs',
    mushafLabel: 'Murattal',
    riwayaLabel: 'Hafs ‘an ‘Asim',
    surahNumber: 112,
    surahName: 'Al-Ikhlas',
    surahArabicName: 'الإخلاص',
    url: 'https://server8.mp3quran.net/afs/112.mp3',
    sizeHint: '~346 Ko',
    sourceName: 'MP3Quran.net v3',
    licenseNote: 'Audio public autorisé pour usage personnel et éducatif.',
  },
  {
    taskId: 'mp3q_sds_001',
    reciterId: 'mp3q_54',
    reciterName: 'Abdur-Rahman Al-Sudais',
    mushafId: 'sds_hafs',
    mushafLabel: 'Murattal',
    riwayaLabel: 'Hafs ‘an ‘Asim',
    surahNumber: 1,
    surahName: 'Al-Fatiha',
    surahArabicName: 'الفاتحة',
    url: 'https://server11.mp3quran.net/sds/001.mp3',
    sizeHint: '~570 Ko',
    sourceName: 'MP3Quran.net v3',
    licenseNote: 'Audio public autorisé pour usage personnel et éducatif.',
  },
];

const STARTER_SURAHS = [
  { number: 1, label: 'Al-Fatiha' },
  { number: 112, label: 'Al-Ikhlas' },
  { number: 113, label: 'Al-Falaq' },
  { number: 114, label: 'An-Nas' },
];

const KIND_LABELS: Record<UnifiedDownloadItem['kind'], string> = {
  audio_surah: 'Audio de sourate',
  audio_reciter: 'Récitateur',
  audio_invocation: 'Invocation / Doua',
  quran_edition: 'Édition du Coran',
  surah_text: 'Texte de sourate',
  translation_fr: 'Traduction française',
  other_offline: 'Hors ligne',
};

interface OfflinePlayerState {
  itemId: string;
  title: string;
  reciterName?: string;
  objectUrls: string[];
  segmentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
}

export const DownloadsPage: React.FC = () => {
  const {
    user,
    invocations,
    navigate,
    showToast,
    refreshCachedSurahs,
    refreshOfflineAudio,
    refreshOfflineEditions,
  } = useApp();
  const isOnline = useOnlineStatus();
  const activeOwnerId = useMemo(() => resolveOwnerId(user?.uid), [user?.uid]);

  const [activeTab, setActiveTab] = useState<DownloadTabId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const [audioList, setAudioList] = useState<OfflineAudioMeta[]>([]);
  const [invocationAudioList, setInvocationAudioList] = useState<OfflineInvocationAudioMeta[]>([]);
  const [editionList, setEditionList] = useState<OfflineEditionMeta[]>([]);
  const [cachedSurahs, setCachedSurahs] = useState<CachedSurah[]>([]);
  const [tasks, setTasks] = useState<ActiveDownloadTask[]>([]);
  const [storageEst, setStorageEst] = useState<BrowserStorageEstimate>({
    usageBytes: null,
    quotaBytes: null,
    persisted: null,
  });

  const [pendingDelete, setPendingDelete] = useState<UnifiedDownloadItem | null>(null);
  const [player, setPlayer] = useState<OfflinePlayerState | null>(null);
  const playerAudioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const revokePlayerUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }
    objectUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      playerAudioRef.current?.pause();
      revokePlayerUrls();
    };
  }, [revokePlayerUrls]);

  const loadAllInventory = useCallback(async () => {
    setLoading(true);
    try {
      const [aud, inv, ed, surahs, paused, est] = await Promise.all([
        listOfflineAudioMeta(),
        listOfflineInvocationAudioMeta(),
        listOfflineEditionMeta(),
        listAllCachedSurahs(),
        downloadManager.restorePausedTasks(activeOwnerId),
        getBrowserStorageEstimate(),
      ]);
      setAudioList(aud);
      setInvocationAudioList(inv);
      setEditionList(ed);
      setCachedSurahs(surahs);
      setTasks((prev) => {
        const active = prev.filter((t) => t.ownerId === activeOwnerId && t.status === 'downloading');
        const activeIds = new Set(active.map((t) => t.id));
        const restored = paused.filter((p) => !activeIds.has(p.id));
        return [...active, ...restored];
      });
      setStorageEst(est);
    } finally {
      setLoading(false);
    }
  }, [activeOwnerId]);

  useEffect(() => {
    void loadAllInventory();
  }, [loadAllInventory]);

  // Subscribe to live streaming progress events from DownloadManager
  useEffect(() => {
    return downloadManager.subscribe((task) => {
      if (task.ownerId !== activeOwnerId) return;
      setTasks((prev) => {
        const next = prev.filter((t) => t.id !== task.id);
        if (task.status === 'completed' || task.status === 'cancelled') {
          return next;
        }
        return [task, ...next];
      });
      if (task.status === 'completed') {
        void loadAllInventory();
        void refreshCachedSurahs();
        void refreshOfflineAudio();
        void refreshOfflineEditions();
      }
    });
  }, [activeOwnerId, loadAllInventory, refreshCachedSurahs, refreshOfflineAudio, refreshOfflineEditions]);

  // Build strictly owner-isolated unified list & storage breakdown
  const allOwnerItems = useMemo(
    () =>
      buildUnifiedDownloadList({
        activeOwnerId,
        audioList,
        invocationAudioList,
        editionList,
        cachedSurahs,
      }),
    [activeOwnerId, audioList, invocationAudioList, editionList, cachedSurahs],
  );

  const breakdown = useMemo(() => computeStorageBreakdown(allOwnerItems), [allOwnerItems]);

  const filteredItems = useMemo(
    () => filterDownloadItems(allOwnerItems, activeTab, searchQuery),
    [allOwnerItems, activeTab, searchQuery],
  );

  const filteredTasks = useMemo(
    () => filterActiveTasks(tasks, activeTab, searchQuery),
    [tasks, activeTab, searchQuery],
  );

  const starterInvocation = useMemo(
    () => invocations.find((inv) => inv.kind === 'doua' && Boolean(inv.quranRef)) ?? invocations[0] ?? null,
    [invocations],
  );

  const isAudioDownloaded = (item: StarterAudioItem) =>
    allOwnerItems.some(
      (i) =>
        i.kind === 'audio_surah' &&
        i.surahNumber === item.surahNumber &&
        i.offlineKey.endsWith(`${item.mushafId}_${item.surahNumber}`),
    );

  const isSurahTextDownloaded = (surahNum: number) =>
    allOwnerItems.some((i) => i.kind === 'surah_text' && i.surahNumber === surahNum);

  const handleStartStarterAudio = async (item: StarterAudioItem) => {
    setActionError(null);
    if (!isOnline) {
      setActionError('Connexion Internet requise pour télécharger un nouveau fichier audio.');
      return;
    }
    const spec: AudioSurahDownloadSpec = {
      taskId: item.taskId,
      ownerId: activeOwnerId,
      reciterId: item.reciterId,
      reciterName: item.reciterName,
      mushafId: item.mushafId,
      mushafLabel: item.mushafLabel,
      riwayaLabel: item.riwayaLabel,
      surahNumber: item.surahNumber,
      surahName: item.surahName,
      surahArabicName: item.surahArabicName,
      url: item.url,
      sourceName: item.sourceName,
      licenseNote: item.licenseNote,
    };
    try {
      const saved = await downloadManager.startOrResumeAudioSurah(spec);
      if (saved) {
        showToast(`« ${item.surahName} » (${item.reciterName}) enregistré hors ligne.`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec du téléchargement audio.');
    }
  };

  const handleResumeTask = async (task: ActiveDownloadTask) => {
    const starter = VERIFIED_STARTER_AUDIOS.find((s) => s.taskId === task.id);
    if (starter) {
      await handleStartStarterAudio(starter);
      return;
    }
    if (!task.sourceUrl) {
      setActionError('Impossible de reprendre ce téléchargement : source manquante.');
      return;
    }
    // Generic resume via starter metadata isn't available outside known spec; clear error cleanly
    setActionError('Relancez le téléchargement depuis la fiche du récitateur pour reprendre ce transfert.');
  };

  const handleDownloadSurahText = async (surahNumber: number, label: string) => {
    setActionError(null);
    if (!isOnline) {
      setActionError('Connexion Internet requise pour télécharger le texte et la traduction française.');
      return;
    }
    try {
      await downloadManager.downloadSurahText({
        ownerId: activeOwnerId,
        surahNumber,
        surahLabel: label,
      });
      showToast(`Sourate ${surahNumber} (${label}) enregistrée hors ligne.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec du téléchargement.');
    }
  };

  const handleDownloadStarterInvocation = async () => {
    if (!starterInvocation) return;
    setActionError(null);
    if (!isOnline) {
      setActionError('Connexion Internet requise pour télécharger cette invocation audio.');
      return;
    }
    const reciter = resolvePreferredReciterForInvocation(starterInvocation.id, 'ar.alafasy');
    if (!reciter) {
      setActionError('Aucun récitateur vérifié disponible pour cette invocation.');
      return;
    }
    const resolved = buildInvocationAudioSegments(starterInvocation.id, reciter.id);
    if (!resolved) {
      setActionError('Source audio non disponible pour cette invocation.');
      return;
    }
    try {
      const saved = await downloadManager.downloadInvocationAudio({
        ownerId: activeOwnerId,
        invocationTitle: starterInvocation.title,
        resolved,
      });
      if (saved) {
        showToast(`Invocation « ${starterInvocation.title} » enregistrée hors ligne.`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec du téléchargement audio.');
    }
  };

  const handleRequestPersist = async () => {
    const granted = await requestPersistentStorage();
    const est = await getBrowserStorageEstimate();
    setStorageEst(est);
    if (granted) {
      showToast('Stockage persistant activé sur cet appareil.');
    } else {
      showToast('Le navigateur conserve la gestion standard du stockage local.');
    }
  };

  // Real offline playback from IndexedDB Blobs (works with zero network!)
  const handlePlayOfflineItem = async (item: UnifiedDownloadItem) => {
    setActionError(null);
    if (item.kind === 'surah_text' && item.surahNumber) {
      navigate('quran', { surahNumber: item.surahNumber });
      return;
    }
    if ((item.kind === 'quran_edition' || item.kind === 'translation_fr') && item.editionId) {
      navigate('library', {
        libraryRequest: {
          editionId: item.editionId,
          surahNumber: item.surahNumber,
          viewMode: 'surah',
          openReader: true,
        },
      });
      return;
    }

    if (item.kind === 'audio_surah') {
      const entry = await getOfflineAudioBlob(item.offlineKey);
      if (!entry?.blob) {
        setActionError('Fichier audio introuvable dans le stockage local IndexedDB.');
        return;
      }
      revokePlayerUrls();
      const url = URL.createObjectURL(entry.blob);
      objectUrlsRef.current = [url];
      setPlayer({
        itemId: item.id,
        title: item.title,
        reciterName: item.reciterName,
        objectUrls: [url],
        segmentIndex: 0,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
        error: null,
      });
      return;
    }

    if (item.kind === 'audio_invocation') {
      const entry = await getOfflineInvocationAudio(item.offlineKey);
      if (!entry?.blobs?.length) {
        setActionError('Audio d’invocation introuvable dans le stockage local IndexedDB.');
        return;
      }
      revokePlayerUrls();
      const urls = entry.blobs.map((b) => URL.createObjectURL(b));
      objectUrlsRef.current = urls;
      setPlayer({
        itemId: item.id,
        title: item.title,
        reciterName: item.reciterName,
        objectUrls: urls,
        segmentIndex: 0,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
        error: null,
      });
    }
  };

  // Wire <audio> playback whenever player track/segment changes
  useEffect(() => {
    const el = playerAudioRef.current;
    if (!el || !player) return;
    const src = player.objectUrls[player.segmentIndex];
    if (!src) return;
    if (el.src !== src) {
      el.src = src;
      el.load();
    }
    if (player.isPlaying) {
      void el.play().catch(() => {
        setPlayer((p) =>
          p
            ? {
                ...p,
                isPlaying: false,
                error: 'Appuyez sur Lecture pour démarrer la lecture audio locale.',
              }
            : null,
        );
      });
    } else {
      el.pause();
    }
  }, [player?.itemId, player?.segmentIndex, player?.isPlaying, player?.objectUrls]);

  const stopPlayer = () => {
    playerAudioRef.current?.pause();
    revokePlayerUrls();
    setPlayer(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    if (player?.itemId === target.id) {
      stopPlayer();
    }
    try {
      if (target.kind === 'audio_surah') {
        await deleteOfflineAudio(target.offlineKey);
        await refreshOfflineAudio();
      } else if (target.kind === 'audio_invocation') {
        await deleteOfflineInvocationAudio(target.offlineKey);
      } else if (target.kind === 'quran_edition' || target.kind === 'translation_fr') {
        await deleteOfflineEdition(target.offlineKey);
        await refreshOfflineEditions();
      } else if (target.kind === 'surah_text' && target.surahNumber) {
        await deleteCachedSurah(target.surahNumber);
        await refreshCachedSurahs();
      }
      await loadAllInventory();
      showToast(`« ${target.title} » supprimé du stockage local.`);
    } catch {
      setActionError('Impossible de supprimer ce fichier pour le moment.');
    }
  };

  const tabCount = (tabId: DownloadTabId): number => {
    if (tabId === 'all') return allOwnerItems.length;
    return filterDownloadItems(allOwnerItems, tabId, '').length;
  };

  return (
    <div
      className="min-h-screen bg-[#000000] text-[#FFFFFF] pb-28"
      data-testid="downloads-page"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Header */}
        <header className="border-b border-[#333333] pb-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium tracking-[0.18em] uppercase text-[#E50914]">
              Espace hors connexion · IndexedDB privé
            </p>
            <span className="text-xs text-[#A3A3A3] inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              {user
                ? `Espace isolé : ${user.email ?? 'Compte connecté'}`
                : 'Espace local invité (isolé des comptes connectés)'}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-white">
            Téléchargements
          </h1>
          <p className="text-sm sm:text-base text-[#A3A3A3] max-w-3xl">
            Centralisez, contrôlez et lisez hors connexion vos audios de sourates, textes,
            traductions françaises et invocations. Un contenu n’apparaît ici que lorsque ses
            données sont réellement enregistrées sur votre appareil.
          </p>
        </header>

        {/* Storage KPI Strip */}
        <section
          aria-label="Espace de stockage utilisé"
          className="grid grid-cols-2 lg:grid-cols-4 bg-[#121212] border border-[#333333] divide-y lg:divide-y-0 lg:divide-x divide-[#232323]"
        >
          <div className="p-4 sm:p-5">
            <p className="text-xs text-[#9A9A9A] inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              <span>Espace téléchargé</span>
            </p>
            <p
              className="mt-1.5 font-sans text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums whitespace-nowrap text-white"
              data-testid="downloads-total-bytes"
            >
              {formatBytes(breakdown.totalBytes)}
            </p>
            <p className="text-[11px] text-[#737373] mt-0.5 tabular-nums">
              {breakdown.itemCount} fichier{breakdown.itemCount > 1 ? 's' : ''} vérifié
              {breakdown.itemCount > 1 ? 's' : ''}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs text-[#9A9A9A]">Audios &amp; Invocations</p>
            <p className="mt-1.5 font-sans text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums whitespace-nowrap text-white">
              {formatBytes(breakdown.audioBytes + breakdown.invocationBytes)}
            </p>
            <p className="text-[11px] text-[#737373] mt-0.5">
              Récitations &amp; douas hors ligne
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs text-[#9A9A9A]">Coran &amp; Traductions</p>
            <p className="mt-1.5 font-sans text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums whitespace-nowrap text-white">
              {formatBytes(breakdown.quranBytes + breakdown.surahBytes + breakdown.translationBytes)}
            </p>
            <p className="text-[11px] text-[#737373] mt-0.5">
              Textes arabes &amp; français
            </p>
          </div>

          <div className="p-4 sm:p-5 flex flex-col justify-between gap-2">
            <div>
              <p className="text-xs text-[#9A9A9A]">Quota navigateur</p>
              <p className="mt-1 font-sans text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap text-white">
                {storageEst.quotaBytes !== null
                  ? `${formatBytes(storageEst.usageBytes ?? 0)} / ${formatBytes(storageEst.quotaBytes)}`
                  : 'Non communiqué'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestPersist()}
              className="min-h-[34px] px-2.5 bg-[#232323] border border-[#333333] hover:border-[#E50914] text-[11px] text-white cursor-pointer self-start whitespace-nowrap"
            >
              {storageEst.persisted ? 'Stockage protégé ✓' : 'Protéger le stockage'}
            </button>
          </div>
        </section>

        {/* Connectivity / Error Alerts */}
        {!isOnline && (
          <div
            role="status"
            className="p-3.5 bg-[#232323] border border-[#333333] text-sm text-[#E5E5E5] flex items-start gap-2.5"
          >
            <WifiOff className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Mode hors connexion actif — tous vos fichiers enregistrés ci-dessous restent lisibles
              sans Internet.
            </span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="p-3.5 bg-[#1A0D0E] border border-[#E50914]/70 text-sm text-white flex items-start justify-between gap-3"
          >
            <span className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{actionError}</span>
            </span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Fermer le message d’erreur"
              className="text-[#A3A3A3] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Built-in Offline Audio Player (strictly reads real Blob URLs from IndexedDB) */}
        {player && (
          <section
            aria-label="Lecteur audio hors connexion"
            data-testid="offline-audio-player"
            className="bg-[#121212] border border-[#E50914] p-4 sm:p-5 space-y-3"
          >
            <audio
              ref={playerAudioRef}
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                setPlayer((p) => (p ? { ...p, currentTime: el.currentTime } : null));
              }}
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                setPlayer((p) =>
                  p ? { ...p, duration: Number.isFinite(el.duration) ? el.duration : 0 } : null,
                );
              }}
              onEnded={() => {
                setPlayer((p) => {
                  if (!p) return null;
                  if (p.segmentIndex + 1 < p.objectUrls.length) {
                    return { ...p, segmentIndex: p.segmentIndex + 1, currentTime: 0 };
                  }
                  return { ...p, isPlaying: false, currentTime: 0 };
                });
              }}
              onError={() => {
                setPlayer((p) =>
                  p ? { ...p, isPlaying: false, error: 'Erreur de lecture du fichier local.' } : null,
                );
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-[#E50914] font-medium">
                  Lecture locale hors connexion (IndexedDB)
                </p>
                <h2 className="font-sans text-base sm:text-lg font-semibold text-white truncate">
                  {player.title}
                </h2>
                {player.reciterName && (
                  <p className="text-xs text-[#A3A3A3] truncate">{player.reciterName}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setPlayer((p) => (p ? { ...p, isPlaying: !p.isPlaying, error: null } : null))
                  }
                  className="min-h-[42px] px-4 bg-[#E50914] hover:bg-[#F6121D] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {player.isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Lire</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={stopPlayer}
                  aria-label="Arrêter la lecture hors connexion"
                  className="min-w-[42px] min-h-[42px] bg-[#232323] border border-[#333333] hover:border-[#737373] text-white flex items-center justify-center cursor-pointer"
                >
                  <Square className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <input
                type="range"
                aria-label="Progression de la lecture locale"
                min={0}
                max={player.duration > 0 ? player.duration : 100}
                value={player.currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (playerAudioRef.current) playerAudioRef.current.currentTime = val;
                  setPlayer((p) => (p ? { ...p, currentTime: val } : null));
                }}
                className="w-full accent-[#E50914] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#9A9A9A]">
                <span>{formatTimeMMSS(player.currentTime)}</span>
                <span>
                  {player.objectUrls.length > 1
                    ? `Segment ${player.segmentIndex + 1}/${player.objectUrls.length} · `
                    : ''}
                  {formatTimeMMSS(player.duration)}
                </span>
              </div>
            </div>

            {player.error && <p className="text-xs text-[#E50914]">{player.error}</p>}
          </section>
        )}

        {/* Active / Paused / Failed Transfers */}
        {filteredTasks.length > 0 && (
          <section aria-label="Téléchargements en cours" className="space-y-3">
            <h2 className="font-sans text-lg font-semibold text-white">
              Transferts en cours ({filteredTasks.length})
            </h2>
            <div className="space-y-2.5">
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-[#121212] border border-[#333333] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{task.title}</p>
                      <p className="text-xs text-[#A3A3A3] truncate">
                        {task.reciterName ? `${task.reciterName} · ` : ''}
                        {task.status === 'downloading'
                          ? 'Téléchargement en cours…'
                          : task.status === 'paused'
                            ? 'En pause (fragments conservés localement)'
                            : task.status === 'error'
                              ? task.error ?? 'Échec du téléchargement'
                              : 'En attente'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {task.status === 'downloading' && task.supportsResume && (
                        <button
                          type="button"
                          onClick={() => downloadManager.pause(activeOwnerId, task.id)}
                          className="min-h-[38px] px-3 bg-[#232323] border border-[#333333] hover:border-white text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </button>
                      )}
                      {(task.status === 'paused' || task.status === 'error') && (
                        <button
                          type="button"
                          onClick={() => void handleResumeTask(task)}
                          className="min-h-[38px] px-3 bg-[#E50914] hover:bg-[#F6121D] text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{task.status === 'paused' ? 'Reprendre' : 'Réessayer'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void downloadManager.cancel(activeOwnerId, task.id)}
                        className="min-h-[38px] px-3 bg-[#1A1A1A] border border-[#333333] hover:border-[#E50914] text-xs text-[#D4D4D4] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Annuler</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 w-full bg-[#232323] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          task.status === 'error' ? 'bg-[#7F1D1D]' : 'bg-[#E50914]'
                        }`}
                        style={{ width: `${task.percent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#9A9A9A]">
                      <span>
                        {formatBytes(task.loadedBytes)}
                        {task.totalBytes ? ` / ${formatBytes(task.totalBytes)}` : ''}
                      </span>
                      <span>{task.percent} %</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Search + 6 Required Tabs */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un téléchargement (sourate, récitateur, invocation…)"
                aria-label="Rechercher dans les téléchargements"
                className="w-full min-h-[44px] pl-10 pr-4 bg-[#121212] border border-[#333333] text-sm text-white placeholder:text-[#737373] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadAllInventory()}
              className="min-h-[44px] px-4 bg-[#232323] border border-[#333333] hover:border-[#737373] text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Actualiser</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Catégories de téléchargements"
            className="flex flex-wrap gap-1.5 border-b border-[#333333] pb-3"
          >
            {DOWNLOAD_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-3.5 text-xs sm:text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#121212] border-[#333333] text-[#D4D4D4] hover:border-[#737373] hover:text-white'
                  }`}
                >
                  {tab.label} ({tabCount(tab.id)})
                </button>
              );
            })}
          </div>
        </section>

        {/* Downloaded Items Cards */}
        <section aria-label="Contenus enregistrés hors connexion" className="space-y-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#A3A3A3] border border-[#232323] bg-[#0A0A0A] inline-flex w-full items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#E50914]" />
              <span>Lecture du stockage local…</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 px-6 text-center border border-[#333333] bg-[#0A0A0A] space-y-3">
              <p className="text-sm text-[#D4D4D4]">
                {searchQuery.trim()
                  ? 'Aucun téléchargement ne correspond à votre recherche.'
                  : 'Aucun contenu enregistré dans cette catégorie pour cet utilisateur.'}
              </p>
              <p className="text-xs text-[#8C8C8C]">
                Utilisez la section « Contenus disponibles à télécharger » ci-dessous, ou ouvrez les
                rubriques Coran, Récitateurs, Bibliothèque et Invocations.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => (
                <article
                  key={item.id}
                  data-testid="download-item-card"
                  className="bg-[#232323] border border-[#333333] p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-[#E50914]">
                        {KIND_LABELS[item.kind]}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#D4D4D4] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                        <span>100 %</span>
                      </span>
                    </div>

                    <h3 className="font-sans text-base font-semibold text-white leading-snug">
                      {item.title}
                    </h3>

                    {item.reciterName && (
                      <p className="text-xs text-[#E5E5E5]">{item.reciterName}</p>
                    )}

                    <p className="text-xs text-[#A3A3A3]">{item.subtitle}</p>

                    {/* Progress bar (100% only when truly stored on device) */}
                    <div className="space-y-1 pt-1">
                      <div className="h-1.5 w-full bg-[#0A0A0A]">
                        <div className="h-full w-full bg-[#E50914]" />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#9A9A9A]">
                        <span>{formatBytes(item.sizeBytes)}</span>
                        <span>{item.sourceName}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#333333]">
                    <button
                      type="button"
                      onClick={() => void handlePlayOfflineItem(item)}
                      className="flex-1 min-h-[42px] px-4 bg-[#E50914] hover:bg-[#F6121D] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Lire</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(item)}
                      aria-label={`Supprimer ${item.title}`}
                      className="min-h-[42px] px-3.5 bg-[#121212] border border-[#333333] hover:border-[#E50914] text-sm text-[#E5E5E5] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Available Real Content to Download Directly Here */}
        <section
          aria-label="Contenus disponibles à télécharger"
          className="bg-[#121212] border border-[#333333] p-5 sm:p-6 space-y-6"
        >
          <div className="space-y-1">
            <h2 className="font-sans text-xl font-semibold text-white inline-flex items-center gap-2">
              <Download className="w-5 h-5 text-[#E50914]" aria-hidden="true" />
              <span>Télécharger maintenant (sources officielles vérifiées)</span>
            </h2>
            <p className="text-xs text-[#A3A3A3]">
              Fichiers MP3 avec prise en charge Pause / Reprendre (MP3Quran.net v3), textes &amp;
              traductions françaises (Al-Quran Cloud), et invocations authentiques.
            </p>
          </div>

          {/* Starter Real MP3 Audios */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-[#9A9A9A] inline-flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              <span>Récitations audio MP3 (Pause &amp; Reprendre pris en charge)</span>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {VERIFIED_STARTER_AUDIOS.map((item) => {
                const downloaded = isAudioDownloaded(item);
                const activeTask = tasks.find((t) => t.id === item.taskId);
                return (
                  <div
                    key={item.taskId}
                    className="bg-[#232323] border border-[#333333] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        {item.surahNumber}. {item.surahName}
                      </p>
                      <p className="text-xs text-[#D4D4D4]">{item.reciterName}</p>
                      <p className="text-[11px] font-mono tabular-nums text-[#9A9A9A]">
                        {item.riwayaLabel} · {item.sizeHint}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={downloaded || activeTask?.status === 'downloading'}
                      onClick={() => void handleStartStarterAudio(item)}
                      className={`min-h-[40px] px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                        downloaded
                          ? 'bg-[#121212] border border-[#333333] text-white'
                          : 'bg-[#E50914] hover:bg-[#F6121D] text-white'
                      }`}
                    >
                      {downloaded ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Déjà téléchargé</span>
                        </>
                      ) : activeTask?.status === 'downloading' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{activeTask.percent} %</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Télécharger MP3</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Starter Surahs (Arabic + French translation) */}
          <div className="space-y-2.5 pt-2 border-t border-[#232323]">
            <p className="text-xs font-medium uppercase tracking-wider text-[#9A9A9A] inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              <span>Sourates &amp; Traduction française (Hamidullah)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTER_SURAHS.map((s) => {
                const downloaded = isSurahTextDownloaded(s.number);
                return (
                  <button
                    key={s.number}
                    type="button"
                    disabled={downloaded}
                    onClick={() => void handleDownloadSurahText(s.number, s.label)}
                    className={`min-h-[40px] px-3.5 border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                      downloaded
                        ? 'bg-[#232323] border-[#333333] text-white'
                        : 'bg-[#0A0A0A] border-[#333333] hover:border-[#E50914] text-white'
                    }`}
                  >
                    {downloaded ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#E50914]" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[#E50914]" />
                    )}
                    <span>
                      {s.number}. {s.label}
                    </span>
                  </button>
                );
              })}
              {starterInvocation && (
                <button
                  type="button"
                  onClick={() => void handleDownloadStarterInvocation()}
                  className="min-h-[40px] px-3.5 bg-[#0A0A0A] border border-[#333333] hover:border-[#E50914] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#E50914]" />
                  <span>Doua : {starterInvocation.title}</span>
                </button>
              )}
            </div>
          </div>

          {/* Direct Links to Full Catalogs */}
          <div className="flex flex-wrap gap-3 pt-2 border-t border-[#232323] text-xs">
            <button
              type="button"
              onClick={() => navigate('reciters')}
              className="text-[#E5E5E5] hover:text-[#E50914] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Tous les récitateurs (240+)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-[#E5E5E5] hover:text-[#E50914] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Bibliothèque de Corans</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('invocations')}
              className="text-[#E5E5E5] hover:text-[#E50914] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Invocations &amp; Douas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Privacy, Storage & Rights Notice */}
        <p className="text-xs text-[#737373] leading-relaxed border-t border-[#232323] pt-5">
          Stockage et confidentialité : vos fichiers sont conservés en local dans le stockage privé
          de l’application (IndexedDB sur le Web / espace privé PWA sur Android et iPhone), et non
          dans un cache temporaire. Chaque compte utilisateur dispose d’un espace isolé. Les
          récitations et traductions proviennent exclusivement de sources publiques autorisées
          (MP3Quran.net v3, Al-Quran Cloud) pour un usage personnel et éducatif.
        </p>
      </div>

      {/* Delete Confirmation Modal (avoids window.confirm) */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dl-title"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-md bg-[#121212] border border-[#333333] p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-2">
              <h2 id="delete-dl-title" className="font-sans text-lg font-semibold text-white">
                Supprimer ce téléchargement ?
              </h2>
              <p className="text-sm text-[#A3A3A3]">
                <strong className="text-white">{pendingDelete.title}</strong> (
                {formatBytes(pendingDelete.sizeBytes)}) sera retiré définitivement du stockage local
                de cet appareil.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[42px] px-4 bg-[#232323] border border-[#333333] text-sm text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="min-h-[42px] px-4 bg-[#E50914] hover:bg-[#F6121D] text-sm font-medium text-white cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

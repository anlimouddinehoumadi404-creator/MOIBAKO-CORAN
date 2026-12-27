import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  Square,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type {
  InvocationAudioPrefs,
  InvocationCategory,
  InvocationItem,
  OfflineInvocationAudioMeta,
} from '../types';
import { useApp } from '../context/AppContext';
import {
  deleteOfflineInvocationAudio,
  getOfflineInvocationAudio,
  listOfflineInvocationAudioMeta,
  loadDhikrCounts,
  loadInvocationAudioPrefs,
  saveDhikrCounts,
  saveInvocationAudioPrefs,
} from '../lib/offlineStore';
import { downloadInvocationAudioOffline } from '../lib/invocationAudioApi';
import {
  buildInvocationAudioSegments,
  computeMultiSegmentProgress,
  getAvailableRecitersForInvocation,
  getNextInvocationIndex,
  resolvePreferredReciterForInvocation,
} from '../utils/invocationAudio';
import { formatBytes } from '../utils/reciterUtils';
import { InvocationAudioPlayer } from '../components/InvocationAudioPlayer';

type SectionFilter = 'ALL' | 'invocation' | 'doua';

const CATEGORIES: Array<'ALL' | InvocationCategory> = [
  'ALL',
  'Matin',
  'Soir',
  'Prière',
  'Quotidien',
  'Sommeil',
  'Réveil',
  'Repas',
  'Voyage',
  'Protection',
  'Difficultés',
];

function getItemKind(item: InvocationItem): 'invocation' | 'doua' {
  return item.kind === 'doua' ? 'doua' : 'invocation';
}

export const InvocationsPage: React.FC = () => {
  const { invocations, isFavorited, toggleFavorite, showToast, stopAudio } = useApp();
  const [section, setSection] = useState<SectionFilter>('ALL');
  const [category, setCategory] = useState<'ALL' | InvocationCategory>('ALL');
  const [query, setQuery] = useState('');
  const [counts, setCounts] = useState<Record<string, number>>(() => loadDhikrCounts());

  // Persisted audio preferences
  const [audioPrefs, setAudioPrefs] = useState<InvocationAudioPrefs>(() =>
    loadInvocationAudioPrefs(),
  );
  const audioPrefsRef = useRef(audioPrefs);
  audioPrefsRef.current = audioPrefs;

  // Per-invocation explicit reciter override (so selecting Hamad on hybrid Voyage won't overwrite Quranic reciter)
  const [reciterOverrides, setReciterOverrides] = useState<Record<string, string>>({});
  const reciterOverridesRef = useRef(reciterOverrides);
  reciterOverridesRef.current = reciterOverrides;

  // Offline audio inventory
  const [offlineMap, setOfflineMap] = useState<Record<string, OfflineInvocationAudioMeta>>({});
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  // Audio playback state
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playbackStatus, setPlaybackStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isOfflinePlayback, setIsOfflinePlayback] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [segmentCurrentTime, setSegmentCurrentTime] = useState(0);
  const [segmentDuration, setSegmentDuration] = useState(0);
  const [knownDurations, setKnownDurations] = useState<number[]>([]);
  const [isMuted, setIsMuted] = useState(false);

  const playerSectionRef = useRef<HTMLDivElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);
  const attemptRef = useRef(0);
  const activeSegmentsRef = useRef<{ url: string; offlineUrl?: string }[]>([]);
  const activeSegmentIdxRef = useRef(0);
  const activeInvocationIdRef = useRef<string | null>(null);
  const filteredRef = useRef<InvocationItem[]>([]);
  const knownDurationsRef = useRef<number[]>([]);

  const published = useMemo(
    () => invocations.filter((i) => i.status === 'published'),
    [invocations],
  );

  const sectionCounts = useMemo(() => {
    let inv = 0;
    let doua = 0;
    for (const item of published) {
      if (getItemKind(item) === 'doua') doua += 1;
      else inv += 1;
    }
    return { all: published.length, invocation: inv, doua };
  }, [published]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return published.filter((item) => {
      if (section !== 'ALL' && getItemKind(item) !== section) return false;
      if (category !== 'ALL' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.french.toLowerCase().includes(q) ||
        (item.meaning ? item.meaning.toLowerCase().includes(q) : false) ||
        item.transliteration.toLowerCase().includes(q) ||
        item.sourceRef.toLowerCase().includes(q) ||
        item.arabic.includes(q)
      );
    });
  }, [published, section, category, query]);

  filteredRef.current = filtered;

  const activeItem = useMemo(() => {
    if (activeId) {
      const inFiltered = filtered.find((i) => i.id === activeId);
      if (inFiltered) return inFiltered;
      if (playbackStatus !== 'idle') {
        const inPublished = published.find((i) => i.id === activeId);
        if (inPublished) return inPublished;
      }
    }
    return filtered[0] ?? published[0] ?? null;
  }, [activeId, filtered, published, playbackStatus]);

  const activeIndexInFiltered = useMemo(() => {
    if (!activeItem) return -1;
    return filtered.findIndex((i) => i.id === activeItem.id);
  }, [activeItem, filtered]);

  const getEffectiveReciterId = useCallback(
    (invocationId: string): string => {
      const override = reciterOverridesRef.current[invocationId];
      if (override) {
        const match = resolvePreferredReciterForInvocation(invocationId, override);
        if (match) return match.id;
      }
      const pref = audioPrefsRef.current.preferredReciterId;
      return resolvePreferredReciterForInvocation(invocationId, pref)?.id ?? '';
    },
    [],
  );

  const activeAvailableReciters = useMemo(
    () => (activeItem ? getAvailableRecitersForInvocation(activeItem.id) : []),
    [activeItem],
  );

  const activeSelectedReciterId = useMemo(() => {
    if (!activeItem) return '';
    const override = reciterOverrides[activeItem.id];
    const target = override ?? audioPrefs.preferredReciterId;
    return resolvePreferredReciterForInvocation(activeItem.id, target)?.id ?? '';
  }, [activeItem, reciterOverrides, audioPrefs.preferredReciterId]);

  const activeResolved = useMemo(() => {
    if (!activeItem) return null;
    return buildInvocationAudioSegments(activeItem.id, activeSelectedReciterId || undefined);
  }, [activeItem, activeSelectedReciterId]);

  const activeOfflineMeta = activeResolved ? offlineMap[activeResolved.offlineKey] ?? null : null;

  const revokeObjectUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }, []);

  const refreshOfflineInventory = useCallback(async () => {
    const list = await listOfflineInvocationAudioMeta();
    const map: Record<string, OfflineInvocationAudioMeta> = {};
    for (const meta of list) map[meta.key] = meta;
    setOfflineMap(map);
  }, []);

  useEffect(() => {
    void refreshOfflineInventory();
  }, [refreshOfflineInventory]);

  // Ensure cleanup on unmount so audio stops cleanly when leaving the page
  useEffect(() => {
    return () => {
      ++attemptRef.current;
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = '';
      }
      revokeObjectUrls();
    };
  }, [revokeObjectUrls]);

  // Sync volume/mute & playback rate to the live HTMLAudioElement
  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : audioPrefs.volume;
    el.muted = isMuted;
  }, [audioPrefs.volume, isMuted]);

  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.playbackRate = audioPrefs.playbackRate;
  }, [audioPrefs.playbackRate]);

  const updateAudioPrefs = useCallback((patch: Partial<InvocationAudioPrefs>) => {
    setAudioPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveInvocationAudioPrefs(next);
      return next;
    });
  }, []);

  const ensureAudioEl = useCallback(() => {
    if (!audioElRef.current) {
      audioElRef.current = new Audio();
      audioElRef.current.preload = 'metadata';
    }
    return audioElRef.current;
  }, []);

  const startPlaybackRef = useRef<
    (invocationId: string, reciterId?: string, startSegIdx?: number, scrollToPlayer?: boolean) => Promise<void>
  >(async () => {});

  const loadAndPlaySegment = useCallback(
    (
      attemptId: number,
      invocationId: string,
      segIdx: number,
      seekLocalSeconds = 0,
    ) => {
      const segs = activeSegmentsRef.current;
      const seg = segs[segIdx];
      if (!seg) return;

      const el = ensureAudioEl();
      activeSegmentIdxRef.current = segIdx;
      setSegmentIndex(segIdx);
      setSegmentCurrentTime(seekLocalSeconds);
      setSegmentDuration(knownDurationsRef.current[segIdx] ?? 0);
      setIsLoadingAudio(true);
      setAudioError(null);
      setPlaybackStatus('playing');

      el.pause();
      el.src = seg.offlineUrl ?? seg.url;
      el.volume = isMuted ? 0 : audioPrefsRef.current.volume;
      el.muted = isMuted;
      el.playbackRate = audioPrefsRef.current.playbackRate;

      el.onloadedmetadata = () => {
        if (attemptId !== attemptRef.current) return;
        const d = Number.isFinite(el.duration) ? el.duration : 0;
        setSegmentDuration(d);
        knownDurationsRef.current = knownDurationsRef.current.map((val, i) =>
          i === segIdx ? d : val,
        );
        setKnownDurations([...knownDurationsRef.current]);
        if (seekLocalSeconds > 0 && d > 0 && seekLocalSeconds < d) {
          el.currentTime = seekLocalSeconds;
        }
      };

      el.ontimeupdate = () => {
        if (attemptId !== attemptRef.current) return;
        setSegmentCurrentTime(el.currentTime || 0);
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setSegmentDuration(el.duration);
        }
      };

      el.oncanplay = () => {
        if (attemptId !== attemptRef.current) return;
        setIsLoadingAudio(false);
      };

      el.onended = () => {
        if (attemptId !== attemptRef.current) return;
        // Multi-segment advance first (e.g. Quran 43:13 -> 43:14)
        if (segIdx + 1 < activeSegmentsRef.current.length) {
          loadAndPlaySegment(attemptId, invocationId, segIdx + 1, 0);
          return;
        }
        // Single invocation loop
        if (audioPrefsRef.current.repeatOne) {
          loadAndPlaySegment(attemptId, invocationId, 0, 0);
          return;
        }
        // Autoplay next in filtered queue
        if (audioPrefsRef.current.autoPlay) {
          const list = filteredRef.current;
          const curIdx = list.findIndex((i) => i.id === invocationId);
          const nextIdx = getNextInvocationIndex(curIdx, list.length, 1, false);
          if (nextIdx >= 0 && list[nextIdx]) {
            void startPlaybackRef.current(list[nextIdx].id, undefined, 0, false);
            return;
          }
        }
        // Finished cleanly
        setPlaybackStatus('idle');
        setIsLoadingAudio(false);
        setSegmentIndex(0);
        setSegmentCurrentTime(0);
      };

      el.onerror = () => {
        if (attemptId !== attemptRef.current) return;
        setPlaybackStatus('idle');
        setIsLoadingAudio(false);
        setAudioError(
          seg.offlineUrl
            ? 'Le fichier hors ligne est illisible. Supprimez-le puis retéléchargez-le.'
            : 'Audio indisponible pour le moment. Vérifiez votre connexion internet et réessayez.',
        );
      };

      void el.play().catch((err: unknown) => {
        if (attemptId !== attemptRef.current) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'AbortError') return;
        if (name === 'NotAllowedError') {
          setPlaybackStatus('paused');
          setIsLoadingAudio(false);
          setAudioError('Lecture bloquée par le navigateur. Appuyez sur Reprendre.');
          return;
        }
        setPlaybackStatus('idle');
        setIsLoadingAudio(false);
        setAudioError('Impossible de lancer la lecture audio. Vérifiez votre connexion.');
      });
    },
    [ensureAudioEl, isMuted],
  );

  const startPlayback = useCallback(
    async (
      invocationId: string,
      explicitReciterId?: string,
      startSegIdx = 0,
      scrollToPlayer = false,
    ) => {
      const targetReciter = explicitReciterId ?? getEffectiveReciterId(invocationId);
      const resolved = buildInvocationAudioSegments(invocationId, targetReciter || undefined);
      if (!resolved) {
        setAudioError('Aucun enregistrement audio vérifié n’est disponible pour cette invocation.');
        return;
      }

      // Stop global Quran player so two audios never overlap
      stopAudio();

      const attemptId = ++attemptRef.current;
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      revokeObjectUrls();

      setActiveId(invocationId);
      activeInvocationIdRef.current = invocationId;
      setAudioError(null);
      setIsLoadingAudio(true);
      setPlaybackStatus('playing');
      setSegmentIndex(startSegIdx);
      setSegmentCurrentTime(0);
      setSegmentDuration(0);
      knownDurationsRef.current = new Array(resolved.segments.length).fill(0);
      setKnownDurations([...knownDurationsRef.current]);

      if (scrollToPlayer && playerSectionRef.current) {
        const rect = playerSectionRef.current.getBoundingClientRect();
        if (rect.top < 0 || rect.top > window.innerHeight * 0.55) {
          playerSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }

      // Check IndexedDB for real offline Blobs first
      const offlineEntry = await getOfflineInvocationAudio(resolved.offlineKey);
      if (attemptId !== attemptRef.current) return;

      let offlineUsed = false;
      const preparedSegments = resolved.segments.map((seg, idx) => {
        const blob = offlineEntry?.blobs?.[idx];
        if (blob) {
          offlineUsed = true;
          const url = URL.createObjectURL(blob);
          objectUrlsRef.current.push(url);
          return { url: seg.url, offlineUrl: url };
        }
        return { url: seg.url };
      });

      setIsOfflinePlayback(offlineUsed);
      activeSegmentsRef.current = preparedSegments;
      loadAndPlaySegment(attemptId, invocationId, startSegIdx, 0);
    },
    [getEffectiveReciterId, loadAndPlaySegment, revokeObjectUrls, stopAudio],
  );

  startPlaybackRef.current = startPlayback;

  const handlePause = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    setPlaybackStatus('paused');
    setIsLoadingAudio(false);
  }, []);

  const handleResume = useCallback(() => {
    const el = audioElRef.current;
    if (!activeItem) return;
    stopAudio();
    if (el && el.src && activeInvocationIdRef.current === activeItem.id) {
      setAudioError(null);
      setPlaybackStatus('playing');
      void el
        .play()
        .then(() => {
          setPlaybackStatus('playing');
          setIsLoadingAudio(false);
        })
        .catch(() => {
          void startPlayback(activeItem.id, activeSelectedReciterId, activeSegmentIdxRef.current, false);
        });
    } else {
      void startPlayback(activeItem.id, activeSelectedReciterId, 0, false);
    }
  }, [activeItem, activeSelectedReciterId, startPlayback, stopAudio]);

  const handleStop = useCallback(() => {
    ++attemptRef.current;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    revokeObjectUrls();
    setPlaybackStatus('idle');
    setIsLoadingAudio(false);
    setAudioError(null);
    setSegmentIndex(0);
    setSegmentCurrentTime(0);
  }, [revokeObjectUrls]);

  const handleSeek = useCallback(
    (targetGlobalSeconds: number) => {
      if (!activeResolved || !activeItem) return;
      const totalSegs = activeResolved.segments.length;
      if (totalSegs <= 1) {
        const el = audioElRef.current;
        if (el && Number.isFinite(el.duration) && el.duration > 0) {
          const clamped = Math.max(0, Math.min(el.duration, targetGlobalSeconds));
          el.currentTime = clamped;
          setSegmentCurrentTime(clamped);
        }
        return;
      }
      // Map global time onto the right segment
      let acc = 0;
      for (let i = 0; i < totalSegs; i += 1) {
        const d = knownDurationsRef.current[i] ?? 0;
        if (d > 0 && targetGlobalSeconds <= acc + d) {
          const local = Math.max(0, targetGlobalSeconds - acc);
          if (i === activeSegmentIdxRef.current && audioElRef.current) {
            audioElRef.current.currentTime = local;
            setSegmentCurrentTime(local);
          } else {
            loadAndPlaySegment(attemptRef.current, activeItem.id, i, local);
          }
          return;
        }
        acc += d;
      }
    },
    [activeItem, activeResolved, loadAndPlaySegment],
  );

  const handleSelectReciter = useCallback(
    (nextReciterId: string) => {
      if (!activeItem) return;
      const specAvailable = getAvailableRecitersForInvocation(activeItem.id);
      const chosen = specAvailable.find((r) => r.id === nextReciterId);
      if (!chosen) return;

      if (chosen.provider === 'everyayah') {
        updateAudioPrefs({ preferredReciterId: chosen.id });
        setReciterOverrides((prev) => {
          if (!(activeItem.id in prev)) return prev;
          const next = { ...prev };
          delete next[activeItem.id];
          return next;
        });
      } else {
        setReciterOverrides((prev) => ({ ...prev, [activeItem.id]: chosen.id }));
      }

      if (playbackStatus === 'playing' || playbackStatus === 'paused') {
        void startPlayback(activeItem.id, chosen.id, 0, false);
      } else {
        setActiveId(activeItem.id);
        setAudioError(null);
      }
    },
    [activeItem, playbackStatus, startPlayback, updateAudioPrefs],
  );

  const handlePrev = useCallback(() => {
    const idx = getNextInvocationIndex(activeIndexInFiltered, filtered.length, -1, false);
    if (idx < 0 || !filtered[idx]) return;
    void startPlayback(filtered[idx].id, undefined, 0, false);
  }, [activeIndexInFiltered, filtered, startPlayback]);

  const handleNext = useCallback(() => {
    const idx = getNextInvocationIndex(activeIndexInFiltered, filtered.length, 1, false);
    if (idx < 0 || !filtered[idx]) return;
    void startPlayback(filtered[idx].id, undefined, 0, false);
  }, [activeIndexInFiltered, filtered, startPlayback]);

  const handleDownloadForItem = useCallback(
    async (item: InvocationItem, reciterId?: string) => {
      const targetReciter = reciterId ?? getEffectiveReciterId(item.id);
      const resolved = buildInvocationAudioSegments(item.id, targetReciter || undefined);
      if (!resolved) {
        showToast('Audio non disponible pour le téléchargement.');
        return;
      }
      setDownloadingKey(resolved.offlineKey);
      try {
        const meta = await downloadInvocationAudioOffline(item.title, resolved);
        await refreshOfflineInventory();
        showToast(`Audio téléchargé hors ligne (${formatBytes(meta.sizeBytes)}).`);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Échec du téléchargement audio hors connexion.',
        );
      } finally {
        setDownloadingKey(null);
      }
    },
    [getEffectiveReciterId, refreshOfflineInventory, showToast],
  );

  const handleRemoveOfflineKey = useCallback(
    async (key: string) => {
      await deleteOfflineInvocationAudio(key);
      await refreshOfflineInventory();
      showToast('Audio hors ligne supprimé.');
    },
    [refreshOfflineInventory, showToast],
  );

  const handlePlayContinuous = () => {
    if (filtered.length === 0) return;
    updateAudioPrefs({ autoPlay: true });
    void startPlayback(filtered[0].id, undefined, 0, true);
  };

  // Dhikr counter + copy handlers (existing features preserved verbatim)
  const increment = (id: string) => {
    setCounts((prev) => {
      const next = { ...prev, [id]: (prev[id] ?? 0) + 1 };
      saveDhikrCounts(next);
      return next;
    });
  };

  const resetCount = (id: string) => {
    setCounts((prev) => {
      const next = { ...prev, [id]: 0 };
      saveDhikrCounts(next);
      return next;
    });
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Invocation copiée.');
    } catch {
      showToast('Copie impossible sur ce navigateur.');
    }
  };

  const handleShare = async (item: InvocationItem) => {
    const shareText = `${item.title}\n\n${item.arabic}\n\n${item.transliteration}\n\n« ${item.french} »${
      item.meaning ? `\n\nSens : ${item.meaning}` : ''
    }\n(${item.sourceRef})`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: item.title, text: shareText });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Invocation prête à partager (copiée).');
    } catch {
      showToast('Partage indisponible sur ce navigateur.');
    }
  };

  const progress = computeMultiSegmentProgress(
    segmentIndex,
    segmentCurrentTime,
    segmentDuration,
    knownDurations,
    activeResolved?.segments.length ?? 1,
  );

  const offlineCount = Object.keys(offlineMap).length;
  const offlineBytesTotal = Object.values(offlineMap).reduce((sum, m) => sum + (m.sizeBytes || 0), 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-7 pb-24 space-y-6">
      <header className="space-y-1.5 border-b border-[var(--border-hairline)] pb-4">
        <p className="text-xs tracking-[0.2em] uppercase text-[var(--accent-gold)] font-medium">
          Coran · Sahih al-Bukhari · Sahih Muslim · Hisn al-Muslim
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
              Invocations &amp; Douas
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
              Invocations et douas authentiques avec audio arabe réel, traduction française, phonétique, sources exactes, écoute hors connexion et compteur de dhikr.
            </p>
          </div>
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={handlePlayContinuous}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Écouter la sélection</span>
            </button>
          )}
        </div>
      </header>

      {/* Complete Audio Player */}
      {activeItem && (
        <div ref={playerSectionRef} className="scroll-mt-20">
          <InvocationAudioPlayer
            item={activeItem}
            resolved={activeResolved}
            availableReciters={activeAvailableReciters}
            selectedReciterId={activeSelectedReciterId}
            onSelectReciter={handleSelectReciter}
            isPlaying={playbackStatus === 'playing'}
            isPaused={playbackStatus === 'paused'}
            isLoading={isLoadingAudio}
            isOfflinePlayback={isOfflinePlayback}
            error={audioError}
            elapsed={progress.elapsed}
            duration={progress.total}
            volume={audioPrefs.volume}
            isMuted={isMuted}
            playbackRate={audioPrefs.playbackRate}
            repeatOne={audioPrefs.repeatOne}
            autoPlay={audioPrefs.autoPlay}
            canPrev={activeIndexInFiltered > 0}
            canNext={activeIndexInFiltered >= 0 && activeIndexInFiltered + 1 < filtered.length}
            currentPosition={activeIndexInFiltered >= 0 ? activeIndexInFiltered + 1 : 1}
            totalCount={filtered.length > 0 ? filtered.length : published.length}
            segmentIndex={segmentIndex}
            segmentCount={activeResolved?.segments.length ?? 1}
            offlineMeta={activeOfflineMeta}
            isDownloading={activeResolved ? downloadingKey === activeResolved.offlineKey : false}
            onPlay={() => void startPlayback(activeItem.id, activeSelectedReciterId, 0, false)}
            onPause={handlePause}
            onResume={handleResume}
            onStop={handleStop}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setIsMuted(v === 0);
              updateAudioPrefs({ volume: v });
            }}
            onToggleMute={() => setIsMuted((m) => !m)}
            onRateChange={(rate) => updateAudioPrefs({ playbackRate: rate })}
            onToggleRepeat={() => updateAudioPrefs({ repeatOne: !audioPrefs.repeatOne })}
            onToggleAutoPlay={() => updateAudioPrefs({ autoPlay: !audioPrefs.autoPlay })}
            onPrev={handlePrev}
            onNext={handleNext}
            onDownload={() => void handleDownloadForItem(activeItem, activeSelectedReciterId)}
            onRemoveOffline={() =>
              activeOfflineMeta ? void handleRemoveOfflineKey(activeOfflineMeta.key) : undefined
            }
            onRetry={() => void startPlayback(activeItem.id, activeSelectedReciterId, 0, false)}
          />
        </div>
      )}

      {/* Search, Section Tabs (Invocations / Douas) & Categories */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {[
              { id: 'ALL' as const, label: `Toutes (${sectionCounts.all})` },
              { id: 'invocation' as const, label: `Invocations (${sectionCounts.invocation})` },
              { id: 'doua' as const, label: `Douas coraniques (${sectionCounts.doua})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors tabular-nums ${
                  section === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {offlineCount > 0 && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--brand-emerald)] tabular-nums">
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {offlineCount} audio{offlineCount > 1 ? 's' : ''} hors ligne ({formatBytes(offlineBytesTotal)})
              </span>
            </p>
          )}
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une invocation, doua ou source…"
            aria-label="Rechercher une invocation"
            className="w-full pl-10 pr-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] w-fit max-w-full">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                category === cat
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              {cat === 'ALL' ? 'Toutes' : cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-[var(--text-muted)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          Aucune invocation ne correspond à vos critères.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {filtered.map((item) => {
            const count = counts[item.id] ?? 0;
            const fav = isFavorited('invocation', item.id);
            const reached = count >= item.recommendedCount;

            const isCurrent = activeItem?.id === item.id;
            const isItemPlaying = isCurrent && playbackStatus === 'playing';
            const isItemPaused = isCurrent && playbackStatus === 'paused';

            const itemReciters = getAvailableRecitersForInvocation(item.id);
            const effectiveReciterId =
              reciterOverrides[item.id] ??
              resolvePreferredReciterForInvocation(item.id, audioPrefs.preferredReciterId)?.id;
            const itemResolved = buildInvocationAudioSegments(item.id, effectiveReciterId);
            const itemOffline = itemResolved ? offlineMap[itemResolved.offlineKey] : undefined;
            const itemDownloading = itemResolved ? downloadingKey === itemResolved.offlineKey : false;

            return (
              <article
                key={item.id}
                className={`py-8 px-3 sm:px-4 -mx-3 sm:-mx-4 space-y-5 transition-colors ${
                  isCurrent && (isItemPlaying || isItemPaused)
                    ? 'bg-[var(--brand-emerald-soft)]'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-xs text-[var(--text-muted)]">
                      {getItemKind(item) === 'doua' ? 'Doua coranique' : 'Invocation'} · {item.category} · Recommandé : {item.recommendedCount}x · {item.sourceRef}
                      {itemReciters.length > 0 && (
                        <>
                          {' '}
                          · {itemReciters.length > 1 ? `${itemReciters.length} voix` : '1 voix vérifiée'}
                        </>
                      )}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleShare(item)}
                      aria-label={`Partager ${item.title}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--brand-emerald)] cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          `${item.arabic}\n\n${item.transliteration}\n\n${item.french}\n(${item.sourceRef})`,
                        )
                      }
                      aria-label={`Copier ${item.title}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void toggleFavorite({
                          kind: 'invocation',
                          targetId: item.id,
                          title: item.title,
                          subtitle: `${item.category} · ${item.sourceRef}`,
                          arabic: item.arabic,
                          excerpt: item.french,
                        })
                      }
                      aria-label={fav ? `Retirer ${item.title} des favoris` : `Enregistrer ${item.title}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer"
                    >
                      <Bookmark
                        className={`w-4 h-4 ${fav ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                <p
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-2xl sm:text-3xl text-[var(--text-primary)] leading-[2.2]"
                >
                  {item.arabic}
                </p>

                <p className="text-sm italic text-[var(--text-muted)] leading-relaxed">
                  {item.transliteration}
                </p>

                <p className="text-base text-[var(--text-secondary)] leading-relaxed">
                  « {item.french} »
                </p>

                {item.meaning && (
                  <p className="text-sm text-[var(--text-muted)] border-l-2 border-[var(--accent-gold)] pl-3 leading-relaxed">
                    <span className="font-medium text-[var(--text-secondary)]">Sens : </span>
                    {item.meaning}
                  </p>
                )}

                {/* Actions: Audio Playback, Offline Download & Dhikr Counter */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {itemResolved && (
                    <>
                      {isItemPlaying ? (
                        <button
                          type="button"
                          onClick={handlePause}
                          aria-label={`Mettre en pause ${item.title}`}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer transition-colors"
                        >
                          <Pause className="w-4 h-4" aria-hidden="true" />
                          <span>Pause</span>
                        </button>
                      ) : isItemPaused ? (
                        <button
                          type="button"
                          onClick={handleResume}
                          aria-label={`Reprendre ${item.title}`}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer transition-colors"
                        >
                          <Play className="w-4 h-4" aria-hidden="true" />
                          <span>Reprendre</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void startPlayback(item.id, effectiveReciterId, 0, true)}
                          aria-label={`Écouter ${item.title}`}
                          className="min-h-[40px] px-4 inline-flex items-center gap-2 bg-[var(--brand-emerald)] text-white text-sm font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer transition-colors"
                        >
                          <Play className="w-4 h-4" aria-hidden="true" />
                          <span>Écouter</span>
                        </button>
                      )}

                      {(isItemPlaying || isItemPaused) && (
                        <button
                          type="button"
                          onClick={handleStop}
                          aria-label={`Arrêter ${item.title}`}
                          className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-red-500/40 hover:text-red-600 text-xs font-medium cursor-pointer transition-colors"
                        >
                          <Square className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Arrêter</span>
                        </button>
                      )}

                      {itemOffline ? (
                        <div className="inline-flex items-center">
                          <span className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[var(--brand-emerald)]/40 bg-[var(--bg-surface)] text-[var(--brand-emerald)] text-xs font-medium tabular-nums">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Hors ligne · {formatBytes(itemOffline.sizeBytes)}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRemoveOfflineKey(itemOffline.key)}
                            aria-label={`Supprimer l'audio hors ligne de ${item.title}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center border border-l-0 border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDownloadForItem(item, effectiveReciterId)}
                          disabled={itemDownloading}
                          aria-label={`Télécharger l'audio de ${item.title}`}
                          className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--brand-emerald)] text-xs font-medium cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {itemDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{itemDownloading ? 'Téléchargement…' : 'Télécharger'}</span>
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => increment(item.id)}
                    className={`min-h-[40px] px-4 text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                      reached
                        ? 'bg-[var(--accent-gold)] text-[#0B0D0C]'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)]'
                    }`}
                  >
                    Compter : {count} / {item.recommendedCount}
                  </button>

                  {count > 0 && (
                    <button
                      type="button"
                      onClick={() => resetCount(item.id)}
                      aria-label={`Réinitialiser le compteur de ${item.title}`}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Réinitialiser</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

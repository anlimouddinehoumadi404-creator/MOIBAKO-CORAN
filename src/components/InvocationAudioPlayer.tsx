import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  ListMusic,
  AlertCircle,
} from 'lucide-react';
import type { InvocationItem, OfflineInvocationAudioMeta } from '../types';
import {
  PLAYBACK_RATES,
  formatRemainingTime,
  formatTimeMMSS,
  type InvocationReciter,
  type ResolvedInvocationAudio,
} from '../utils/invocationAudio';
import { formatBytes } from '../utils/reciterUtils';

interface InvocationAudioPlayerProps {
  item: InvocationItem;
  resolved: ResolvedInvocationAudio | null;
  availableReciters: InvocationReciter[];
  selectedReciterId: string;
  onSelectReciter: (reciterId: string) => void;
  isPlaying: boolean;
  isPaused: boolean;
  isLoading: boolean;
  isOfflinePlayback: boolean;
  error: string | null;
  elapsed: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  repeatOne: boolean;
  autoPlay: boolean;
  canPrev: boolean;
  canNext: boolean;
  currentPosition: number;
  totalCount: number;
  segmentIndex: number;
  segmentCount: number;
  offlineMeta: OfflineInvocationAudioMeta | null;
  isDownloading: boolean;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onRateChange: (rate: number) => void;
  onToggleRepeat: () => void;
  onToggleAutoPlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDownload: () => void;
  onRemoveOffline: () => void;
  onRetry: () => void;
}

export const InvocationAudioPlayer: React.FC<InvocationAudioPlayerProps> = ({
  item,
  resolved,
  availableReciters,
  selectedReciterId,
  onSelectReciter,
  isPlaying,
  isPaused,
  isLoading,
  isOfflinePlayback,
  error,
  elapsed,
  duration,
  volume,
  isMuted,
  playbackRate,
  repeatOne,
  autoPlay,
  canPrev,
  canNext,
  currentPosition,
  totalCount,
  segmentIndex,
  segmentCount,
  offlineMeta,
  isDownloading,
  onPlay,
  onPause,
  onResume,
  onStop,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onRateChange,
  onToggleRepeat,
  onToggleAutoPlay,
  onPrev,
  onNext,
  onDownload,
  onRemoveOffline,
  onRetry,
}) => {
  const [showText, setShowText] = useState(true);
  const [showTranslit, setShowTranslit] = useState(false);

  const effectiveVolume = isMuted ? 0 : volume;
  const maxSeek = duration > 0 ? duration : 100;
  const clampedSeek = duration > 0 ? Math.min(elapsed, duration) : 0;

  return (
    <section
      aria-label="Lecteur audio des invocations et douas"
      data-testid="invocation-audio-player"
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      {/* Top Track Header */}
      <div className="px-4 sm:px-6 pt-3.5 pb-3 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)] tabular-nums">
            <span>{item.kind === 'doua' ? 'Doua coranique' : 'Invocation'}</span>
            <span aria-hidden="true">·</span>
            <span>{item.category}</span>
            <span aria-hidden="true">·</span>
            <span>
              {currentPosition} / {totalCount}
            </span>
            {segmentCount > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Partie {segmentIndex + 1}/{segmentCount}
                </span>
              </>
            )}
            {isOfflinePlayback && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--brand-emerald)] font-medium">
                  <WifiOff className="w-3 h-3" aria-hidden="true" />
                  Hors ligne
                </span>
              </>
            )}
          </div>
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] leading-tight text-balance">
            {item.title}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {item.sourceRef}
            {resolved ? ` · Audio : ${resolved.reciter.name} (${resolved.sourceName})` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowText((v) => !v)}
          aria-expanded={showText}
          className="self-start min-h-[38px] sm:min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{showText ? 'Masquer le texte' : 'Afficher le texte'}</span>
          {showText ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Synchronized Arabic + French Translation Display */}
      {showText && (
        <div className="px-4 sm:px-6 py-3.5 bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] space-y-2.5">
          <p
            dir="rtl"
            lang="ar"
            className="font-arabic text-xl sm:text-2xl text-[var(--text-primary)] leading-[1.95] text-right"
          >
            {item.arabic}
          </p>

          <div className="space-y-1.5">
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              « {item.french} »
            </p>
            {showTranslit && (
              <p className="text-xs sm:text-sm italic text-[var(--text-muted)] leading-relaxed">
                {item.transliteration}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowTranslit((v) => !v)}
                className="text-xs font-medium text-[var(--brand-emerald)] hover:underline cursor-pointer"
              >
                {showTranslit ? 'Masquer la phonétique' : 'Afficher la phonétique'}
              </button>
              {resolved?.note && (
                <p className="text-xs text-[var(--text-muted)]">{resolved.note}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Player Controls Area */}
      <div className="px-4 sm:px-6 py-3.5 space-y-3.5">
        {/* Error state with Retry */}
        {error && (
          <div
            role="alert"
            className="px-4 py-3 border border-red-500/35 bg-red-500/5 text-sm text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[36px] px-3 text-xs font-medium border border-red-500/40 hover:bg-red-500/10 cursor-pointer shrink-0"
            >
              Réessayer
            </button>
          </div>
        )}

        {/* Progress Bar + Elapsed / Remaining / Duration */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <span
              className="text-xs tabular-nums text-[var(--text-secondary)] w-11 text-right shrink-0"
              data-testid="player-elapsed"
            >
              {formatTimeMMSS(elapsed)}
            </span>
            <input
              type="range"
              min={0}
              max={maxSeek}
              step={0.1}
              value={clampedSeek}
              disabled={duration <= 0}
              aria-label="Barre de progression audio"
              onChange={(e) => onSeek(Number(e.target.value))}
              className="flex-1 h-2 accent-[var(--brand-emerald)] bg-[var(--border-hairline)] cursor-pointer disabled:opacity-40"
            />
            <span
              className="text-xs tabular-nums text-[var(--text-secondary)] w-12 shrink-0"
              data-testid="player-remaining"
              title="Temps restant"
            >
              {formatRemainingTime(elapsed, duration)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums px-14">
            <span>{isLoading ? 'Chargement de l’audio…' : isPlaying ? 'Lecture en cours' : isPaused ? 'En pause' : 'Prêt'}</span>
            <span>Durée totale : {duration > 0 ? formatTimeMMSS(duration) : '--:--'}</span>
          </div>
        </div>

        {/* Transport Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!canPrev}
              aria-label="Invocation précédente"
              className="min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline text-xs font-medium">Précédente</span>
            </button>

            {isPlaying ? (
              <button
                type="button"
                onClick={onPause}
                aria-label="Mettre en pause"
                className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Pause</span>
              </button>
            ) : isPaused ? (
              <button
                type="button"
                onClick={onResume}
                aria-label="Reprendre la lecture"
                className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Reprendre</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onPlay}
                aria-label="Lire l'invocation"
                disabled={!resolved}
                className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)] text-sm font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Lecture</span>
              </button>
            )}

            <button
              type="button"
              onClick={onStop}
              disabled={!isPlaying && !isPaused && elapsed <= 0}
              aria-label="Arrêter la lecture"
              className="min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-red-500/50 hover:text-red-600 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline text-xs font-medium">Arrêter</span>
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!canNext}
              aria-label="Invocation suivante"
              className="min-w-[44px] min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <span className="hidden sm:inline text-xs font-medium">Suivante</span>
              <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Loop & Autoplay Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleRepeat}
              aria-pressed={repeatOne}
              aria-label="Répéter l'invocation en boucle"
              className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                repeatOne
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Repeat className={`w-4 h-4 ${repeatOne ? 'text-[var(--accent-gold)]' : ''}`} aria-hidden="true" />
              <span>Boucle</span>
            </button>

            <button
              type="button"
              onClick={onToggleAutoPlay}
              aria-pressed={autoPlay}
              aria-label="Activer ou désactiver la lecture automatique"
              className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                autoPlay
                  ? 'border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ListMusic className="w-4 h-4" aria-hidden="true" />
              <span>Lecture auto</span>
            </button>
          </div>
        </div>

        {/* Settings Row: Reciter/Voice, Speed, Volume, Offline Download */}
        <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            {/* Reciter selector */}
            <div className="md:col-span-5 space-y-1">
              <label
                htmlFor="invocation-reciter-select"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Récitateur et voix ({availableReciters.length}{' '}
                {availableReciters.length > 1 ? 'voix disponibles' : 'voix vérifiée'})
              </label>
              <select
                id="invocation-reciter-select"
                value={selectedReciterId}
                onChange={(e) => onSelectReciter(e.target.value)}
                disabled={availableReciters.length <= 1}
                className="w-full min-h-[44px] px-3 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] cursor-pointer disabled:cursor-default disabled:opacity-80"
              >
                {availableReciters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} — {r.voiceLabel}
                  </option>
                ))}
              </select>
            </div>

          {/* Playback Speed */}
          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="invocation-speed-select"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Vitesse
            </label>
            <select
              id="invocation-speed-select"
              value={playbackRate}
              onChange={(e) => onRateChange(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm tabular-nums text-[var(--text-primary)] cursor-pointer"
            >
              {PLAYBACK_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x
                </option>
              ))}
            </select>
          </div>

          {/* Volume */}
          <div className="md:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <label htmlFor="invocation-volume-range">Volume</label>
              <span className="tabular-nums text-[var(--text-muted)]">
                {Math.round(effectiveVolume * 100)} %
              </span>
            </div>
            <div className="min-h-[44px] px-2 flex items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? 'Rétablir le son' : 'Couper le son'}
                className="w-8 h-8 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <input
                id="invocation-volume-range"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={effectiveVolume}
                aria-label="Réglage du volume audio"
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="flex-1 h-1.5 accent-[var(--brand-emerald)] cursor-pointer"
              />
            </div>
          </div>

          {/* Offline Download */}
          <div className="md:col-span-2 flex items-center gap-1.5">
            {offlineMeta ? (
              <>
                <div
                  className="flex-1 min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1.5 border border-[var(--brand-emerald)] bg-[var(--brand-emerald-soft)] text-[var(--brand-emerald)] text-xs font-medium whitespace-nowrap"
                  title={`Enregistré hors ligne (${formatBytes(offlineMeta.sizeBytes)})`}
                >
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">{formatBytes(offlineMeta.sizeBytes)}</span>
                </div>
                <button
                  type="button"
                  onClick={onRemoveOffline}
                  aria-label={`Supprimer l'audio hors ligne de ${item.title}`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-red-600 hover:border-red-500/40 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onDownload}
                disabled={isDownloading || !resolved?.offlineSupported}
                aria-label={`Télécharger l'audio hors ligne de ${item.title}`}
                className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>En cours…</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hors ligne</span>
                  </>
                )}
              </button>
            )}
          </div>
          </div>
          {availableReciters.length === 1 && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Seule cette récitation authentique correspond mot pour mot à cette invocation (les douas coraniques proposent 9 voix).
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

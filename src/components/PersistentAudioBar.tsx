import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RECITERS } from '../lib/islamicApi';
import { formatDuration } from '../utils/reciterUtils';

export const PersistentAudioBar: React.FC = () => {
  const {
    audio,
    currentTrack,
    currentSurahTrack,
    prefs,
    togglePlayPause,
    playNextAyah,
    playPrevAyah,
    seekAudio,
    stopAudio,
    setRepeatAyah,
    setPlaybackRate,
    setVolume,
    navigate,
  } = useApp();

  const [showArabicText, setShowArabicText] = useState(false);

  if (audio.mode === 'idle' || (!currentTrack && !currentSurahTrack)) return null;

  const isSurahMode = audio.mode === 'surah' && currentSurahTrack !== null;
  const ayahReciter = RECITERS.find((r) => r.id === prefs.reciterId)?.name ?? 'Récitateur';

  const title = isSurahMode
    ? `${currentSurahTrack!.surahNumber}. ${currentSurahTrack!.surahName}`
    : `${currentTrack!.surahFrenchName} · Verset ${currentTrack!.numberInSurah}`;

  const arabicTitle = isSurahMode ? currentSurahTrack!.surahArabicName : currentTrack!.surahName;

  const subtitle = audio.error
    ? audio.error
    : audio.isLoading
      ? 'Chargement du flux audio…'
      : isSurahMode
        ? `${currentSurahTrack!.reciterName} · ${currentSurahTrack!.riwayaLabel}`
        : ayahReciter;

  const canPrev = isSurahMode ? audio.surahIndex > 0 || audio.currentTime > 4 : audio.currentIndex > 0;
  const canNext = isSurahMode
    ? audio.surahIndex + 1 < audio.surahQueue.length
    : audio.currentIndex + 1 < audio.queue.length;

  const handleOpenSource = () => {
    if (isSurahMode && currentSurahTrack) {
      navigate('reciters', { reciterId: currentSurahTrack.reciterId });
    } else if (currentTrack) {
      navigate('quran', { surahNumber: currentTrack.surahNumber });
    }
  };

  return (
    <div
      className="fixed bottom-16 lg:bottom-0 left-0 right-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md"
      role="region"
      aria-label="Lecteur audio coranique"
    >
      {/* Optional live Arabic verse panel during ayah-by-ayah playback */}
      {!isSurahMode && currentTrack && showArabicText && (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3">
          <div className="max-w-4xl mx-auto text-center space-y-1.5">
            <p
              dir="rtl"
              className="font-arabic text-xl sm:text-2xl leading-relaxed text-[var(--text-primary)]"
            >
              {currentTrack.arabic}
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              {currentTrack.french}
            </p>
          </div>
        </div>
      )}

      {/* Progress / Seek Bar */}
      <div className="max-w-7xl mx-auto px-4 pt-2 flex items-center gap-3">
        <span className="text-[11px] tabular-nums text-[var(--text-muted)] w-10 text-right shrink-0">
          {formatDuration(audio.currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={audio.duration > 0 ? audio.duration : 100}
          step={0.5}
          value={audio.duration > 0 ? Math.min(audio.currentTime, audio.duration) : 0}
          disabled={audio.duration <= 0}
          aria-label="Position de lecture audio"
          onChange={(e) => seekAudio(Number(e.target.value))}
          className="flex-1 h-1 accent-[var(--brand-emerald)] bg-[var(--border-hairline)] cursor-pointer disabled:opacity-40"
        />
        <span className="text-[11px] tabular-nums text-[var(--text-muted)] w-10 shrink-0">
          {audio.duration > 0 ? formatDuration(audio.duration) : '--:--'}
        </span>
      </div>

      {/* Main Controls Row */}
      <div className="max-w-7xl mx-auto px-4 pb-2.5 pt-1 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleOpenSource}
          className="text-left min-w-0 flex-1 cursor-pointer"
        >
          <div className="flex items-center gap-2 truncate">
            <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {title}
            </span>
            {arabicTitle && (
              <span className="hidden sm:inline font-arabic text-base text-[var(--brand-emerald)] shrink-0">
                {arabicTitle}
              </span>
            )}
            {isSurahMode && currentSurahTrack?.isOfflineBlob && (
              <span
                className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand-emerald)] shrink-0"
                title="Lu depuis le stockage hors ligne"
              >
                <WifiOff className="w-3 h-3" />
                Hors ligne
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-muted)] truncate">{subtitle}</p>
        </button>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {!isSurahMode && currentTrack && (
            <button
              type="button"
              onClick={() => setShowArabicText((v) => !v)}
              aria-label={showArabicText ? 'Masquer le verset arabe' : 'Afficher le verset arabe'}
              aria-expanded={showArabicText}
              className="hidden sm:flex w-9 h-9 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Afficher le texte du verset"
            >
              {showArabicText ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronUp className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={playPrevAyah}
            disabled={!canPrev}
            aria-label={isSurahMode ? 'Sourate précédente' : 'Verset précédent'}
            className="w-9 h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={audio.isPlaying ? 'Mettre en pause' : 'Lire'}
            className="w-10 h-10 flex items-center justify-center bg-[var(--brand-emerald)] text-white hover:bg-[var(--brand-emerald-hover)] transition-colors cursor-pointer"
          >
            {audio.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={playNextAyah}
            disabled={!canNext}
            aria-label={isSurahMode ? 'Sourate suivante' : 'Verset suivant'}
            className="w-9 h-9 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setRepeatAyah(!audio.repeatAyah)}
            aria-label={isSurahMode ? 'Répéter la sourate' : 'Répéter le verset'}
            aria-pressed={audio.repeatAyah}
            className={`hidden sm:flex w-9 h-9 items-center justify-center cursor-pointer transition-colors ${
              audio.repeatAyah
                ? 'text-[var(--accent-gold)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Repeat className="w-4 h-4" />
          </button>

          <select
            aria-label="Vitesse de lecture audio"
            value={audio.playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            className="hidden md:block text-xs tabular-nums bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] px-2 py-1.5 cursor-pointer"
          >
            <option value={0.75}>0.75x</option>
            <option value={1}>1x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>

          <div className="hidden lg:flex items-center gap-1.5 px-1">
            <button
              type="button"
              onClick={() => setVolume(audio.volume > 0 ? 0 : 1)}
              aria-label={audio.volume > 0 ? 'Couper le son' : 'Réactiver le son'}
              className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {audio.volume > 0 ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume audio"
              className="w-20 h-1 accent-[var(--brand-emerald)] bg-[var(--border-hairline)] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={stopAudio}
            aria-label="Fermer le lecteur audio"
            className="w-9 h-9 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

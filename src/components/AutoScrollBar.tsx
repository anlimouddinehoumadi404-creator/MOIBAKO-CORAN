import React from 'react';
import { Minus, Pause, Play, Plus, Square, X } from 'lucide-react';
import {
  AUTO_SCROLL_MAX,
  AUTO_SCROLL_MIN,
  type AutoScrollController,
} from '../hooks/useAutoScroll';

interface AutoScrollBarProps {
  controller: AutoScrollController;
}

export const AutoScrollBar: React.FC<AutoScrollBarProps> = ({ controller }) => {
  if (!controller.isOpen) return null;

  return (
    <div
      role="region"
      aria-label="Contrôle du défilement automatique"
      data-testid="auto-scroll-bar"
      className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-auto z-40 border border-[var(--accent-gold)]/60 bg-[var(--bg-surface)]/95 backdrop-blur-md px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 shadow-lg"
    >
      <div className="flex items-center gap-1.5">
        {!controller.isRunning ? (
          <button
            type="button"
            onClick={controller.start}
            aria-label="Démarrer le défilement automatique"
            className="h-9 px-3 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Démarrer</span>
          </button>
        ) : controller.isPaused ? (
          <button
            type="button"
            onClick={controller.resume}
            aria-label="Reprendre le défilement automatique"
            className="h-9 px-3 inline-flex items-center gap-1.5 bg-[var(--brand-emerald)] text-white text-xs font-medium hover:bg-[var(--brand-emerald-hover)] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Reprendre</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={controller.pause}
            aria-label="Mettre en pause le défilement automatique"
            className="h-9 px-3 inline-flex items-center gap-1.5 bg-[var(--accent-gold)] text-[#0B0D0C] text-xs font-medium cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause</span>
          </button>
        )}

        {(controller.isRunning || controller.isPaused) && (
          <button
            type="button"
            onClick={controller.stop}
            aria-label="Arrêter le défilement automatique"
            className="w-9 h-9 flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-red-600 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={controller.decreaseSpeed}
          aria-label="Ralentir le défilement"
          className="w-8 h-8 flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <input
          type="range"
          min={AUTO_SCROLL_MIN}
          max={AUTO_SCROLL_MAX}
          step={4}
          value={controller.speedPxPerSec}
          onChange={(e) => controller.setSpeed(Number(e.target.value))}
          aria-label="Vitesse de défilement automatique"
          className="w-24 accent-[var(--brand-emerald)] cursor-pointer"
        />
        <button
          type="button"
          onClick={controller.increaseSpeed}
          aria-label="Accélérer le défilement"
          className="w-8 h-8 flex items-center justify-center border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-emerald)] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="text-[11px] tabular-nums text-[var(--text-muted)] min-w-[46px] text-right">
          {controller.speedPxPerSec} px/s
        </span>
      </div>

      {controller.atEnd && (
        <span className="text-[11px] text-[var(--accent-gold)] font-medium">Fin atteinte</span>
      )}

      <button
        type="button"
        onClick={controller.close}
        aria-label="Fermer le défilement automatique"
        className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUTO_SCROLL_MAX_SPEED,
  AUTO_SCROLL_MIN_SPEED,
  AUTO_SCROLL_STEP_SPEED,
  clampJuzNumber,
  clampMinutesPerJuz,
  clampPageNumber,
  clampScrollSpeedPx,
  findJuzForPage,
  loadAutoScrollPrefs,
  minutesPerJuzToSpeedPx,
  saveAutoScrollPrefs,
  speedPxToMinutesPerJuz,
  type AutoScrollPrefs,
} from '../utils/autoScrollUtils';
import { JUZ_STARTS } from '../utils/juzData';

export interface AutoScrollOptions {
  /** Optional scroll container (e.g. fullscreen overlay). Defaults to window. */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Initial speed override in pixels per second (12..200). */
  initialSpeed?: number;
  /** Optional callback triggered when reaching the end of the current surah/page and autoAdvance is on. */
  onReachEnd?: () => void;
}

export interface AutoScrollController {
  isOpen: boolean;
  isRunning: boolean;
  isPaused: boolean;
  speedPxPerSec: number;
  minutesPerJuz: number;
  syncWithAudio: boolean;
  autoAdvance: boolean;
  startJuz: number;
  startPage: number;
  atEnd: boolean;
  open: () => void;
  close: () => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setSpeed: (next: number) => void;
  setMinutesPerJuz: (nextMinutes: number) => void;
  increaseSpeed: () => void;
  decreaseSpeed: () => void;
  setSyncWithAudio: (enabled: boolean) => void;
  setAutoAdvance: (enabled: boolean) => void;
  setStartJuz: (juz: number) => void;
  setStartPage: (page: number) => void;
}

export const AUTO_SCROLL_MIN = AUTO_SCROLL_MIN_SPEED;
export const AUTO_SCROLL_MAX = AUTO_SCROLL_MAX_SPEED;
export const AUTO_SCROLL_STEP = AUTO_SCROLL_STEP_SPEED;

export function clampScrollSpeed(speed: number): number {
  return clampScrollSpeedPx(speed);
}

/**
 * Real smooth auto-scroll hook using requestAnimationFrame with sub-pixel
 * accumulation, persisted 6 min/Juz preferences, audio-sync toggle, and seamless
 * end-of-page / end-of-surah continuation.
 */
export function useAutoScroll(options: AutoScrollOptions = {}): AutoScrollController {
  const { containerRef, initialSpeed, onReachEnd } = options;

  const [prefs, setPrefs] = useState<AutoScrollPrefs>(() => {
    const loaded = loadAutoScrollPrefs();
    if (typeof initialSpeed === 'number' && Number.isFinite(initialSpeed)) {
      const clamped = clampScrollSpeedPx(initialSpeed);
      return {
        ...loaded,
        speedPxPerSec: clamped,
        minutesPerJuz: speedPxToMinutesPerJuz(clamped),
      };
    }
    return loaded;
  });

  const [isOpen, setIsOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [atEnd, setAtEnd] = useState(false);

  const speedRef = useRef(prefs.speedPxPerSec);
  speedRef.current = prefs.speedPxPerSec;
  const autoAdvanceRef = useRef(prefs.autoAdvance);
  autoAdvanceRef.current = prefs.autoAdvance;
  const onReachEndRef = useRef(onReachEnd);
  onReachEndRef.current = onReachEnd;

  const activeRef = useRef(false);
  const userRunningRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const remainderRef = useRef(0);
  const endTriggeredRef = useRef(false);
  const endTimeoutRef = useRef<number | null>(null);
  const stepRef = useRef<(ts: number) => void>(() => {});

  const updatePrefs = useCallback((updater: (prev: AutoScrollPrefs) => AutoScrollPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveAutoScrollPrefs(next);
      return next;
    });
  }, []);

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTsRef.current = null;
    remainderRef.current = 0;
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false;
    userRunningRef.current = false;
    endTriggeredRef.current = false;
    if (endTimeoutRef.current !== null) {
      window.clearTimeout(endTimeoutRef.current);
      endTimeoutRef.current = null;
    }
    cancelRaf();
    setIsRunning(false);
    setIsPaused(false);
    setAtEnd(false);
  }, [cancelRaf]);

  const pause = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    userRunningRef.current = false;
    cancelRaf();
    setIsPaused(true);
  }, [cancelRaf]);

  const handleReachedEnd = useCallback(() => {
    if (autoAdvanceRef.current && onReachEndRef.current && !endTriggeredRef.current) {
      endTriggeredRef.current = true;
      activeRef.current = false;
      cancelRaf();
      onReachEndRef.current();
      if (endTimeoutRef.current !== null) {
        window.clearTimeout(endTimeoutRef.current);
      }
      endTimeoutRef.current = window.setTimeout(() => {
        endTimeoutRef.current = null;
        endTriggeredRef.current = false;
        if (!userRunningRef.current) return;
        const container = containerRef?.current;
        if (
          container &&
          (window.getComputedStyle(container).overflowY === 'auto' ||
            window.getComputedStyle(container).overflowY === 'scroll')
        ) {
          container.scrollTop = 0;
        } else {
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }
        activeRef.current = true;
        setIsPaused(false);
        rafRef.current = window.requestAnimationFrame((t) => stepRef.current(t));
      }, 450);
      return;
    }

    activeRef.current = false;
    userRunningRef.current = false;
    cancelRaf();
    setIsRunning(false);
    setIsPaused(false);
    setAtEnd(true);
  }, [cancelRaf, containerRef]);

  const step = useCallback(
    (ts: number) => {
      if (!activeRef.current) return;
      if (lastTsRef.current === null) {
        lastTsRef.current = ts;
      }
      const dtSec = Math.min(0.1, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      const delta = speedRef.current * dtSec + remainderRef.current;
      const wholePx = Math.floor(delta);
      remainderRef.current = delta - wholePx;

      const container = containerRef?.current;
      const isScrollableContainer =
        container !== null &&
        container !== undefined &&
        container.scrollHeight > container.clientHeight + 2 &&
        (window.getComputedStyle(container).overflowY === 'auto' ||
          window.getComputedStyle(container).overflowY === 'scroll');

      if (wholePx >= 1) {
        if (isScrollableContainer && container) {
          const maxScroll = container.scrollHeight - container.clientHeight;
          const nextTop = Math.min(maxScroll, container.scrollTop + wholePx);
          container.scrollTop = nextTop;
          if (nextTop >= maxScroll - 1) {
            handleReachedEnd();
            return;
          }
        } else {
          const maxScroll =
            Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) -
            window.innerHeight;
          const nextTop = Math.min(maxScroll, window.scrollY + wholePx);
          window.scrollTo({ top: nextTop, behavior: 'instant' as ScrollBehavior });
          if (nextTop >= maxScroll - 1) {
            handleReachedEnd();
            return;
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(step);
    },
    [containerRef, handleReachedEnd],
  );
  stepRef.current = step;

  const start = useCallback(() => {
    setIsOpen(true);
    setAtEnd(false);
    endTriggeredRef.current = false;
    if (endTimeoutRef.current !== null) {
      window.clearTimeout(endTimeoutRef.current);
      endTimeoutRef.current = null;
    }
    setIsRunning(true);
    setIsPaused(false);
    activeRef.current = true;
    userRunningRef.current = true;
    cancelRaf();
    rafRef.current = window.requestAnimationFrame(step);
  }, [cancelRaf, step]);

  const resume = useCallback(() => {
    if (!isRunning) {
      start();
      return;
    }
    setAtEnd(false);
    endTriggeredRef.current = false;
    setIsPaused(false);
    activeRef.current = true;
    userRunningRef.current = true;
    cancelRaf();
    rafRef.current = window.requestAnimationFrame(step);
  }, [cancelRaf, isRunning, start, step]);

  const open = useCallback(() => {
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    stop();
    setIsOpen(false);
  }, [stop]);

  const setSpeed = useCallback(
    (next: number) => {
      updatePrefs((prev) => {
        const clamped = clampScrollSpeedPx(next);
        return {
          ...prev,
          speedPxPerSec: clamped,
          minutesPerJuz: speedPxToMinutesPerJuz(clamped),
        };
      });
    },
    [updatePrefs],
  );

  const setMinutesPerJuz = useCallback(
    (nextMinutes: number) => {
      updatePrefs((prev) => {
        const clampedMin = clampMinutesPerJuz(nextMinutes);
        return {
          ...prev,
          minutesPerJuz: clampedMin,
          speedPxPerSec: minutesPerJuzToSpeedPx(clampedMin),
        };
      });
    },
    [updatePrefs],
  );

  const increaseSpeed = useCallback(() => {
    updatePrefs((prev) => {
      const clamped = clampScrollSpeedPx(prev.speedPxPerSec + AUTO_SCROLL_STEP_SPEED);
      return {
        ...prev,
        speedPxPerSec: clamped,
        minutesPerJuz: speedPxToMinutesPerJuz(clamped),
      };
    });
  }, [updatePrefs]);

  const decreaseSpeed = useCallback(() => {
    updatePrefs((prev) => {
      const clamped = clampScrollSpeedPx(prev.speedPxPerSec - AUTO_SCROLL_STEP_SPEED);
      return {
        ...prev,
        speedPxPerSec: clamped,
        minutesPerJuz: speedPxToMinutesPerJuz(clamped),
      };
    });
  }, [updatePrefs]);

  const setSyncWithAudio = useCallback(
    (enabled: boolean) => {
      updatePrefs((prev) => ({ ...prev, syncWithAudio: Boolean(enabled) }));
    },
    [updatePrefs],
  );

  const setAutoAdvance = useCallback(
    (enabled: boolean) => {
      updatePrefs((prev) => ({ ...prev, autoAdvance: Boolean(enabled) }));
    },
    [updatePrefs],
  );

  const setStartJuz = useCallback(
    (juz: number) => {
      const safeJuz = clampJuzNumber(juz);
      const info = JUZ_STARTS[safeJuz - 1];
      updatePrefs((prev) => ({
        ...prev,
        startJuz: safeJuz,
        startPage: info?.pageNumber ?? prev.startPage,
      }));
    },
    [updatePrefs],
  );

  const setStartPage = useCallback(
    (page: number) => {
      const safePage = clampPageNumber(page);
      updatePrefs((prev) => ({
        ...prev,
        startPage: safePage,
        startJuz: findJuzForPage(safePage),
      }));
    },
    [updatePrefs],
  );

  // Automatically pause when user manually drags with wheel/touch
  useEffect(() => {
    if (!isRunning || isPaused) return;
    const onUserInterrupt = () => {
      pause();
    };
    window.addEventListener('wheel', onUserInterrupt, { passive: true });
    window.addEventListener('touchstart', onUserInterrupt, { passive: true });
    return () => {
      window.removeEventListener('wheel', onUserInterrupt);
      window.removeEventListener('touchstart', onUserInterrupt);
    };
  }, [isRunning, isPaused, pause]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      activeRef.current = false;
      userRunningRef.current = false;
      if (endTimeoutRef.current !== null) {
        window.clearTimeout(endTimeoutRef.current);
        endTimeoutRef.current = null;
      }
      cancelRaf();
    };
  }, [cancelRaf]);

  return {
    isOpen,
    isRunning,
    isPaused,
    speedPxPerSec: prefs.speedPxPerSec,
    minutesPerJuz: prefs.minutesPerJuz,
    syncWithAudio: prefs.syncWithAudio,
    autoAdvance: prefs.autoAdvance,
    startJuz: prefs.startJuz,
    startPage: prefs.startPage,
    atEnd,
    open,
    close,
    start,
    pause,
    resume,
    stop,
    setSpeed,
    setMinutesPerJuz,
    increaseSpeed,
    decreaseSpeed,
    setSyncWithAudio,
    setAutoAdvance,
    setStartJuz,
    setStartPage,
  };
}

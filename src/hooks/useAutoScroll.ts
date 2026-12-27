import { useCallback, useEffect, useRef, useState } from 'react';

export interface AutoScrollOptions {
  /** Optional scroll container (e.g. fullscreen overlay). Defaults to window. */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Initial speed in pixels per second (10..200). */
  initialSpeed?: number;
}

export interface AutoScrollController {
  isOpen: boolean;
  isRunning: boolean;
  isPaused: boolean;
  speedPxPerSec: number;
  atEnd: boolean;
  open: () => void;
  close: () => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setSpeed: (next: number) => void;
  increaseSpeed: () => void;
  decreaseSpeed: () => void;
}

export const AUTO_SCROLL_MIN = 12;
export const AUTO_SCROLL_MAX = 180;
export const AUTO_SCROLL_STEP = 12;

export function clampScrollSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 36;
  return Math.max(AUTO_SCROLL_MIN, Math.min(AUTO_SCROLL_MAX, Math.round(speed)));
}

/**
 * Real smooth auto-scroll hook using requestAnimationFrame with sub-pixel
 * accumulation (no jumpy integer truncation, no fake animation).
 */
export function useAutoScroll(options: AutoScrollOptions = {}): AutoScrollController {
  const { containerRef, initialSpeed = 36 } = options;
  const [isOpen, setIsOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speedPxPerSec, setSpeedPxPerSec] = useState(() => clampScrollSpeed(initialSpeed));
  const [atEnd, setAtEnd] = useState(false);

  const speedRef = useRef(speedPxPerSec);
  speedRef.current = speedPxPerSec;

  const activeRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const remainderRef = useRef(0);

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
    cancelRaf();
    setIsRunning(false);
    setIsPaused(false);
    setAtEnd(false);
  }, [cancelRaf]);

  const pause = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    cancelRaf();
    setIsPaused(true);
  }, [cancelRaf]);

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
            activeRef.current = false;
            cancelRaf();
            setIsRunning(false);
            setIsPaused(false);
            setAtEnd(true);
            return;
          }
        } else {
          const maxScroll =
            Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) -
            window.innerHeight;
          const nextTop = Math.min(maxScroll, window.scrollY + wholePx);
          window.scrollTo({ top: nextTop, behavior: 'instant' as ScrollBehavior });
          if (nextTop >= maxScroll - 1) {
            activeRef.current = false;
            cancelRaf();
            setIsRunning(false);
            setIsPaused(false);
            setAtEnd(true);
            return;
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(step);
    },
    [cancelRaf, containerRef],
  );

  const start = useCallback(() => {
    setIsOpen(true);
    setAtEnd(false);
    setIsRunning(true);
    setIsPaused(false);
    activeRef.current = true;
    cancelRaf();
    rafRef.current = window.requestAnimationFrame(step);
  }, [cancelRaf, step]);

  const resume = useCallback(() => {
    if (!isRunning) {
      start();
      return;
    }
    setAtEnd(false);
    setIsPaused(false);
    activeRef.current = true;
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

  const setSpeed = useCallback((next: number) => {
    setSpeedPxPerSec(clampScrollSpeed(next));
  }, []);

  const increaseSpeed = useCallback(() => {
    setSpeedPxPerSec((prev) => clampScrollSpeed(prev + AUTO_SCROLL_STEP));
  }, []);

  const decreaseSpeed = useCallback(() => {
    setSpeedPxPerSec((prev) => clampScrollSpeed(prev - AUTO_SCROLL_STEP));
  }, []);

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
      cancelRaf();
    };
  }, [cancelRaf]);

  return {
    isOpen,
    isRunning,
    isPaused,
    speedPxPerSec,
    atEnd,
    open,
    close,
    start,
    pause,
    resume,
    stop,
    setSpeed,
    increaseSpeed,
    decreaseSpeed,
  };
}

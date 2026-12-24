import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

/** The size of an element, kept up to date. */
export function useSize<T extends HTMLElement>(): [RefObject<T | null>, { width: number; height: number } | null] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setSize((old) => (old && old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => window.matchMedia(query).matches,
  );
}

export const useCalm = () => useMedia('(prefers-reduced-motion: reduce)');

/** Counts from the last value to the next, so a total can be watched adding up. */
export function useCountUp(target: number, milliseconds: number): number {
  const calm = useCalm();
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (calm || milliseconds <= 0 || from.current === target) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const first = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const part = Math.min(1, (now - start) / milliseconds);
      from.current = Math.round(first + (target - first) * part);
      setValue(from.current);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, milliseconds, calm]);
  return value;
}

/** Runs a callback every second while `active`. */
export function useEverySecond(active: boolean, tick: () => void): void {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => latest.current(), 1000);
    return () => clearInterval(timer);
  }, [active]);
}

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

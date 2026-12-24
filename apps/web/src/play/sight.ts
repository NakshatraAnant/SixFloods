import { useEffect } from 'react';
import { useCalm } from '../parts/hooks.ts';
import { usePlay } from './context.tsx';

/** A stretch of an element, in pixels from its top. */
export interface Stretch {
  from: number;
  to: number;
}

/**
 * On a phone, scrolls the page just enough that part of `box` is neither under the band along the top
 * nor behind the dock. If both ends cannot fit, the top end wins. It runs whenever `stretch` changes.
 */
export function useKeepInSight(box: () => Element | null, stretch: Stretch | null): void {
  const { dock } = usePlay();
  const calm = useCalm();
  const from = stretch?.from;
  const to = stretch?.to;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `box` only looks an element up
  useEffect(() => {
    if (!dock || from === undefined || to === undefined) return;
    // The dock takes its new height first.
    const frame = requestAnimationFrame(() => {
      const element = box();
      if (!element) return;
      const { top } = element.getBoundingClientRect();
      const ceiling = (document.querySelector('.status h1')?.getBoundingClientRect().bottom ?? 0) + 8;
      const floor = dock.getBoundingClientRect().top - 8;
      let by = Math.max(0, top + to - floor);
      if (top + from - by < ceiling) by = top + from - ceiling;
      if (Math.abs(by) > 2) window.scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [dock, from, to, calm]);
}

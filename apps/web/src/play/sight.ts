import { type RefObject, useEffect } from 'react';
import { useCalm } from '../parts/hooks.ts';
import { useCompact, usePlay } from './context.tsx';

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

/**
 * On a desk, scrolls the column beside the board just enough that all of `box` stands clear of the bar at its foot.
 * If it cannot all fit, its top wins. It runs whenever `key` changes to something new.
 */
export function useKeepInPanel(box: RefObject<HTMLElement | null>, key: string | number | null): void {
  const compact = useCompact();
  const calm = useCalm();
  useEffect(() => {
    if (compact || key === null) return;
    // The bar at the foot takes its place first.
    const frame = requestAnimationFrame(() => {
      const panel = box.current?.closest('.play-side');
      if (!box.current || !panel) return;
      const { top, bottom } = box.current.getBoundingClientRect();
      const edge = panel.getBoundingClientRect();
      const bar = panel.querySelector('.confirm-bar, .hand-bar')?.getBoundingClientRect();
      const floor = Math.min(edge.bottom, bar?.top ?? edge.bottom) - 8;
      const by = Math.min(Math.max(0, bottom - floor), top - edge.top - 8);
      if (Math.abs(by) > 2) panel.scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [compact, key, calm, box]);
}

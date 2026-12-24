import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useCompact, usePlay } from './context.tsx';

/**
 * What must stay in reach. On a phone it sits in a dock at the foot of the screen, under the board.
 * On wider screens it stays where it is written.
 */
export function Foot({ children }: { children: ReactNode }) {
  const { dock } = usePlay();
  if (!useCompact()) return children;
  return dock ? createPortal(children, dock) : null;
}

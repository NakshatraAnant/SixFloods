import type { ReactNode } from 'react';
import { useGameRules } from '../play/context.tsx';
import { openRule } from './opened.ts';

/** A word from the game that opens its rule. `rule` is the id of a section in the rulebook. */
export function Term({ rule, children }: { rule: string; children: ReactNode }) {
  const rules = useGameRules();
  return (
    <button type="button" className="term" onClick={() => openRule(rule, rules)}>
      {children}
    </button>
  );
}

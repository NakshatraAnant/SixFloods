import { GUILD, prophecy, type GuildId, type ProphecyId, type Rules } from '@game/data';
import { CurrentFace, GrainIcon, MouthMap } from '@game/ui';
import type { ReactNode } from 'react';

/** A prophecy as it is held: the six mouths with the ones it names filled in. */
export function ProphecyCard({ id, rules, state }: { id: ProphecyId; rules: Rules; state?: 'fulfilled' | 'missed' }) {
  const card = prophecy(id);
  return (
    <div className={`prophecy-card ${state ?? ''}`}>
      <p className="card-title">
        {card.name}
        <span className="card-points">{card.points(rules)}</span>
      </p>
      <MouthMap mouths={card.mouths} size="100%" />
      <p className="card-text">{state ? (state === 'fulfilled' ? 'Came true.' : 'Did not come true.') : card.text(rules)}</p>
    </div>
  );
}

export function GuildFace({ id, rules, children }: { id: GuildId; rules: Rules; children?: ReactNode }) {
  const card = GUILD[id];
  return (
    <>
      <span className="card-title">
        {card.name}
        <span className="card-cost">
          {card.cost(rules)}
          <GrainIcon size={15} label="grain" />
        </span>
      </span>
      <span className="card-when">{card.when}</span>
      <span className="card-text">{card.text(rules)}</span>
      {children}
    </>
  );
}

/** Cards of the same strength, stacked with a count. */
export function stacks(cards: number[]): { strength: number; count: number }[] {
  const result: { strength: number; count: number }[] = [];
  for (const strength of [...cards].sort((a, b) => a - b)) {
    const last = result[result.length - 1];
    if (last?.strength === strength) last.count++;
    else result.push({ strength, count: 1 });
  }
  return result;
}

export function HandStacks({ cards }: { cards: number[] }) {
  if (cards.length === 0) return <p className="note">No Current cards in hand.</p>;
  return (
    <ul className="hand" aria-label="Your Current cards">
      {stacks(cards).map(({ strength, count }) => (
        <li key={strength} className="stack">
          <CurrentFace strength={strength} title={count > 1 ? `Strength ${strength}, ${count} cards` : `Strength ${strength}`} />
          {count > 1 && <span className="copies">×{count}</span>}
        </li>
      ))}
    </ul>
  );
}

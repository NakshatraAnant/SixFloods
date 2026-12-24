import { count, SIDE_NAMES, TIER_NUMERALS, tierName } from '@game/data';
import { CurrentFace } from '@game/ui';
import { useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { usePlay } from './context.tsx';
import { Foot } from './Foot.tsx';
import { FaceDown } from './RiverPanel.tsx';

/** Choosing which cards to let go when the hand is over its limit. */
export function DiscardPanel() {
  const { session, shown } = usePlay();
  const { view, seat } = shown;
  const [chosen, setChosen] = useState<number[]>([]);
  if (seat === null || !view.own) return null;
  const hand = view.own.hand;
  const over = hand.length - view.rules.handLimit;
  const toggle = (at: number) =>
    setChosen((now) => (now.includes(at) ? now.filter((i) => i !== at) : now.length < over ? [...now, at] : now));
  const cards = chosen.map((at) => hand[at]!);
  return (
    <Foot>
      <ul className="hand discard" aria-label="Choose cards to discard">
        {hand.map((strength, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: equal cards are told apart only by their place
          <li key={at} className="stack">
            <button
              type="button"
              className={chosen.includes(at) ? 'hand-card held' : 'hand-card'}
              aria-pressed={chosen.includes(at)}
              aria-label={`Card of strength ${strength}`}
              onClick={() => toggle(at)}
            >
              <CurrentFace strength={strength} />
            </button>
          </li>
        ))}
      </ul>
      <div className="button-row end">
        <Button
          tone="main"
          why={cards.length === over ? null : `Choose ${count(over - cards.length, cards.length === 0 ? 'card' : 'more card')}.`}
          onClick={() => session.act({ type: 'discard', seat, cards })}
        >
          Discard {count(over, 'card')}
        </Button>
      </div>
    </Foot>
  );
}

/** Yalde's power: one card that is still face down may be turned round. */
export function TurnCardPanel() {
  const { session, shown } = usePlay();
  const { view, seat } = shown;
  if (seat === null || !view.own) return null;
  const { commit } = view.own;
  return (
    <>
      <Foot>
        <ul className="turn-cards">
          {commit.cards.map((card, i) => {
            if (!card || i < view.course.length) return null;
            const to = card.side === 'W' ? 'E' : 'W';
            return (
              <li key={TIER_NUMERALS[i]}>
                <button type="button" className="turn-card" onClick={() => session.act({ type: 'turnCard', seat, tier: i + 1 })}>
                  <CurrentFace strength={card.strength} side={card.side} />
                  <span>
                    Turn the {card.strength} on {tierName(i + 1)} to push {SIDE_NAMES[to]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Button onClick={() => session.act({ type: 'skip', seat })}>Leave them all</Button>
      </Foot>
      <FaceDown />
    </>
  );
}

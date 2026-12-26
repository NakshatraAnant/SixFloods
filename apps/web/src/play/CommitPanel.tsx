import { count, districtAt, districtName, listOf, SIDE_NAMES, TIER_COUNT, TIER_NUMERALS, tierName, type Side } from '@game/data';
import { courseValue, hasPower, projectCourse, tierPulls, type Action, type ProjectedTier, type PushPart } from '@game/engine';
import { CurrentFace, SluiceIcon } from '@game/ui';
import { useMemo, useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Term } from '../rules/Term.tsx';
import { stacks } from './cards.tsx';
import { usePlay } from './context.tsx';
import { Foot } from './Foot.tsx';
import { Pledges } from './ParleyPanel.tsx';
import { useKeepInPanel, useKeepInSight } from './sight.ts';

/** What the player is half way through: a card in the fingers, or a place chosen first. */
type Aim = { card: number } | { tier: number; side: Side } | null;

/** The heart of the game: up to one card on each tier, west or east, changed freely until locked. */
export function CommitPanel() {
  const { session, shown, you, extras } = usePlay();
  const { view, seat } = shown;
  const own = view.own;
  const [aim, setAim] = useState<Aim>(null);
  const [message, setMessage] = useState<string | null>(null);
  const plan = useMemo(() => (seat === null || !own ? [] : projectCourse(view, seat, own.commit)), [view, seat, own]);
  const rows = useRef<HTMLOListElement>(null);
  // Once a card is in the fingers, the tiers it could go to must be on the screen.
  const height = rows.current?.getBoundingClientRect().height ?? 300;
  useKeepInSight(() => rows.current, aim ? { from: 0, to: height } : null);
  const placed = own?.commit.cards.filter(Boolean).length ?? 0;
  useKeepInPanel(rows, aim || placed > 0 ? `${aim ? 'aiming' : 'placed'} ${placed}` : null);
  if (!own) return null;
  if (seat === null) return <LockedPlan />;

  const act = (action: Action) => setMessage(session.act(action));
  const put = (tier: number, strength: number, side: Side) => {
    act({ type: 'putCard', seat, tier, strength, side });
    setAim(null);
  };
  const tapSide = (tier: number, side: Side) => {
    const there = own.commit.cards[tier - 1];
    if (aim && 'card' in aim) put(tier, aim.card, side);
    else if (there) {
      if (there.side !== side) put(tier, there.strength, side);
      else setMessage(`Your ${there.strength} already points ${SIDE_NAMES[side]}.`);
    } else {
      setAim({ tier, side });
      setMessage(null);
    }
  };
  const tapCard = (strength: number) => {
    setMessage(null);
    if (aim && 'tier' in aim) put(aim.tier, strength, aim.side);
    else setAim(aim && 'card' in aim && aim.card === strength ? null : { card: strength });
  };

  const course = plan.map((tier) => tier.position);
  const worth = courseValue(view, seat, course);
  const brings = [worth.grain > 0 ? `${worth.grain} grain` : '', worth.points > 0 ? count(worth.points, 'point') : ''].filter(Boolean);
  const kesh = hasPower(view, seat, 'kesh');
  const prompt =
    message ??
    (aim && 'card' in aim
      ? `Now choose a tier, and west or east, for your ${aim.card}.`
      : aim && 'tier' in aim
        ? `Now choose a card to push ${tierName(aim.tier)} ${SIDE_NAMES[aim.side]}.`
        : placed === 0
          ? 'Choose a card, then where it pushes.'
          : 'Tap a card to take it back, the other side to turn it.');

  return (
    <div className="commit">
      <Pledges />
      <div className="commit-head" aria-hidden="true">
        <span />
        <span>Push west</span>
        <span>Your card</span>
        <span>Push east</span>
        <span>{extras.simple ? '' : 'Pull so far'}</span>
      </div>
      <ol className="commit-rows" ref={rows}>
        {Array.from({ length: TIER_COUNT }, (_, i) => (
          <CommitRow
            key={TIER_NUMERALS[i]}
            tier={i + 1}
            projected={plan[i]!}
            card={own.commit.cards[i] ?? null}
            sluice={kesh && own.commit.sluice === i + 1}
            lit={aim !== null && 'card' in aim ? 'both' : aim && 'tier' in aim && aim.tier === i + 1 ? aim.side : null}
            onSide={(side) => tapSide(i + 1, side)}
            onTakeBack={() => act({ type: 'takeBack', seat, tier: i + 1 })}
          />
        ))}
      </ol>
      {kesh && (
        <fieldset className="sluice-picker">
          <legend>
            <SluiceIcon size={18} /> Sluice marker, pushes {view.rules.keshSluice} harder
          </legend>
          <div className="choice-row">
            {TIER_NUMERALS.map((numeral, i) => {
              const on = own.commit.sluice === i + 1;
              const empty = !own.commit.cards[i];
              return (
                <label key={numeral} className={`choice${on ? ' on' : ''}${empty ? ' off' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={empty}
                    onChange={() => act({ type: 'sluice', seat, tier: on ? null : i + 1 })}
                    aria-label={`Sluice marker on ${tierName(i + 1)}`}
                  />
                  {numeral}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {!extras.simple && (
        <>
          <p className="projection-text">
            If nobody else pushed, the river would reach the sea at {districtName(districtAt(TIER_COUNT, course[TIER_COUNT - 1] ?? 0))} and
            bring {seat === you ? 'you' : view.players[seat]!.name} {brings.length > 0 ? listOf(brings) : 'nothing'}
            {worth.lost > 0 ? `, taking ${count(worth.lost, 'steading')}` : ''}. The dotted line shows it.
          </p>
          <details className="more-help">
            <summary>What is the pull so far?</summary>
            <p>
              The <Term rule="old-bed">old bed</Term> and the <Term rule="levees">levees</Term> push too. The small arrows show how hard, at
              each place the river could arrive from, west to east. The box marks where it would arrive if nobody else pushed.
            </p>
          </details>
        </>
      )}
      <Foot>
        <div className="hand-bar">
          <p className="prompt" role="status">
            {prompt}
          </p>
          <div className="hand-row">
            <ul className="hand" aria-label="Your Current cards">
              {stacks(own.hand).map(({ strength, count: copies }) => {
                const held = aim !== null && 'card' in aim && aim.card === strength;
                return (
                  <li key={strength} className="stack">
                    <button
                      type="button"
                      className={held ? 'hand-card held' : 'hand-card'}
                      aria-pressed={held}
                      aria-label={`Card of strength ${strength}${copies > 1 ? `, ${copies} of them` : ''}`}
                      onClick={() => tapCard(strength)}
                    >
                      <CurrentFace strength={strength} />
                      {copies > 1 && <span className="copies">×{copies}</span>}
                    </button>
                  </li>
                );
              })}
              {own.hand.length === 0 && <li className="note">Your hand is empty.</li>}
            </ul>
            <Button tone="main" onClick={() => act({ type: 'lock', seat })}>
              {placed === 0 ? 'Lock no cards' : `Lock ${count(placed, 'card')}`}
            </Button>
          </div>
        </div>
      </Foot>
    </div>
  );
}

const pullWords = (parts: PushPart[]) =>
  parts.filter((part) => part.kind !== 'card').map((part) => `${part.kind === 'oldBed' ? 'old bed' : 'levee'} ${part.strength}`);

function CommitRow({
  tier,
  projected,
  card,
  sluice,
  lit,
  onSide,
  onTakeBack,
}: {
  tier: number;
  projected: ProjectedTier;
  card: { strength: number; side: Side } | null;
  /** Whether Kesh's marker is here. */
  sluice: boolean;
  lit: Side | 'both' | null;
  onSide: (side: Side) => void;
  onTakeBack: () => void;
}) {
  const { shown } = usePlay();
  const sideButton = (side: Side) => {
    const pulls = pullWords(side === 'W' ? projected.west.parts : projected.east.parts);
    const on = card?.side === side;
    return (
      <button
        type="button"
        className={`push ${side === 'W' ? 'west' : 'east'}${on ? ' on' : ''}${lit === 'both' || lit === side ? ' lit' : ''}`}
        aria-pressed={on}
        onClick={() => onSide(side)}
      >
        <strong>
          <span className="unseen">{tierName(tier)} </span>
          {side === 'W' ? 'West' : 'East'}
        </strong>
        <span className="pull">{pulls.join(', ')}</span>
      </button>
    );
  };
  return (
    <li className="commit-row">
      <span className="tier-numeral" aria-hidden="true">
        {TIER_NUMERALS[tier - 1]}
      </span>
      {sideButton('W')}
      {card ? (
        <button
          type="button"
          className="slot-card"
          aria-label={`Your ${card.strength}, pointing ${SIDE_NAMES[card.side]} in ${tierName(tier)}. Take it back.`}
          onClick={onTakeBack}
        >
          <CurrentFace strength={card.strength} side={card.side} />
          {sluice && <span className="sluice-mark">+{shown.view.rules.keshSluice}</span>}
        </button>
      ) : (
        <span className="slot-empty" aria-hidden="true" />
      )}
      {sideButton('E')}
      <PullStrip tier={tier} at={projected.above} />
    </li>
  );
}

/** The pull of old bed and levees at every place the river could come from, west to east. */
function PullStrip({ tier, at }: { tier: number; at: number }) {
  const { shown } = usePlay();
  const pulls = tierPulls(shown.view, tier);
  const says = pulls
    .filter((pull) => pull.net !== 0)
    .map(
      (pull) =>
        `from ${tier === 1 ? 'the Head' : districtName(districtAt(tier - 1, pull.above))} ${Math.abs(pull.net)} ${pull.net < 0 ? 'west' : 'east'}`,
    );
  return (
    <span
      className="pull-strip"
      role="img"
      aria-label={says.length > 0 ? `Pull in ${tierName(tier)}: ${says.join(', ')}` : `No pull in ${tierName(tier)}`}
    >
      {pulls.map((pull) => (
        <span key={pull.above} className={`junction${pull.above === at ? ' here' : ''}${pull.net < 0 ? ' w' : pull.net > 0 ? ' e' : ''}`}>
          {pull.net === 0 ? '' : Math.abs(pull.net)}
        </span>
      ))}
    </span>
  );
}

/** After locking, while others are still choosing. */
function LockedPlan() {
  const { shown } = usePlay();
  const own = shown.view.own;
  if (!own) return null;
  return (
    <ol className="locked-plan" aria-label="Your locked cards">
      {own.commit.cards.map((card, i) => (
        <li key={TIER_NUMERALS[i]}>
          <span className="tier-numeral">{TIER_NUMERALS[i]}</span>
          {card ? (
            <CurrentFace strength={card.strength} side={card.side} title={`${card.strength}, ${SIDE_NAMES[card.side]}`} />
          ) : (
            <span className="slot-empty">None</span>
          )}
          {own.commit.sluice === i + 1 && <SluiceIcon size={18} label="Sluice marker" />}
        </li>
      ))}
    </ol>
  );
}

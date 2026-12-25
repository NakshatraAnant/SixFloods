import { capital, count, districtAt, districtName, listOf, SIDE_NAMES, type Side, TIER_COUNT, TIER_NUMERALS, tierName } from '@game/data';
import {
  courseValue,
  describeReason,
  type GameEvent,
  type PlayerView,
  type ProjectedTier,
  partStrength,
  projectCourse,
  type PushSide,
  type Telling,
  type TierReveal,
} from '@game/engine';
import { CurrentFace } from '@game/ui';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { TIER_BEATS } from '../game/pacing.ts';
import { type Moment, type Shown, useShown } from '../game/session.ts';
import { Button } from '../parts/Button.tsx';
import { useCountUp } from '../parts/hooks.ts';
import type { Choice } from '../play/choice.ts';
import { type Play, PlayProvider } from '../play/context.tsx';
import { SeatChip } from '../play/SeatChip.tsx';
import { Stage } from '../play/Stage.tsx';
import { Link } from '../router.tsx';
import { pace } from '../settings.ts';
import { DemoGame, YOU } from './demoGame.ts';

const nothing = () => undefined;
/** On this board a visitor chooses nothing but a direction. */
const NO_CHOICE: Choice = {
  mode: null,
  district: null,
  from: null,
  draft: null,
  refusal: null,
  legal: null,
  ghost: null,
  chooseMode: nothing,
  pick: nothing,
  propose: nothing,
  confirm: nothing,
  undo: nothing,
};

/** One thing to know in each flood, said when it starts to matter. */
const LEADS = [
  "Choose where the river goes, tier by tier. Three rivals choose too, and nobody sees anybody's cards.",
  "The cards that won are spent. The pale channel is last year's bed, and the river leans back towards it.",
  'The river leaves silt where it floods. Golden land pays more to whoever lives on it.',
  'This is the last flood. After it, the points decide who wins.',
];

/** The first screen: the real board and the real rules, with the pushing left to the visitor. */
export function PushDemo() {
  const [game] = useState(() => new DemoGame());
  useEffect(() => () => game.close(), [game]);
  const shown = useShown(game);
  const { view } = shown;
  const [refusal, setRefusal] = useState<string | null>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const choosing = shown.seat === YOU;
  const finished = view.phase === 'finished';

  const telling: Telling = useMemo(
    () => ({ names: view.players.map((player) => player.name), rules: view.rules, you: YOU }),
    [view.players, view.rules],
  );
  const plan = useMemo(() => (choosing && view.own ? projectCourse(view, YOU, view.own.commit) : null), [view, choosing]);
  // The two places the river can turn to next glow, from the top of the board down, while there is a card to push with.
  const next = view.own && view.own.hand.length > 0 ? view.own.commit.cards.indexOf(null) : -1;
  const choice = useMemo((): Choice => {
    const from = plan?.[next];
    return {
      ...NO_CHOICE,
      legal: from ? new Set([districtAt(next + 1, from.above), districtAt(next + 1, from.above + 1)]) : null,
      pick: (district) => choosing && setRefusal(game.pushTo(district)),
    };
  }, [game, choosing, plan, next]);
  const play: Play = { session: game, shown, choice, telling, you: YOU, explain: nothing, extras: {} };

  /** The button just pressed goes away, so the one that takes its place gets the focus. */
  const press = (act: () => void) => () => {
    setRefusal(null);
    act();
    requestAnimationFrame(() => buttons.current?.querySelector('button')?.focus({ preventScroll: true }));
  };

  return (
    <PlayProvider value={play}>
      <section className="demo" aria-labelledby="demo-title" data-phase={choosing ? 'choose' : shown.resting ? 'rest' : 'run'}>
        <header className="demo-head">
          <div className="demo-title">
            <h1 id="demo-title">Push the river</h1>
            <p>
              Flood {view.flood} of {view.config.floods}
            </p>
          </div>
          <p className="demo-lead">{LEADS[view.flood - 1]}</p>
          <Table view={view} />
        </header>
        <div className="demo-table">
          <Stage />
          <ol className="levers">
            {TIER_NUMERALS.map((numeral, i) => (
              <Lever
                key={numeral}
                tier={i + 1}
                view={view}
                moment={shown.moment}
                projected={plan?.[i] ?? null}
                next={i === next}
                onPush={(side) => setRefusal(game.push(i + 1, side))}
              />
            ))}
          </ol>
        </div>
        <div className="demo-foot">
          <p role="status">{refusal ?? (plan ? <Forecast view={view} plan={plan} /> : <Outcome shown={shown} aim={game.aim} />)}</p>
          <div className="button-row" ref={buttons}>
            {choosing && (
              <Button tone="main" onClick={press(game.run)}>
                Let the river run
              </Button>
            )}
            {!choosing && !shown.resting && <Button onClick={game.skip}>Skip to the end</Button>}
            {shown.resting && !finished && (
              <Button tone="main" onClick={press(game.goOn)}>
                Next flood
              </Button>
            )}
            {finished && (
              <>
                <Button onClick={press(game.again)}>Push again</Button>
                <Link to="/learn" className="button main">
                  Learn the whole game
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
    </PlayProvider>
  );
}

/** Who is at the table, and their points. */
function Table({ view }: { view: PlayerView }) {
  return (
    <ul className="demo-players" aria-label="Players and points">
      {view.players.map((player, seat) => (
        <li key={player.name} className={seat === YOU ? 'you' : undefined}>
          <SeatChip house={player.house} size={20} />
          {player.name} <b>{player.points}</b>
        </li>
      ))}
    </ul>
  );
}

const revealIn = (moment: Moment | null) =>
  moment?.events.find((event): event is Extract<GameEvent, { type: 'tierResolved' }> => event.type === 'tierResolved')?.reveal;

/** The visitor's card in a tier, whether it still lies there or the river has already passed. */
function yourCard(view: PlayerView, tier: number, reveal: TierReveal | undefined): { strength: number; side: Side } | null {
  if (!reveal) return view.own?.commit.cards[tier - 1] ?? null;
  const among = (push: PushSide) => push.parts.find((part) => part.kind === 'card' && part.seat === YOU);
  const [west, east] = [among(reveal.west), among(reveal.east)];
  if (west) return { strength: west.strength, side: 'W' };
  return east ? { strength: east.strength, side: 'E' } : null;
}

/** One tier: which way the visitor pushes it, then how hard everyone did. Beside the board it sits level with its tier. */
function Lever({
  tier,
  view,
  moment,
  projected,
  next,
  onPush,
}: {
  tier: number;
  view: PlayerView;
  moment: Moment | null;
  /** What pulls the river here already. Null once everyone has locked. */
  projected: ProjectedTier | null;
  /** The next tier to choose for. */
  next: boolean;
  onPush: (side: Side) => void;
}) {
  const live = revealIn(moment);
  const turning = live?.tier === tier ? live : undefined;
  const reveal = projected ? undefined : (turning ?? view.reveals.find((each) => each.flood === view.flood && each.tier === tier));
  const beat = turning && moment ? moment.beat : TIER_BEATS.settled;
  const card = yourCard(view, tier, reveal);
  const strongest = Math.max(0, ...(view.own?.hand ?? []));

  const half = (side: Side) => {
    const place = side === 'W' ? 'west' : 'east';
    if (projected) {
      const pulls = projected[place].parts.filter((part) => part.kind !== 'card');
      const on = card?.side === side;
      return (
        <button type="button" className={`push ${place}${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPush(side)}>
          <strong>
            <span className="unseen">Push {tierName(tier)} </span>
            {capital(place)}
          </strong>
          <span className="pull">{pulls.map((part) => `${part.kind === 'oldBed' ? 'old bed' : 'levee'} ${part.strength}`).join(', ')}</span>
        </button>
      );
    }
    const settled = reveal && beat >= TIER_BEATS.settled;
    return (
      <span className={`push shown ${place}${settled ? (reveal.side === side ? ' won' : ' lost') : ''}`}>
        {reveal && beat >= TIER_BEATS.turned && <Pushes push={reveal[place]} counted={beat >= TIER_BEATS.counted} view={view} />}
      </span>
    );
  };

  return (
    <li className={projected && next ? 'lever next' : 'lever'} style={{ '--tier': tier } as CSSProperties}>
      <span className="tier-numeral" aria-hidden="true">
        {TIER_NUMERALS[tier - 1]}
      </span>
      {half('W')}
      {card ? (
        <CurrentFace strength={card.strength} side={card.side} title={`Your ${card.strength}, pushing ${SIDE_NAMES[card.side]}`} />
      ) : (
        <span className="slot-empty" aria-hidden="true">
          {projected && strongest > 0 ? strongest : ''}
        </span>
      )}
      {half('E')}
    </li>
  );
}

/** Everything that pushed one way, and what it adds up to. */
function Pushes({ push, counted, view }: { push: PushSide; counted: boolean; view: PlayerView }) {
  const total = useCountUp(counted ? push.total : 0, 300 * pace());
  return (
    <>
      <strong className="lever-total">{total}</strong>
      <span className="lever-parts">
        {push.parts.map((part) =>
          part.kind === 'card' ? (
            <span key={part.seat}>
              <SeatChip house={view.players[part.seat]!.house} size={16} />
              <span className="unseen">{view.players[part.seat]!.name} </span>
              {partStrength(part)}
            </span>
          ) : (
            <span key={part.kind}>
              {part.kind === 'oldBed' ? 'old bed' : 'levee'} {part.strength}
            </span>
          ),
        )}
      </span>
    </>
  );
}

/** What a course does for the visitor, as the end of a sentence that starts with the river. */
function effect({ grain, points, lost }: { grain: number; points: number; lost: number }, happened: boolean): string {
  const parts = [
    grain > 0 && `${happened ? 'brought' : 'bring'} you ${grain} grain`,
    points > 0 && `${happened ? 'scored' : 'score'} you ${count(points, 'point')} on stilts`,
    lost > 0 && `${happened ? 'took' : 'take'} ${lost === 1 ? 'one' : lost} of your houses`,
  ].filter((part) => part !== false);
  return parts.length > 0 ? listOf(parts) : `${happened ? 'missed' : 'miss'} all your houses`;
}

/** What the visitor's own pushes would lead to. */
function Forecast({ view, plan }: { view: PlayerView; plan: ProjectedTier[] }) {
  const course = plan.map((tier) => tier.position);
  const { grain, points, lost } = courseValue(view, YOU, course);
  const onStilts = points - lost * view.rules.lostSteadingPoints;
  return <>If nobody else pushed, the river would {effect({ grain, points: onStilts, lost }, false)}.</>;
}

/** What the river is doing, and at the end what it did. */
function Outcome({ shown, aim }: { shown: Shown; aim: readonly number[] }) {
  const { view, moment, resting, harvest } = shown;
  if (!resting) {
    const reveal = moment?.settled ? revealIn(moment) : undefined;
    return <>{reveal ? describeReason(reveal) : 'The river is on its way.'}</>;
  }
  const brought = { grain: 0, points: 0, lost: 0 };
  for (const event of harvest) {
    if (event.type === 'grain' && event.seat === YOU) brought.grain += event.amount;
    if (event.type === 'stilthouseScored' && event.seat === YOU) brought.points += event.points;
    if (event.type === 'steadingLost' && event.seat === YOU) brought.lost++;
  }
  const mouth = (course: readonly number[] | undefined) => districtName(districtAt(TIER_COUNT, course?.[TIER_COUNT - 1] ?? 0));
  const [wanted, reached] = [mouth(aim), mouth(view.courses.at(-1))];
  return (
    <>
      {wanted === reached
        ? `The river reached the sea where you pushed it, at ${reached}.`
        : `You pushed for ${wanted}, but the river came out at ${reached}.`}{' '}
      It {effect(brought, true)}. {view.phase === 'finished' && <Ending view={view} />}
    </>
  );
}

function Ending({ view }: { view: PlayerView }) {
  const points = view.players.map((player) => player.points);
  const mine = points[YOU]!;
  const ahead = points.filter((each) => each > mine).length;
  return (
    <strong>
      {['You win', 'You come second', 'You come third', 'You come last'][ahead]} with {count(mine, 'point')}.
    </strong>
  );
}

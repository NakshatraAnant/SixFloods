import { capital, count, districtName, listOf, SIDE_NAMES, TIER_NUMERALS, tierName, type Side } from '@game/data';
import { describeReason, partStrength, type GameEvent, type PushPart, type PushSide, type Seat, type TierReveal } from '@game/engine';
import { CurrentBack, CurrentFace, PauseIcon, PlayIcon, SealIcon, SkipIcon, StepIcon } from '@game/ui';
import { TIER_BEATS } from '../game/pacing.ts';
import { Button } from '../parts/Button.tsx';
import { useCountUp } from '../parts/hooks.ts';
import { Term } from '../rules/Term.tsx';
import { pace } from '../settings.ts';
import { useNaming, usePlay } from './context.tsx';
import { Foot } from './Foot.tsx';
import { SeatChip } from './SeatChip.tsx';

type Judged = Extract<GameEvent, { type: 'pledgeJudged' }>;

/** The show: one tier at a time, the cards turn, the totals add up and the river bends. */
export function RiverPanel() {
  const { shown } = usePlay();
  const { view, moment } = shown;
  const live = moment?.events.find((event): event is Extract<GameEvent, { type: 'tierResolved' }> => event.type === 'tierResolved')?.reveal;
  const last = view.course.length > 0 ? view.reveals[view.reveals.length - 1] : undefined;
  const reveal = live ?? last;
  const beat = live && moment ? moment.beat : TIER_BEATS.settled;
  const judged = live && moment?.settled ? moment.events.filter((event): event is Judged => event.type === 'pledgeJudged') : [];
  return (
    <>
      {!reveal && <FaceDown />}
      <Foot>
        {reveal && <TierShow key={`${reveal.flood}-${reveal.tier}`} reveal={reveal} beat={beat} judged={judged} />}
        <ShowControls />
      </Foot>
      <TiersSoFar />
    </>
  );
}

/** Everyone has locked: which tiers hold a card, and nothing more. Tiers already turned are left out. */
export function FaceDown() {
  const { shown } = usePlay();
  const { view } = shown;
  if (!view.committed) return null;
  const tiers = TIER_NUMERALS.flatMap((_, i) => (i >= view.course.length ? [i] : []));
  return (
    <table className="face-down">
      <caption>Cards face down on the table</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="unseen">Player</span>
          </th>
          {tiers.map((tier) => (
            <th key={tier} scope="col">
              {TIER_NUMERALS[tier]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {view.committed.map((commit, seat) => (
          <tr key={view.players[seat]!.name}>
            <th scope="row">
              <SeatChip house={view.players[seat]!.house} size={20} spoken />
            </th>
            {tiers.map((i) => (
              <td key={i}>
                {commit.tiers[i] ? (
                  <CurrentBack house={view.players[seat]!.house} title={commit.sluice === i + 1 ? 'Card with the Sluice marker' : 'Card'} />
                ) : (
                  <span className="unseen">None</span>
                )}
                {commit.sluice === i + 1 && <span className="sluice-mark">+{view.rules.keshSluice}</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TierShow({ reveal, beat, judged }: { reveal: TierReveal; beat: number; judged: Judged[] }) {
  const { shown, telling, you, extras } = usePlay();
  const { who } = useNaming();
  const { view } = shown;
  const settled = beat >= TIER_BEATS.settled;
  const pushed = [...reveal.west.parts, ...reveal.east.parts].filter((part) => part.kind === 'card');
  /** "You and Joel spend your cards." */
  const cards = (seats: Seat[], verb: 'spend' | 'keep') => {
    if (seats.length === 0) return '';
    const mine = you !== null && seats.includes(you);
    const names = capital(listOf(seats.map((seat) => (seat === you ? 'you' : telling.names[seat]!))));
    if (seats.length === 1) return `${names} ${mine ? verb : `${verb}s`} the card.`;
    return `${names} ${verb} ${mine ? 'your' : 'their'} cards.`;
  };
  return (
    <section className="tier-show" aria-label={capital(tierName(reveal.tier))}>
      <div className="sides">
        <SideShow side="W" push={reveal.west} beat={beat} won={settled ? reveal.side === 'W' : null} />
        <SideShow side="E" push={reveal.east} beat={beat} won={settled ? reveal.side === 'E' : null} />
        {beat === TIER_BEATS.faceDown && (
          <div className="face-down-row" aria-hidden="true">
            {pushed.map((part) => part.kind === 'card' && <CurrentBack key={part.seat} house={view.players[part.seat]!.house} size={58} />)}
            {pushed.length === 0 && <p>No cards on {tierName(reveal.tier)}</p>}
          </div>
        )}
      </div>
      <div className="outcome" aria-live="polite">
        {settled && (
          <>
            <p className="reason">{describeReason(reveal)}</p>
            {!extras.simple && reveal.spent.length + reveal.kept.length > 0 && (
              <p className="note">
                {cards(reveal.spent, 'spend')} {cards(reveal.kept, 'keep')}
              </p>
            )}
            {judged.map(({ pledge }) => (
              <p key={pledge.id} className={`judged ${pledge.status}`}>
                <SealIcon house={view.players[pledge.from]!.house} size={26} />
                <span>
                  {pledge.status === 'kept'
                    ? `Pledge kept. The seal goes back to ${pledge.from === you ? 'you' : who(pledge.from)}.`
                    : `Pledge broken. ${who(pledge.to)} ${pledge.to === you ? 'keep' : 'keeps'} the seal, worth ${count(view.rules.sealPoints, 'point')} at the end.`}
                </span>
              </p>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function SideShow({ side, push, beat, won }: { side: Side; push: PushSide; beat: number; won: boolean | null }) {
  const turned = beat >= TIER_BEATS.turned;
  const standing = push.parts.reduce((sum, part) => sum + (part.kind === 'card' ? 0 : part.strength), 0);
  const total = useCountUp(beat >= TIER_BEATS.counted ? push.total : standing, 420 * pace());
  return (
    <div className={`side-show ${side === 'W' ? 'west' : 'east'}${won === null ? '' : won ? ' won' : ' lost'}`}>
      <p className="side-name">
        {capital(SIDE_NAMES[side])} <span>to {districtName(push.district)}</span>
      </p>
      <p className="side-total">{total}</p>
      <ul>
        {push.parts.map((part) => {
          if (part.kind === 'card' && !turned) return null;
          return (
            <Part
              key={part.kind === 'card' ? `card-${part.seat}` : part.kind === 'levee' ? `levee-${part.district}` : 'oldBed'}
              part={part}
              side={side}
            />
          );
        })}
      </ul>
    </div>
  );
}

function Part({ part, side }: { part: PushPart; side: Side }) {
  const { shown } = usePlay();
  const { who } = useNaming();
  const players = shown.view.players;
  if (part.kind === 'card') {
    return (
      <li className="part card-part">
        <span className="turning-card">
          <CurrentFace strength={part.strength} side={side} />
        </span>
        <span className="part-name">
          <SeatChip house={players[part.seat]!.house} size={18} />
          {who(part.seat)}
          {part.sluice > 0 && <strong className="sluice-mark">+{part.sluice}</strong>}
        </span>
      </li>
    );
  }
  return (
    <li className="part standing-part">
      <strong>{partStrength(part)}</strong>
      <Term rule={part.kind === 'oldBed' ? 'old-bed' : 'levees'}>
        {part.kind === 'oldBed' ? 'Old bed' : `Levee in ${districtName(part.district)}`}
      </Term>
    </li>
  );
}

/** Pause, step and skip, while the game is moving by itself. */
export function ShowControls() {
  const { session, shown } = usePlay();
  if (shown.resting || shown.seat !== null || shown.view.phase === 'finished') return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a toolbar, not a set of fields
    <div className="show-controls" role="group" aria-label="Playback">
      {shown.paused ? (
        <Button onClick={session.resume}>
          <PlayIcon size={18} /> Play
        </Button>
      ) : (
        <Button onClick={session.pause}>
          <PauseIcon size={18} /> Pause
        </Button>
      )}
      <Button onClick={session.step}>
        <StepIcon size={18} /> Step
      </Button>
      <Button onClick={session.skip}>
        <SkipIcon size={18} /> Skip
      </Button>
    </div>
  );
}

/** Each tier the river has passed, with the button that explains it. */
export function TiersSoFar() {
  const { shown, explain } = usePlay();
  const { view, moment } = shown;
  const pending = moment && !moment.settled && moment.events.some((event) => event.type === 'tierResolved');
  const reveals = view.reveals.filter((reveal) => reveal.flood === view.flood);
  if (reveals.length === 0) return null;
  return (
    <ol className="tiers-so-far" aria-label="The river's course this flood">
      {reveals.map((reveal, i) => {
        if (pending && i >= view.course.length) return null;
        const to = districtName(reveal.side === 'W' ? reveal.west.district : reveal.east.district);
        return (
          <li key={reveal.tier}>
            <button type="button" className="why-button" onClick={() => explain(reveal.tier)}>
              <span className="tier-numeral">{TIER_NUMERALS[reveal.tier - 1]}</span>
              <span className="to">{to}</span>
              <span className="ask">Why did the river go there?</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

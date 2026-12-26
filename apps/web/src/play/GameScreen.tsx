import { OMENS, PRODUCT_NAME } from '@game/data';
import { type Seat, type Telling, windOf } from '@game/engine';
import { WindIcon } from '@game/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { betweenFloods, type GameSession, useShown } from '../game/session.ts';
import { Button } from '../parts/Button.tsx';
import { useMedia, useTitle } from '../parts/hooks.ts';
import { useOpenedRule } from '../rules/opened.ts';
import { Term } from '../rules/Term.tsx';
import { CommitPanel } from './CommitPanel.tsx';
import { ConfirmBar } from './ConfirmBar.tsx';
import { CoverScreen } from './CoverScreen.tsx';
import { useChoice } from './choice.ts';
import { type Extras, type Play, PlayProvider, usePlay } from './context.tsx';
import { DistrictSheet } from './DistrictSheet.tsx';
import { EventLog } from './EventLog.tsx';
import { Foot } from './Foot.tsx';
import { FinalPanel, HarvestPanel } from './HarvestPanel.tsx';
import { Holdings } from './Holdings.tsx';
import { ParleyPanel } from './ParleyPanel.tsx';
import { Players } from './Players.tsx';
import { DiscardPanel, TurnCardPanel } from './PrivatePanels.tsx';
import { RiverPanel, ShowControls } from './RiverPanel.tsx';
import { Stage } from './Stage.tsx';
import { headline, omenTurned, omenWords, ruleFor } from './status.ts';
import { TopBand } from './TopBand.tsx';
import { usePauseToRead } from './usePauseToRead.ts';
import { WhyDialog } from './WhyDialog.tsx';
import { PowerPanel, SetupPanel, WorksPanel } from './WorksPanel.tsx';

export interface GameScreenProps {
  session: GameSession;
  /** The one player this screen belongs to, or null when people share it. */
  you: Seat | null;
  onAgain: () => void;
  onLeave: () => void;
  /** Pass-and-play only. */
  sharing?: { uncover: () => void; look: (seat: Seat) => void; hide: () => void };
  extras?: Extras;
}

const NOTHING: Extras = {};

const PRIVATE_PHASES = ['commit', 'discard', 'turnCard'];

export function GameScreen({ session, you, onAgain, onLeave, sharing, extras = NOTHING }: GameScreenProps) {
  const shown = useShown(session);
  const choice = useChoice(session, shown);
  usePauseToRead(session);
  const rule = useOpenedRule()?.id;
  useEffect(() => {
    if (rule) session.lookedUp(rule);
  }, [rule, session]);
  const [asked, setAsked] = useState<number | null>(null);
  const wide = useMedia('(min-width: 1100px)');
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const { view, cover, open } = shown;
  const side = useRef<HTMLDivElement>(null);
  const { seat } = shown;
  useEffect(() => {
    if (view.phase === 'finished') window.scrollTo(0, 0);
  }, [view.phase]);
  // A new step, and every new turn, is read from its headline.
  useEffect(() => {
    // Not while someone is in the middle of typing.
    const typing = document.activeElement instanceof HTMLInputElement && side.current?.contains(document.activeElement);
    if (!typing) side.current?.scrollTo(0, 0);
  }, [view.phase, seat]);
  useTitle(`${view.phase === 'finished' ? 'Final scores' : view.flood === 0 ? 'Setting up' : `Flood ${view.flood}`} | ${PRODUCT_NAME}`);

  const telling: Telling = useMemo(
    () => ({ names: view.players.map((player) => player.name), rules: view.rules, you }),
    [view.players, view.rules, you],
  );
  const play: Play = {
    session,
    shown,
    choice,
    telling,
    you,
    explain: setAsked,
    ...(wide ? {} : { dock }),
    ...(sharing ? { look: sharing.look } : {}),
    extras,
  };

  if (cover && sharing) {
    const player = view.players[cover.seat]!;
    return <CoverScreen cover={cover} name={player.name} house={player.house} onOpen={sharing.uncover} />;
  }

  const reveal = asked === null ? undefined : view.reveals.find((r) => r.tier === asked);
  const looking = sharing && open !== null && !PRIVATE_PHASES.includes(view.phase);

  return (
    <PlayProvider value={play}>
      {looking ? (
        <main className="looking">
          <h1>{view.players[open]!.name}, these are yours</h1>
          <Holdings />
          <Button tone="main" onClick={sharing.hide}>
            Hide my cards
          </Button>
        </main>
      ) : (
        <div className={view.phase === 'finished' ? 'game over' : 'game'} aria-busy={shown.sending || undefined}>
          <TopBand onLeave={onLeave} />
          <main className="table-top">
            <div className="play-side" ref={side}>
              <Status />
              <Players />
              <section className="panel" aria-label="Your choices">
                <Panel onAgain={onAgain} onLeave={onLeave} />
              </section>
              <ConfirmBar />
              {view.phase !== 'parley' && extras.talk}
              <EventLog />
            </div>
            <div className="board-side">
              <Stage />
              <Holdings />
            </div>
          </main>
          {!wide && <div className="dock" ref={setDock} />}
        </div>
      )}
      {reveal && <WhyDialog reveal={reveal} onClose={() => setAsked(null)} />}
    </PlayProvider>
  );
}

/** Says what is happening, whose turn it is and what can be done. */
function Status() {
  const { shown, telling, look, extras } = usePlay();
  const { view, seat, people } = shown;
  const { title, detail } = headline(shown, telling);
  const over = view.phase === 'finished' || betweenFloods(view);
  // While the omen is being turned over, the headline says all of this.
  const omen = over || omenTurned(shown) ? null : view.omen;
  const lookers = !look || over ? [] : view.phase === 'works' && seat !== null ? [seat] : view.phase === 'parley' ? people : [];
  return (
    <div className={seat !== null ? 'status yours' : 'status'}>
      <h1 aria-live="polite">{title}</h1>
      <p>
        {detail}{' '}
        <Term rule={ruleFor(shown)}>
          {view.phase === 'finished' ? 'How the end is scored' : 'Read the rule'}
          <span className="unseen">: {title}</span>
        </Term>
      </p>
      {extras.status}
      {omen && (
        <p className="omen-line">
          <WindIcon
            wind={windOf(view)}
            label={windOf(view) === 'W' ? 'Wind from the east, blowing west' : 'Wind from the west, blowing east'}
          />
          <span>
            <strong>{OMENS[omen].name}.</strong> {omenWords(omen, view.rules)} <Term rule="ties">About ties</Term>
          </span>
        </p>
      )}
      {look && lookers.length > 0 && (
        <div className="lookers">
          {lookers.map((s) => (
            <Button key={s} tone="quiet" onClick={() => look(s)}>
              {view.players[s]!.name}: look at my cards
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function Panel({ onAgain, onLeave }: { onAgain: () => void; onLeave: () => void }) {
  const { shown, extras } = usePlay();
  const { view, seat } = shown;
  if (betweenFloods(view)) return <HarvestPanel />;
  switch (view.phase) {
    case 'setup':
      return <SetupPanel />;
    case 'works':
      return seat === null ? <Watching /> : <WorksPanel />;
    case 'slide':
    case 'freeLevee':
      return seat === null ? <Watching /> : <PowerPanel />;
    case 'parley':
      return (
        <>
          {extras.parley}
          <ParleyPanel />
          <Looked />
        </>
      );
    case 'commit':
      return (
        <>
          <CommitPanel />
          <Looked />
        </>
      );
    case 'river':
      return <RiverPanel />;
    case 'turnCard':
      return seat === null ? <RiverPanel /> : <TurnCardPanel />;
    case 'beside':
    case 'under':
    case 'silt':
      return <HarvestPanel />;
    case 'discard':
      return seat === null ? <HarvestPanel /> : <DiscardPanel />;
    case 'finished':
      return <FinalPanel onAgain={onAgain} onLeave={onLeave} />;
    default:
      return null;
  }
}

/** While someone else is choosing, any district can still be looked up. */
function Watching() {
  const { choice } = usePlay();
  return (
    <>
      {choice.district === null && <p className="prompt">Tap any district to see who lives there and what the river would do.</p>}
      <Looked />
      <Foot>
        <ShowControls />
      </Foot>
    </>
  );
}

/** The district last tapped, if any. */
function Looked() {
  const { choice } = usePlay();
  if (choice.district === null) return null;
  return (
    <Foot>
      <DistrictSheet district={choice.district} />
    </Foot>
  );
}

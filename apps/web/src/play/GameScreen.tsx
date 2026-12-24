import { OMENS, PRODUCT_NAME } from '@game/data';
import { windOf, type Seat, type Telling } from '@game/engine';
import { WindIcon } from '@game/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { useShown, type GameSession } from '../game/session.ts';
import { Button } from '../parts/Button.tsx';
import { useMedia, useTitle } from '../parts/hooks.ts';
import { useChoice } from './choice.ts';
import { CommitPanel } from './CommitPanel.tsx';
import { ConfirmBar } from './ConfirmBar.tsx';
import { PlayProvider, usePlay, type Play } from './context.tsx';
import { CoverScreen } from './CoverScreen.tsx';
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
import { headline } from './status.ts';
import { TopBand } from './TopBand.tsx';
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
  /** Extra panels, such as the Parley clock at a shared table or the chat online. */
  parleyExtra?: ReactNode;
}

const PRIVATE_PHASES = ['commit', 'discard', 'turnCard'];

export function GameScreen({ session, you, onAgain, onLeave, sharing, parleyExtra }: GameScreenProps) {
  const shown = useShown(session);
  const choice = useChoice(session, shown);
  const [asked, setAsked] = useState<number | null>(null);
  const wide = useMedia('(min-width: 1100px)');
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const { view, cover, open } = shown;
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
        <div className={view.phase === 'finished' ? 'game over' : 'game'}>
          <TopBand onLeave={onLeave} />
          <main className="table-top">
            <div className="play-side">
              <Status />
              <Players />
              <section className="panel" aria-label="Your choices">
                <Panel onAgain={onAgain} onLeave={onLeave} parleyExtra={parleyExtra} />
              </section>
              <ConfirmBar />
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
  const { shown, telling, look } = usePlay();
  const { view, seat, people, resting } = shown;
  const { title, detail } = headline(shown, telling);
  const omen = view.omen && !resting && !['scoring', 'finished', 'setup'].includes(view.phase) ? OMENS[view.omen] : null;
  const lookers =
    !look || view.phase === 'finished' || resting
      ? []
      : view.phase === 'works' && seat !== null
        ? [seat]
        : view.phase === 'parley'
          ? people
          : [];
  return (
    <div className={seat !== null ? 'status yours' : 'status'}>
      <h1 aria-live="polite">{title}</h1>
      {detail && <p>{detail}</p>}
      {omen && (
        <p className="omen-line">
          <WindIcon
            wind={windOf(view)}
            label={windOf(view) === 'W' ? 'Wind from the east, blowing west' : 'Wind from the west, blowing east'}
          />
          <span>
            <strong>{omen.name}.</strong> {omen.text(view.rules)}
            {omen.kind === 'wind' ? '' : ` Ties go ${omen.wind === 'W' ? 'west' : 'east'}.`}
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

function Panel({ onAgain, onLeave, parleyExtra }: { onAgain: () => void; onLeave: () => void; parleyExtra?: ReactNode }) {
  const { shown } = usePlay();
  const { view, seat, resting } = shown;
  if (resting) return <HarvestPanel />;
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
          {parleyExtra}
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

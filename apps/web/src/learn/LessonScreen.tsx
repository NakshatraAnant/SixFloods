import { PRODUCT_NAME } from '@game/data';
import type { Telling } from '@game/engine';
import { MenuIcon, SoundIcon } from '@game/ui';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useShown } from '../game/session.ts';
import { sounds } from '../game/sound.ts';
import { Button } from '../parts/Button.tsx';
import { Dialog } from '../parts/Dialog.tsx';
import { useMedia, useTitle } from '../parts/hooks.ts';
import { type Choice, useChoice } from '../play/choice.ts';
import { CommitPanel } from '../play/CommitPanel.tsx';
import { ConfirmBar } from '../play/ConfirmBar.tsx';
import { type Extras, type Play, PlayProvider, usePlay } from '../play/context.tsx';
import { Foot } from '../play/Foot.tsx';
import { HarvestPanel } from '../play/HarvestPanel.tsx';
import { Holdings } from '../play/Holdings.tsx';
import { Players } from '../play/Players.tsx';
import { RiverPanel, ShowControls, TiersSoFar } from '../play/RiverPanel.tsx';
import { Stage } from '../play/Stage.tsx';
import { headline } from '../play/status.ts';
import { SpeedPicker } from '../play/TopBand.tsx';
import { usePauseToRead } from '../play/usePauseToRead.ts';
import { WhyDialog } from '../play/WhyDialog.tsx';
import { WorksPanel } from '../play/WorksPanel.tsx';
import { navigate } from '../router.tsx';
import { changeSettings, useSettings } from '../settings.ts';
import type { LessonGame, Place } from './lessonGame.ts';
import { LESSONS, type Step, YOU, YOUR_STEADINGS } from './lessons.ts';

/** In the practice flood there is only the board and the teacher. */
const FIRST_WITH_PANELS = LESSONS.findIndex((lesson) => lesson.title === 'Settle');

/** One lesson on the real table, with the teacher's words where a game has its headline. */
export function LessonScreen({ game }: { game: LessonGame }) {
  const shown = useShown(game);
  const place = useSyncExternalStore(game.subscribe, game.getPlace);
  const lesson = LESSONS[place.lesson]!;
  const step = lesson.steps[place.step]!;
  const [asked, setAsked] = useState<number | null>(null);
  const wide = useMedia('(min-width: 1100px)');
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const { view } = shown;
  const started = place.lesson >= FIRST_WITH_PANELS;
  useTitle(`${lesson.title} | Learn ${PRODUCT_NAME}`);

  usePauseToRead(game);

  const usual = useChoice(game, shown);
  const choice: Choice = {
    ...usual,
    ...(shown.seat === null ? { district: null, pick: game.tap } : {}),
    ...(step.task.do === 'tap' && !place.running ? { legal: new Set(YOUR_STEADINGS) } : {}),
  };
  const telling: Telling = useMemo(
    () => ({ names: view.players.map((player) => player.name), rules: view.rules, you: YOU }),
    [view.players, view.rules],
  );
  const extras: Extras = {
    simple: lesson.simple ?? false,
    ...(step.task.do === 'act' && step.task.offer ? { actions: step.task.offer } : {}),
  };
  const play: Play = { session: game, shown, choice, telling, you: YOU, explain: setAsked, ...(wide ? {} : { dock }), extras };

  // The words and the board belong together, so each new step starts from the top of the page.
  useEffect(() => {
    if (!wide) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [wide, place.lesson, place.step]);

  const reveal = asked === null ? undefined : view.reveals.find((each) => each.tier === asked);
  return (
    <PlayProvider value={play}>
      <div className="game lesson" data-waiting={!place.running || undefined}>
        <LessonBand game={game} place={place} />
        <main className="table-top">
          <div className="play-side">
            <div className="status">
              <h1>{lesson.title}</h1>
            </div>
            <Foot>
              {/* Always the first thing in the dock, whatever comes and goes after it. */}
              <div className="teacher-place">
                <Teacher key={`${place.lesson}-${place.step}`} game={game} place={place} step={step} />
              </div>
            </Foot>
            <section className="panel" aria-label="Your choices">
              <Panel place={place} />
            </section>
            <ConfirmBar />
            {started && <Players />}
          </div>
          <div className="board-side">
            <Stage />
            {started && <Holdings />}
          </div>
        </main>
        {!wide && <div className="dock" ref={setDock} />}
      </div>
      {reveal && <WhyDialog reveal={reveal} onClose={() => setAsked(null)} />}
    </PlayProvider>
  );
}

/** What the lesson says, and what it asks for. While the game runs by itself, what is happening. */
function Teacher({ game, place, step }: { game: LessonGame; place: Place; step: Step }) {
  const { shown, telling } = usePlay();
  const box = useRef<HTMLElement>(null);
  const { task } = step;
  const { running, answer, missed } = place;
  const begun = useRef(false);
  useEffect(() => {
    // The button just pressed is gone, so the next words take the focus. Not on arrival: the page starts at its top.
    if (begun.current || document.activeElement === document.body) box.current?.focus({ preventScroll: true });
    begun.current = true;
  }, []);

  if (running) {
    const { title, detail } = headline(shown, telling);
    return (
      <section className="teacher" ref={box} tabIndex={-1}>
        <p className="happening">{title}</p>
        {detail && <p>{detail}</p>}
      </section>
    );
  }
  const reply = task.do === 'answer' && answer !== null ? task.choices[answer]!.reply : null;
  return (
    <section className="teacher yours" ref={box} tabIndex={-1} aria-live="polite">
      <p>{reply ?? step.words(shown.view, shown.harvest)}</p>
      {missed && <p className="missed">{missed}</p>}
      {task.do === 'answer' && !reply && (
        <div className="answers">
          {task.choices.map(({ label }, i) => (
            <Button key={label} onClick={() => game.answer(i)}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {(task.do === 'press' || reply) && 'button' in task && (
        <div className="button-row end">
          <Button tone="main" onClick={game.press}>
            {task.button}
          </Button>
        </div>
      )}
    </section>
  );
}

/** The same panels as in a game, once the lessons have reached them. */
function Panel({ place }: { place: Place }) {
  const { shown } = usePlay();
  const { view, seat, harvest } = shown;
  if (place.lesson < FIRST_WITH_PANELS) return null;
  switch (view.phase) {
    case 'works':
      return seat === null ? <Controls /> : <WorksPanel />;
    case 'commit':
      return seat === null ? <Controls /> : <CommitPanel />;
    case 'river':
      return <RiverPanel />;
    case 'beside':
      return harvest.length === 0 ? <TiersSoFar /> : <HarvestPanel />;
    case 'under':
    case 'silt':
    case 'discard':
      return <HarvestPanel />;
    case 'omen':
      return view.flood > 0 ? <HarvestPanel /> : null;
    default:
      return null;
  }
}

function Controls() {
  return (
    <Foot>
      <ShowControls />
    </Foot>
  );
}

/** How far along the learner is, and the way out. */
function LessonBand({ game, place }: { game: LessonGame; place: Place }) {
  const { sound } = useSettings();
  const [menu, setMenu] = useState(false);
  return (
    <header className="top-band">
      <p className="flood-count">
        Lesson {place.lesson + 1} of {LESSONS.length}
      </p>
      <ol className="steps lesson-steps" aria-label="Lessons">
        {LESSONS.map(({ title }, i) => (
          <li
            key={title}
            className={i < place.lesson ? 'past' : i === place.lesson ? 'now' : ''}
            aria-current={i === place.lesson ? 'step' : undefined}
          >
            <span className="unseen">{title}</span>
          </li>
        ))}
      </ol>
      <div className="band-tools">
        <SpeedPicker />
        <button type="button" className="band-button" onClick={() => game.goTo(place.lesson + 1)}>
          Skip this lesson
        </button>
        <button
          type="button"
          className="icon-button on-deep"
          aria-label="Sound"
          aria-pressed={sound}
          onClick={() => {
            changeSettings({ sound: !sound });
            if (!sound) sounds.wood();
          }}
        >
          <SoundIcon on={sound} />
        </button>
        <button type="button" className="icon-button on-deep" aria-label="Menu" onClick={() => setMenu(true)}>
          <MenuIcon />
        </button>
      </div>
      {menu && <LessonMenu game={game} place={place} onClose={() => setMenu(false)} />}
    </header>
  );
}

function LessonMenu({ game, place, onClose }: { game: LessonGame; place: Place; onClose: () => void }) {
  return (
    <Dialog title="Lessons" onClose={onClose}>
      <SpeedPicker />
      <ol className="lesson-list">
        {LESSONS.map(({ title }, i) => (
          <li key={title}>
            <button
              type="button"
              aria-current={i === place.lesson ? 'step' : undefined}
              onClick={() => {
                game.goTo(i);
                onClose();
              }}
            >
              <span className="lesson-number">{i + 1}</span>
              <span>{title}</span>
              {i === place.lesson && <span className="note">You are here</span>}
            </button>
          </li>
        ))}
      </ol>
      <p className="note">Choosing a lesson starts it from its beginning.</p>
      <div className="button-row end">
        <p className="prompt">Your place is kept if you leave.</p>
        <Button onClick={() => navigate('/')}>Leave the lessons</Button>
      </div>
    </Dialog>
  );
}

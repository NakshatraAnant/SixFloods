import { PLAYTEST_WORDS, TIMED_PHASES, type TimedPhase } from '@game/data';
import { type FloodTimes, floodsIn, noTimes, PLAYTEST_LIMITS, type RuleTrouble, TROUBLES } from '@game/records';
import { useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Choices } from '../parts/fields.tsx';
import { useEverySecond } from '../parts/hooks.ts';
import type { Draft } from './drafts.ts';
import { NumberField, Remarks, ScrollTable } from './fields.tsx';
import type { PartProps } from './LogForm.tsx';
import { beginClock, clockFace, endClock, goBack, goOn, pauseClock, reading, resumeClock, type Timed, tableSteps } from './timer.ts';
import { OTHER_RULE, RULE_OPTIONS, ruleTitle } from './words.ts';

/** While the game is played: one clock, and a place for everything that goes wrong. */
export function TablePart({ draft, change, keep, go }: PartProps) {
  const { playtest } = draft;
  return (
    <>
      <TableClockFace draft={draft} keep={keep} />
      <section className="form-block" aria-labelledby="wrong-turns">
        <h2 id="wrong-turns">What went wrong</h2>
        <Counter
          label={PLAYTEST_WORDS.wrongFlips}
          value={playtest.cardsTurnedWrongly}
          onChange={(cardsTurnedWrongly) => change({ cardsTurnedWrongly })}
        />
        <RuleTroubles rules={playtest.rules} onChange={(rules) => change({ rules })} />
      </section>
      {playtest.mode === 'full' && (
        <section className="form-block" aria-labelledby="pledges">
          <h2 id="pledges">Pledges</h2>
          <Counter label={PLAYTEST_WORDS.pledgesMade} value={playtest.pledgesMade} onChange={(pledgesMade) => change({ pledgesMade })} />
          <Counter
            label={PLAYTEST_WORDS.pledgesBroken}
            value={playtest.pledgesBroken}
            onChange={(pledgesBroken) => change({ pledgesBroken })}
          />
        </section>
      )}
      <section className="form-block" aria-labelledby="said">
        <h2 id="said">What people say</h2>
        <Remarks
          label={PLAYTEST_WORDS.quotes}
          add="Keep these words"
          items={playtest.quotes}
          longest={PLAYTEST_LIMITS.remark}
          onChange={(quotes) => change({ quotes })}
        />
      </section>
      <Times draft={draft} change={change} />
      <div className="button-row">
        <Button onClick={() => go('after')}>Go on to the scores</Button>
      </div>
    </>
  );
}

function TableClockFace({ draft, keep }: Pick<PartProps, 'draft' | 'keep'>) {
  const { clock, playtest } = draft;
  const [, tick] = useState(0);
  useEverySecond(clock?.since != null, () => tick((n) => n + 1));
  const use = (move: (timed: Timed, now: number) => Timed) => keep({ ...draft, ...move(draft, Date.now()) } as Draft);

  if (!clock) {
    const timed = playtest.times.length > 0 || playtest.minutes !== null;
    return (
      <section className="stopwatch" aria-label="Timer">
        <p>
          {timed
            ? `The timer has stopped${playtest.minutes === null ? '' : ` after ${playtest.minutes} minutes`}. Starting it again measures the game afresh.`
            : 'Start the timer when the first steading is placed. Then press one button at the end of each step.'}
        </p>
        <Button tone={timed ? undefined : 'main'} onClick={() => use(beginClock)}>
          {timed ? 'Start the timer again' : 'Start the timer'}
        </Button>
      </section>
    );
  }

  const steps = tableSteps(playtest.mode);
  const now = steps[clock.step]!;
  const next = steps[clock.step + 1];
  const { here, total } = reading(clock, Date.now());
  const paused = clock.since === null;
  return (
    <section className={paused ? 'stopwatch running paused' : 'stopwatch running'} aria-label="Timer">
      <h2 aria-live="polite">{now.name}</h2>
      <p className="clock-face" role="timer">
        {clockFace(here)}
      </p>
      <p className="clock-total">
        {paused ? 'Paused at ' : ''}
        {clockFace(total)} in all
      </p>
      <Button
        tone="main"
        onClick={() => {
          if (next) use(goOn);
          else {
            keep({ ...draft, ...goOn(draft, Date.now()), part: 'after' });
            window.scrollTo(0, 0);
          }
        }}
      >
        {next ? `On to ${next.name}` : 'The game is over'}
      </Button>
      <div className="button-row">
        <Button onClick={() => use(paused ? resumeClock : pauseClock)}>{paused ? 'Carry on' : 'Pause'}</Button>
        <Button tone="quiet" onClick={() => use(goBack)} why={clock.step === 0 ? 'This is the first step.' : null}>
          One step back
        </Button>
        {next && (
          <Button tone="quiet" onClick={() => use(endClock)}>
            Stop here
          </Button>
        )}
      </div>
    </section>
  );
}

/** Starts empty, because an empty count means that nobody counted. */
function Counter({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number | null) => void }) {
  return (
    <fieldset className="counter">
      <legend>{label}</legend>
      {value === null ? (
        <>
          <span className="note">Not counted</span>
          <Button tone="quiet" onClick={() => onChange(0)}>
            None so far
          </Button>
        </>
      ) : (
        <>
          <button type="button" className="count-button" aria-label="One less" onClick={() => onChange(value === 0 ? null : value - 1)}>
            −
          </button>
          <output aria-live="polite">{value}</output>
        </>
      )}
      <button type="button" className="count-button" aria-label="One more" onClick={() => onChange((value ?? 0) + 1)}>
        +
      </button>
    </fieldset>
  );
}

const KIND_NAMES: Record<RuleTrouble['kind'], string> = { 'looked up': 'Looked up', 'played wrongly': 'Played wrongly' };

function RuleTroubles({ rules, onChange }: { rules: RuleTrouble[]; onChange: (rules: RuleTrouble[]) => void }) {
  const [rule, setRule] = useState('');
  const [kind, setKind] = useState<RuleTrouble['kind']>('looked up');
  const [note, setNote] = useState('');
  return (
    <div className="troubles">
      <h3>{PLAYTEST_WORDS.wrongRules}</h3>
      <Choices
        label="What happened"
        hideLabel
        value={kind}
        options={TROUBLES.map((each) => ({ value: each, name: KIND_NAMES[each] }))}
        onChange={setKind}
      />
      <label>
        <span className="field-name">Which rule</span>
        <select value={rule} onChange={(event) => setRule(event.target.value)}>
          <option value="">Choose a rule</option>
          {RULE_OPTIONS.map(({ id, title, depth }) => (
            <option key={id} value={id}>
              {'\u2003'.repeat(depth)}
              {title}
            </option>
          ))}
          <option value={OTHER_RULE}>Something else</option>
        </select>
      </label>
      <label>
        <span className="field-name">What exactly, if you have a moment</span>
        <input type="text" value={note} maxLength={PLAYTEST_LIMITS.remark} onChange={(event) => setNote(event.target.value)} />
      </label>
      <Button
        why={rule ? null : 'Choose a rule first.'}
        onClick={() => {
          onChange([...rules, { rule, kind, note: note.trim() }]);
          setRule('');
          setNote('');
        }}
      >
        Add it
      </Button>
      {rules.length > 0 && (
        <ul>
          {rules.map((trouble, i) => (
            <li key={`${i + 1} ${trouble.rule}`}>
              <span>
                <strong>{ruleTitle(trouble.rule)}</strong> {trouble.kind}.{trouble.note && ` ${trouble.note}`}
              </span>
              <Button
                tone="quiet"
                aria-label={`Take out ${ruleTitle(trouble.rule)}`}
                onClick={() => onChange(rules.filter((_, other) => other !== i))}
              >
                Take out
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const toMinutes = (seconds: number | null) => (seconds === null ? null : Math.round((seconds / 60) * 10) / 10);

/** Minutes for each part of each flood. The timer fills them in, and a paper sheet can be typed in here. */
function Times({ draft, change }: Pick<PartProps, 'draft' | 'change'>) {
  const { playtest, clock } = draft;
  const floods = floodsIn(playtest.mode);
  const set = (flood: number, part: TimedPhase, minutes: number | null) => {
    const times: FloodTimes[] = Array.from({ length: Math.max(floods, playtest.times.length) }, (_, i) => playtest.times[i] ?? noTimes());
    times[flood] = { ...times[flood]!, [part]: minutes === null ? null : Math.round(minutes * 60) };
    // Floods nobody timed are not written down at all.
    while (times.length > 0 && Object.values(times.at(-1)!).every((each) => each === null)) times.pop();
    change({ times });
  };
  return (
    <details className="times" open={!clock && playtest.times.length > 0}>
      <summary>All times, in minutes</summary>
      <ScrollTable label="All times">
        <table>
          <thead>
            <tr>
              <th scope="col">Flood</th>
              {TIMED_PHASES.map((phase) => (
                <th key={phase.id} scope="col">
                  {phase.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: floods }, (_, flood) => (
              <tr key={flood}>
                <th scope="row">{flood + 1}</th>
                {TIMED_PHASES.map(({ id, name }) => (
                  <td key={id}>
                    <NumberField
                      label={`Flood ${flood + 1}, ${name}, in minutes`}
                      hideLabel
                      decimals
                      most={PLAYTEST_LIMITS.minutes}
                      value={toMinutes(playtest.times[flood]?.[id] ?? null)}
                      onChange={(minutes) => set(flood, id, minutes)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </details>
  );
}

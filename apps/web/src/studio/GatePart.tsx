import {
  GATE,
  type GateLine,
  type GateNotes,
  type GateState,
  gateBoard,
  dayOf,
  longDate,
  mondayOf,
  type Playtest,
  WEEKS_WATCHED,
  weeksBefore,
} from '@game/records';
import { type ReactNode, useState } from 'react';
import { Tick } from '../parts/fields.tsx';
import { saveNotes } from './data.ts';
import { NumberField } from './fields.tsx';

const STATES: Record<GateState, { name: string; mark: ReactNode }> = {
  none: { name: 'Nothing yet', mark: <circle cx={8} cy={8} r={6} fill="none" /> },
  early: {
    name: 'Too early to rely on',
    mark: (
      <>
        <circle cx={8} cy={8} r={6} fill="none" />
        <path d="M8 2a6 6 0 0 1 0 12z" stroke="none" />
      </>
    ),
  },
  met: { name: 'Met', mark: <path d="M2.5 8.5 6.5 12.5 13.5 4" fill="none" /> },
  short: { name: 'Not met yet', mark: <path d="M3 8h10" fill="none" /> },
  stop: { name: 'Below the stop line', mark: <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" fill="none" /> },
};

/** Six conditions, each on a gauge like the ones that stand in rivers: the water shows where it is, the mark where it should be. */
export function GatePart({ playtests, notes }: { playtests: Playtest[]; notes: GateNotes }) {
  const today = dayOf(new Date());
  const lines = gateBoard(playtests, notes, today);
  const met = lines.filter((line) => line.state === 'met').length;
  return (
    <>
      <div className="part-head">
        <h1>Gate 1</h1>
      </div>
      <p>
        {met === 0 ? 'None' : met === lines.length ? 'All' : met} of the {lines.length} conditions {met === 1 ? 'is' : 'are'} met. Only
        games played at a table and logged here count, because this gate is about the boxed game.
      </p>
      <ol className="gate">
        {lines.map((line) => (
          <li key={line.id} className={`gate-line ${line.state}`}>
            {line.bar ? <Gauge line={line} /> : <span className="no-gauge" />}
            <div>
              <h2>{line.title}</h2>
              <p className="gate-state">
                <svg viewBox="0 0 16 16" width={18} height={18} aria-hidden>
                  {STATES[line.state].mark}
                </svg>
                <strong>{STATES[line.state].name}.</strong> {line.now}.
              </p>
              <p className="note">{line.basis}</p>
              {line.id === 'designer' && <Designer notes={notes} today={today} />}
              {line.id === 'hours' && <Hours notes={notes} today={today} />}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

const TALL = 150;
const STAFF = 22;

/** A staff gauge. For conditions that must stay low, the water must not reach the mark. */
function Gauge({ line }: { line: GateLine }) {
  const { value, goal, stop, most, low, high } = line.bar!;
  const y = (amount: number) => TALL - (Math.min(amount, most) / most) * TALL;
  const words = (amount: number) => (line.id === 'length' ? String(amount) : `${Math.round(amount * 1000) / 10}%`);
  const divisions = 10;
  return (
    <svg
      className="gauge"
      viewBox={`0 -8 84 ${TALL + 16}`}
      width={84}
      height={TALL + 16}
      role="img"
      aria-label={`${line.now}. The mark is at ${words(goal)}${line.id === 'length' ? ' minutes' : ''}.`}
    >
      <rect className="staff" x={1} y={0} width={STAFF} height={TALL} />
      {Array.from({ length: divisions }, (_, i) => (
        <path
          key={i}
          className="division"
          d={eMark(i % 2 === 0 ? 1 : 1 + STAFF / 2, (TALL / divisions) * i, STAFF / 2, TALL / divisions)}
        />
      ))}
      {value !== null && (
        <>
          <rect className="water" x={0} y={y(value)} width={44} height={TALL - y(value)} />
          <path className="surface" d={`M0 ${y(value)}h44`} />
          {low !== undefined && high !== undefined && (
            <path className="range" d={`M36 ${y(high)}V${y(low)}M32 ${y(high)}h8M32 ${y(low)}h8`} />
          )}
        </>
      )}
      <path className="goal" d={`M${STAFF + 3} ${y(goal)}l9 -6v12z`} />
      <text x={48} y={y(goal) + 5}>
        {words(goal)}
      </text>
      {stop !== undefined && (
        <>
          <path className="stop" d={`M${STAFF + 3} ${y(stop)}h10`} />
          <text x={48} y={y(stop) + 5}>
            {words(stop)}
          </text>
        </>
      )}
    </svg>
  );
}

/** The E-shaped mark on a surveyor's staff. */
function eMark(x: number, y: number, w: number, h: number): string {
  const bar = h / 5;
  return `M${x} ${y}h${w}v${bar}h${-w * 0.55}v${bar}h${w * 0.55}v${bar}h${-w * 0.55}v${bar}h${w * 0.55}v${bar}h${-w}z`;
}

/** Saves the notes, and says so if that failed. */
function useNotes(notes: GateNotes) {
  const [problem, setProblem] = useState<string | null>(null);
  const change = async (patch: Partial<GateNotes>) => setProblem(await saveNotes({ ...notes, ...patch }));
  const why = problem && (
    <p className="why" role="alert">
      {problem}
    </p>
  );
  return { change, why };
}

function Designer({ notes, today }: { notes: GateNotes; today: string }) {
  const { change, why } = useNotes(notes);
  return (
    <div className="gate-notes">
      <Tick
        label="The designer has signed the contract"
        checked={notes.designerSigned}
        onChange={(designerSigned) => void change({ designerSigned, designerDate: designerSigned ? notes.designerDate || today : '' })}
      />
      {notes.designerSigned && (
        <label>
          <span className="field-name">Signed on</span>
          <input
            type="date"
            value={notes.designerDate}
            onChange={(event) => event.target.value && void change({ designerDate: event.target.value })}
          />
        </label>
      )}
      {why}
    </div>
  );
}

function Hours({ notes, today }: { notes: GateNotes; today: string }) {
  const { change, why } = useNotes(notes);
  const weeks = [mondayOf(today), ...weeksBefore(today, WEEKS_WATCHED)];
  return (
    <div className="gate-notes hours">
      {weeks.map((monday, i) => (
        <NumberField
          key={monday}
          label={i === 0 ? `This week, since ${longDate(monday)}` : `Week of ${longDate(monday)}`}
          after={`of ${GATE.hours.wanted}`}
          decimals
          most={168}
          value={notes.hours[monday] ?? null}
          onChange={(hours) => {
            const { [monday]: _, ...rest } = notes.hours;
            void change({ hours: hours === null ? rest : { ...rest, [monday]: hours } });
          }}
        />
      ))}
      {why}
    </div>
  );
}

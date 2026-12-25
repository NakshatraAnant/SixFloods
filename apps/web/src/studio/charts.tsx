import { count } from '@game/data';
import { FEWEST_APPEARANCES, percent, type Standing } from '@game/records';
import { type PointerEvent, type ReactNode, useState } from 'react';
import { useSize } from '../parts/hooks.ts';
import { ScrollTable } from './fields.tsx';

/** The same figures as a table, for anyone who would rather read than look. */
export function Numbers({ children }: { children: ReactNode }) {
  return (
    <details className="numbers">
      <summary>Show the numbers</summary>
      <ScrollTable label="The numbers">{children}</ScrollTable>
    </details>
  );
}

// ------------------------------------------------------------ Win rates

export interface RateRow {
  key: string;
  name: string;
  mark?: ReactNode;
  standing: Standing<unknown>;
}

/** How to read the charts below it. */
export function RateKey() {
  return (
    <p className="note">The dot is what happened. The bar is where the true rate most likely lies. The upright line is an even share.</p>
  );
}

/** How often each won: a dot, the range it most likely lies in, and a line where an even share would be. */
export function RateChart({ caption, rows, who = 'appearances' }: { caption: string; rows: RateRow[]; who?: string }) {
  const known = rows.filter((row) => row.standing.enough);
  const top = Math.min(1, Math.ceil(Math.max(0.2, ...known.map(({ standing }) => Math.max(standing.high, standing.fair * 1.5))) * 10) / 10);
  const ticks = Array.from({ length: Math.round(top * 10) + 1 }, (_, i) => i / 10).filter((_, i) => top <= 0.6 || i % 2 === 0);
  const at = (share: number) => `${(share / top) * 100}%`;
  return (
    <figure className="rates">
      <figcaption>{caption}</figcaption>
      <ul>
        {rows.map(({ key, name, mark, standing }) => (
          <li key={key}>
            <span className="rate-name">
              {mark}
              {name}
            </span>
            {standing.enough ? (
              <>
                <span className="rate-track">
                  <i className="range" style={{ left: at(standing.low), right: `calc(100% - ${at(standing.high)})` }} />
                  <i className="even" style={{ left: at(standing.fair) }} />
                  <i className="dot" style={{ left: at(standing.rate) }} />
                  <span className="tip">
                    {name} won {trim(standing.wins)} of {standing.n}, {percent(standing.rate)}. The true rate most likely lies between{' '}
                    {percent(standing.low)} and {percent(standing.high)}. An even share would be {percent(standing.fair)}.
                  </span>
                </span>
                <strong className="rate-value">{percent(standing.rate)}</strong>
              </>
            ) : (
              <span className="too-few">
                Too few games to tell: {standing.n} of {FEWEST_APPEARANCES}
              </span>
            )}
          </li>
        ))}
      </ul>
      {known.length > 0 && (
        <div className="rate-axis" aria-hidden>
          <span>
            {ticks.map((tick) => (
              <b key={tick} style={{ left: at(tick) }}>
                {percent(tick)}
              </b>
            ))}
          </span>
        </div>
      )}
      <Numbers>
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">{who === 'appearances' ? 'Games' : who}</th>
              <th scope="col">Wins</th>
              <th scope="col">Win rate</th>
              <th scope="col">Most likely between</th>
              <th scope="col">Even share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, name, standing }) => (
              <tr key={key}>
                <th scope="row">{name}</th>
                <td>{standing.n}</td>
                <td>{trim(standing.wins)}</td>
                <td>{standing.enough ? percent(standing.rate) : 'Too few to tell'}</td>
                <td>{standing.enough ? `${percent(standing.low)} and ${percent(standing.high)}` : ''}</td>
                <td>{standing.n > 0 ? percent(standing.fair) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Numbers>
    </figure>
  );
}

/** Shared wins count in parts, so a half stays a half. */
const trim = (value: number) => Number(value.toFixed(1)).toLocaleString('en-IN');

// ------------------------------------------------------------ Counts

/** How many gave each mark. */
export function Columns({ caption, counts, unit }: { caption: string; counts: number[]; unit: string }) {
  const most = Math.max(1, ...counts);
  return (
    <figure className="columns">
      <figcaption>{caption}</figcaption>
      <ol>
        {counts.map((value, mark) => (
          <li key={mark}>
            <span className="column-count">{value || ''}</span>
            <i style={{ height: `${(value / most) * 7}rem` }} />
            <span className="column-mark">{mark}</span>
            <span className="unseen">: {count(value, unit)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

// ------------------------------------------------------------ Money

/** Rupees in lakh, with one decimal. */
export const lakh = (amount: number) => {
  const rounded = Number(amount.toFixed(1)) + 0;
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
};

/** One figure for each year, with the base case as a line across the bar when it is different. */
export function YearBars({ caption, values, base }: { caption: string; values: number[]; base: number[] | null }) {
  const all = [...values, ...(base ?? []), 0];
  const high = Math.max(...all);
  const low = Math.min(...all);
  const span = high - low || 1;
  const from = (value: number) => ((value - low) / span) * 100;
  return (
    <figure className="year-bars">
      <figcaption>{caption}</figcaption>
      <ol>
        {values.map((value, y) => {
          const bottom = from(Math.min(0, value));
          return (
            <li key={y}>
              <span className="bar-space">
                <i className="nothing" style={{ bottom: `${from(0)}%` }} />
                <i
                  className={value < 0 ? 'bar below' : 'bar'}
                  style={{ bottom: `${bottom}%`, height: `${from(Math.max(0, value)) - bottom}%` }}
                />
                {base && <i className="base" style={{ bottom: `${from(base[y]!)}%` }} />}
                <b style={value < 0 ? { top: `${100 - bottom}%` } : { bottom: `${from(value)}%` }}>{lakh(value)}</b>
              </span>
              <span className="year-name">Year {y + 1}</span>
              {base && <span className="unseen">, base case {lakh(base[y]!)}</span>}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

const TALL = 260;
const EDGE = { left: 46, right: 14, top: 16, bottom: 46 };

/** Round steps for an axis: 10, 20, 50, 100 and so on. */
function niceStep(span: number, steps: number): number {
  const rough = span / steps;
  const ten = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((each) => each * ten).find((each) => each >= rough)!;
}

/** Money in less money out, month by month. */
export function CashCurve({ cash, base }: { cash: number[]; base: number[] | null }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [month, setMonth] = useState<number | null>(null);
  const wide = size?.width ?? 0;
  const all = [...cash, ...(base ?? []), 0];
  const step = niceStep(Math.max(...all) - Math.min(...all) || 1, 5);
  const high = Math.ceil(Math.max(...all) / step) * step;
  const low = Math.floor(Math.min(...all) / step) * step;
  const x = (m: number) => EDGE.left + ((m + 1) / cash.length) * (wide - EDGE.left - EDGE.right);
  const y = (value: number) => EDGE.top + ((high - value) / (high - low || 1)) * (TALL - EDGE.top - EDGE.bottom);
  const path = (values: number[]) =>
    `M${x(-1).toFixed(1)},${y(0).toFixed(1)}${values.map((value, m) => `L${x(m).toFixed(1)},${y(value).toFixed(1)}`).join('')}`;
  const lowest = cash.indexOf(Math.min(...cash));
  const years = Array.from({ length: cash.length / 12 }, (_, i) => i);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    const part = (event.clientX - left - EDGE.left) / (wide - EDGE.left - EDGE.right);
    setMonth(Math.min(cash.length - 1, Math.max(0, Math.round(part * cash.length) - 1)));
  };
  const read = month === null ? null : cash[month]!;
  const flip = month !== null && x(month) > wide - 190;

  return (
    <figure className="cash-curve">
      <figcaption>Money in minus money out since the start, in ₹ lakh</figcaption>
      <div ref={ref} className="curve-space">
        {wide > 0 && (
          <svg
            width={wide}
            height={TALL}
            role="img"
            aria-label={`The money falls to ${lakh(cash[lowest]!)} lakh in month ${lowest + 1} and stands at ${lakh(cash.at(-1)!)} lakh after five years.`}
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={() => setMonth(null)}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line className={tick === 0 ? 'zero' : 'grid'} x1={EDGE.left} x2={wide - EDGE.right} y1={y(tick)} y2={y(tick)} />
                <text className="tick" x={EDGE.left - 8} y={y(tick) + 4} textAnchor="end">
                  {tick < 0 ? '−' : ''}
                  {Math.abs(tick)}
                </text>
              </g>
            ))}
            {years.map((year) => (
              <text key={year} className="tick" x={(x(year * 12 - 1) + x(year * 12 + 11)) / 2} y={TALL - 8} textAnchor="middle">
                Year {year + 1}
              </text>
            ))}
            {base && <path className="base" d={path(base)} />}
            <path className="now" d={path(cash)} />
            {cash[lowest]! < 0 && (
              <>
                <circle cx={x(lowest)} cy={y(cash[lowest]!)} r={5} />
                <text className="low" x={Math.min(x(lowest), wide - 70)} y={y(cash[lowest]!) + 21} textAnchor="middle">
                  {lakh(cash[lowest]!)} in month {lowest + 1}
                </text>
              </>
            )}
            {month !== null && (
              <g className="hair">
                <line x1={x(month)} x2={x(month)} y1={EDGE.top} y2={TALL - EDGE.bottom} />
                <circle cx={x(month)} cy={y(cash[month]!)} r={5} />
              </g>
            )}
          </svg>
        )}
        {month !== null && read !== null && (
          <p className="curve-tip" style={flip ? { right: wide - x(month) + 10 } : { left: x(month) + 10 }}>
            <strong>{lakh(read)}</strong> after month {month + 1}
            {base && <span>Base case {lakh(base[month]!)}</span>}
          </p>
        )}
      </div>
      {base && (
        <p className="legend">
          <span className="key-now">These assumptions</span>
          <span className="key-base">The base case</span>
        </p>
      )}
    </figure>
  );
}

import {
  COLOURS,
  districtAt,
  districtName,
  HOUSE_IDS,
  HOUSES,
  SCORE_SOURCE_NAMES,
  SCORE_SOURCES,
  TIER_COUNT,
  TIER_NUMERALS,
  tierWidth,
  type HouseId,
} from '@game/data';
import { STYLES } from '@game/bots';
import { HouseMark } from '@game/ui';
import type { ReactNode } from 'react';
import { fairShare, percent, rate, whole } from './findings.ts';
import { differs, entries, quantile, total, type Histogram, type Rate } from './stats.ts';
import type { Tally } from './tally.ts';

/** The report's version of the rules, and the one it is compared with. */
export interface Pair {
  now: Tally;
  before: Tally | null;
  nowName: string;
  beforeName: string;
}

export function Figure({ title, note, children, table }: { title: string; note?: string; children: ReactNode; table: ReactNode }) {
  return (
    <figure>
      <h3>{title}</h3>
      {note && <p className="note">{note}</p>}
      {children}
      <details>
        <summary>Show the numbers</summary>
        <div className="scroll">{table}</div>
      </details>
    </figure>
  );
}

export function Legend({ pair }: { pair: Pair }) {
  if (!pair.before) return null;
  return (
    <p className="legend">
      <span className="key before" /> {pair.beforeName}
      <span className="key now" /> {pair.nowName}
    </p>
  );
}

const range = (r: Rate) => `${(100 * r.low).toFixed(1)} to ${percent(r.high)}`;

interface Row {
  key: string;
  label: ReactNode;
  spoken: string;
  now: Rate;
  before: Rate | null;
}

function winRows(pair: Pair, which: 'houses' | 'seats' | 'styles'): Row[] {
  const { now, before } = pair;
  if (which === 'houses') {
    return [...HOUSE_IDS]
      .sort((a, b) => rate(now.houses[b]).rate - rate(now.houses[a]).rate)
      .map((house: HouseId) => ({
        key: house,
        spoken: HOUSES[house].name,
        label: (
          <>
            <HouseMark house={house} size={22} weight={1.3} /> {HOUSES[house].name}
          </>
        ),
        now: rate(now.houses[house]),
        before: before && rate(before.houses[house]),
      }));
  }
  if (which === 'seats') {
    const names = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
    return now.seats.map((seat, i) => ({
      key: names[i]!,
      spoken: `${names[i]} player`,
      label: `${names[i]} player`,
      now: rate(seat),
      before: before && rate(before.seats[i]!),
    }));
  }
  return STYLES.filter((style) => now.styles[style].appearances > 0)
    .sort((a, b) => rate(now.styles[b]).rate - rate(now.styles[a]).rate)
    .map((style) => {
      const name = style[0]!.toUpperCase() + style.slice(1);
      return { key: style, spoken: name, label: name, now: rate(now.styles[style]), before: before && rate(before.styles[style]) };
    });
}

/** Win rates as dots with their 95% interval, against the share each would win if all were equal. */
export function WinRates({ pair, which, title, note }: { pair: Pair; which: 'houses' | 'seats' | 'styles'; title: string; note?: string }) {
  const rows = winRows(pair, which);
  const fair = fairShare(pair.now);
  const highest = Math.max(fair, ...rows.flatMap((row) => [row.now.high, row.before?.high ?? 0]));
  const step = highest > 0.3 ? 0.1 : 0.05;
  const top = Math.ceil(highest / step) * step;
  const at = (value: number) => `${(100 * value) / top}%`;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  return (
    <Figure
      title={title}
      note={note}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Who</th>
              <th scope="col">Games</th>
              {pair.before && <th scope="col">{pair.beforeName}</th>}
              <th scope="col">{pair.before ? pair.nowName : 'Wins'}</th>
              <th scope="col">95% interval</th>
              <th scope="col">Even share</th>
              {pair.before && <th scope="col">Real change?</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.spoken}</th>
                <td>{whole(row.now.n)}</td>
                {row.before && <td>{percent(row.before.rate)}</td>}
                <td>{percent(row.now.rate)}</td>
                <td>{range(row.now)}</td>
                <td>{percent(fair)}</td>
                {row.before && <td>{differs(row.before, row.now) ? 'Yes' : 'Too small to tell'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <Legend pair={pair} />
      <div className="dots">
        <span />
        <span className="fair-name">
          <b style={{ left: at(fair) }}>Even share {percent(fair)}</b>
        </span>
        <span />
        {rows.map((row) => (
          <div
            className="dot-row"
            key={row.key}
            data-tip={`${percent(row.now.rate)}|${row.spoken}, ${pair.before ? `${pair.nowName}. Was ${percent(row.before!.rate)}` : `95% interval ${range(row.now)}`}. ${whole(row.now.n)} games`}
          >
            <span className="who">{row.label}</span>
            <span className="track">
              {ticks.map((tick) => (
                <i className="grid" key={tick} style={{ left: at(tick) }} />
              ))}
              <i className="fair" style={{ left: at(fair) }} />
              {row.before && (
                <i
                  className="join"
                  style={{
                    left: at(Math.min(row.before.rate, row.now.rate)),
                    width: at(Math.abs(row.before.rate - row.now.rate)),
                  }}
                />
              )}
              <i className="interval" style={{ left: at(row.now.low), width: at(row.now.high - row.now.low) }} />
              {row.before && <i className="dot before" style={{ left: at(row.before.rate) }} />}
              <i className="dot now" style={{ left: at(row.now.rate) }} />
            </span>
            <span className="value">{percent(row.now.rate)}</span>
          </div>
        ))}
        <span />
        <span className="ticks">
          {ticks.map((tick) => (
            <b key={tick} style={{ left: at(tick) }}>
              {percent(tick, 0)}
            </b>
          ))}
        </span>
        <span />
      </div>
    </Figure>
  );
}

interface Bin {
  from: number;
  to: number;
  share: number;
}

function binned(histogram: Histogram, size: number, last: number): Bin[] {
  const all = Math.max(1, total(histogram));
  const bins = Array.from({ length: Math.floor(last / size) + 1 }, (_, i): Bin => ({ from: i * size, to: i * size + size - 1, share: 0 }));
  for (const [value, count] of entries(histogram)) bins[Math.min(bins.length - 1, Math.floor(value / size))]!.share += count / all;
  return bins;
}

const span = (bin: Bin, lastBin: boolean) =>
  lastBin ? `${bin.from} or more` : bin.from === bin.to ? String(bin.from) : `${bin.from} to ${bin.to}`;

/** How often each score or margin happens. Two versions are stacked on the same scale. */
export function Spread({
  pair,
  pick,
  size,
  title,
  note,
  unit,
}: {
  pair: Pair;
  pick: (tally: Tally) => Histogram;
  size: number;
  title: string;
  note?: string;
  unit: string;
}) {
  const parts = [
    pair.before && { name: pair.beforeName, kind: 'before', data: pick(pair.before) },
    { name: pair.nowName, kind: 'now', data: pick(pair.now) },
  ].filter((part) => part !== null);
  const last = Math.ceil(Math.max(...parts.map((part) => quantile(part.data, 0.98))) / size) * size;
  const charts = parts.map((part) => ({ ...part, bins: binned(part.data, size, last), middle: quantile(part.data, 0.5) }));
  const highest = Math.max(...charts.flatMap((chart) => chart.bins.map((bin) => bin.share)));
  const every = Math.ceil(charts[0]!.bins.length / 8);
  return (
    <Figure
      title={title}
      note={note}
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">{unit}</th>
              {charts.map((chart) => (
                <th scope="col" key={chart.kind}>
                  {pair.before ? chart.name : 'How often'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {charts[0]!.bins.map((bin, i) => (
              <tr key={bin.from}>
                <th scope="row">{span(bin, i === charts[0]!.bins.length - 1)}</th>
                {charts.map((chart) => (
                  <td key={chart.kind}>{percent(chart.bins[i]!.share)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <Legend pair={pair} />
      {charts.map((chart) => (
        <div className="spread" key={chart.kind}>
          <div className="columns">
            {chart.bins.map((bin, i) => (
              <span key={bin.from} data-tip={`${percent(bin.share)}|${unit} ${span(bin, i === chart.bins.length - 1)}`}>
                <i className={chart.kind} style={{ height: `${(100 * bin.share) / highest}%` }} />
              </span>
            ))}
            <b className="middle" style={{ left: `${(100 * (chart.middle + 0.5)) / (last + size)}%` }}>
              <em>Middle {chart.middle}</em>
            </b>
          </div>
          <div className="columns-axis">
            {chart.bins.map((bin, i) => (
              <span key={bin.from}>{i % every === 0 ? bin.from : ''}</span>
            ))}
          </div>
        </div>
      ))}
    </Figure>
  );
}

/** Average points per player from each source. */
export function Sources({ pair }: { pair: Pair }) {
  const each = (tally: Tally) => {
    const players = tally.games * tally.seats.length;
    return Object.fromEntries(SCORE_SOURCES.map((source) => [source, tally.sources[source] / Math.max(1, players)]));
  };
  const winners = Object.fromEntries(SCORE_SOURCES.map((source) => [source, pair.now.winnerSources[source] / Math.max(1, pair.now.games)]));
  const now = each(pair.now);
  const before = pair.before && each(pair.before);
  const order = [...SCORE_SOURCES].sort((a, b) => now[b]! - now[a]!);
  const highest = Math.max(...order.flatMap((source) => [now[source]!, before?.[source] ?? 0]));
  return (
    <Figure
      title="Where points come from"
      note="Average points for each player, over a whole game."
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Source</th>
              {before && <th scope="col">{pair.beforeName}</th>}
              <th scope="col">{before ? pair.nowName : 'Average player'}</th>
              <th scope="col">Average winner</th>
            </tr>
          </thead>
          <tbody>
            {order.map((source) => (
              <tr key={source}>
                <th scope="row">{SCORE_SOURCE_NAMES[source]}</th>
                {before && <td>{before[source]!.toFixed(1)}</td>}
                <td>{now[source]!.toFixed(1)}</td>
                <td>{winners[source]!.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <Legend pair={pair} />
      <div className="bars">
        {order.map((source) => (
          <div
            className="bar-row"
            key={source}
            data-tip={`${now[source]!.toFixed(1)}|${SCORE_SOURCE_NAMES[source]}, average player. Winners ${winners[source]!.toFixed(1)}`}
          >
            <span className="who">{SCORE_SOURCE_NAMES[source]}</span>
            <span className="lengths">
              {before && <i className="before" style={{ width: `${(100 * before[source]!) / highest}%` }} />}
              <i className="now" style={{ width: `${(100 * now[source]!) / highest}%` }} />
            </span>
            <span className="value">{now[source]!.toFixed(1)}</span>
          </div>
        ))}
      </div>
    </Figure>
  );
}

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Mixes the paper and river colours, and picks whichever of ink or white is easier to read on the result. */
function water(amount: number): { background: string; color: string } {
  const river = channels(COLOURS.river);
  const mixed = channels(SHEET).map((value, i) => Math.round(value + (river[i]! - value) * amount));
  const light = (rgb: number[]) =>
    rgb.reduce((sum, value, i) => {
      const v = value / 255;
      return sum + [0.2126, 0.7152, 0.0722][i]! * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0);
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const inkWins = contrast(light(mixed), light(channels(COLOURS.ink))) > contrast(light(mixed), 1);
  return { background: `rgb(${mixed.join(' ')})`, color: inkWins ? COLOURS.ink : '#fff' };
}
export const SHEET = '#F4EFE3';

/** The board, shaded by how often the river ran through each district. */
export function RiverMap({ pair }: { pair: Pair }) {
  const versions = [pair.before && { name: pair.beforeName, tally: pair.before }, { name: pair.nowName, tally: pair.now }].filter(
    (v) => v !== null,
  );
  const often = (tally: Tally, district: number) => tally.flooded[district]! / Math.max(1, tally.floods);
  const highest = Math.max(...versions.flatMap((v) => v.tally.flooded.map((_, d) => often(v.tally, d))));
  const tiers = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);
  const districts = (tier: number) => Array.from({ length: tierWidth(tier) }, (_, position) => districtAt(tier, position));
  return (
    <Figure
      title="How often each district floods"
      note="Share of all floods. Darker means wetter. The river passes through one district in every tier."
      table={
        <table>
          <thead>
            <tr>
              <th scope="col">Tier</th>
              <th scope="col">District</th>
              {versions.map((v) => (
                <th scope="col" key={v.name}>
                  {pair.before ? v.name : 'Floods'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tiers.flatMap((tier) =>
              districts(tier).map((district) => (
                <tr key={district}>
                  <td>{TIER_NUMERALS[tier - 1]}</td>
                  <th scope="row">{districtName(district)}</th>
                  {versions.map((v) => (
                    <td key={v.name}>{percent(often(v.tally, district))}</td>
                  ))}
                </tr>
              )),
            )}
          </tbody>
        </table>
      }
    >
      <div className={versions.length > 1 ? 'maps two' : 'maps'}>
        {versions.map((v) => (
          <div className="map" key={v.name}>
            {versions.length > 1 && <p className="map-name">{v.name}</p>}
            {tiers.map((tier) => (
              <div className="tier" key={tier}>
                {districts(tier).map((district) => {
                  const share = often(v.tally, district);
                  const amount = share / highest;
                  return (
                    <span
                      className="plate"
                      key={district}
                      style={water(0.08 + 0.92 * amount)}
                      data-tip={`${percent(share)}|${districtName(district)}, tier ${TIER_NUMERALS[tier - 1]}`}
                    >
                      <b>{percent(share, 0)}</b>
                      <small>{districtName(district)}</small>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Figure>
  );
}

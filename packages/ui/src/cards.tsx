import { COLOURS, HOUSES, type HouseId, MARK_BOX, MARK_STROKE, type Side } from '@game/data';

/** Current cards are laid sideways: 88 by 63 millimetres, with one marked end that leads. */
export const CARD_LONG = 88;
export const CARD_SHORT = 63;

const wave = (x: number, y: number, length: number, height: number, crests: number) => {
  const step = length / crests / 2;
  return `M${x},${y}q${step / 2},${-height} ${step},0t${step},0${`t${step},0t${step},0`.repeat(crests - 1)}`;
};

/** One wave for each point of strength. */
export function Waves({
  strength,
  x,
  y,
  width,
  gap,
  stroke = COLOURS.river,
  weight = 2.2,
}: {
  strength: number;
  x: number;
  y: number;
  width: number;
  gap: number;
  stroke?: string;
  weight?: number;
}) {
  const top = y - ((strength - 1) * gap) / 2;
  return (
    <path
      d={Array.from({ length: strength }, (_, i) => wave(x, top + i * gap, width, gap * 0.62, 3)).join('')}
      fill="none"
      stroke={stroke}
      strokeWidth={weight}
      strokeLinecap="round"
    />
  );
}

/**
 * The front of a Current card. The dark arrowed end leads: pointing west when it lies to the left.
 * On screen the numeral always stays upright. In print it appears at both corners instead.
 */
export function CurrentFace({
  strength,
  side = 'W',
  size,
  title,
  print = false,
}: {
  strength: number;
  side?: Side;
  size?: number | string;
  title?: string;
  print?: boolean;
}) {
  const west = side === 'W';
  const [w, h] = [CARD_LONG, CARD_SHORT];
  const arrow = 'M14.5,18.5L5.5,31.5L14.5,44.5';
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      className="current-card"
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect x={0.6} y={0.6} width={w - 1.2} height={h - 1.2} rx={4} fill="#fbf8f1" stroke={COLOURS.ink} strokeWidth={1.2} />
      <g transform={west ? undefined : `rotate(180 ${w / 2} ${h / 2})`}>
        <path d={`M20,0.6H4.600a4,4 0 0 0 -4,4V${h - 4.6}a4,4 0 0 0 4,4H20Z`} fill={COLOURS.deep} />
        <path d={arrow} fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {print ? (
        <>
          <Waves strength={strength} x={36} y={h / 2} width={34} gap={7.4} />
          <text x={27} y={16} fontSize={16} className="numeral-print" textAnchor="middle" dominantBaseline="central" fill={COLOURS.ink}>
            {strength}
          </text>
          <text
            x={80}
            y={h - 11}
            fontSize={16}
            className="numeral-print"
            textAnchor="middle"
            dominantBaseline="central"
            fill={COLOURS.ink}
            transform={`rotate(180 80 ${h - 11})`}
          >
            {strength}
          </text>
        </>
      ) : (
        <>
          <text
            x={west ? 37 : 51}
            y={h / 2 + 1}
            fontSize={48}
            className="numeral-card"
            textAnchor="middle"
            dominantBaseline="central"
            fill={COLOURS.ink}
          >
            {strength}
          </text>
          <Waves strength={strength} x={west ? 55 : 9} y={h / 2} width={24} gap={9} weight={3} />
        </>
      )}
    </svg>
  );
}

/** Rows of waves across a card, 14 to a card and 12 waves to a row, all of it unchanged by half a turn. */
export function backWaves(x: number, y: number, width: number, height: number): string {
  const row = CARD_SHORT / 14;
  const wave_ = CARD_LONG / 12;
  const rows = Math.round(height / row);
  const waves = Math.round(width / wave_);
  return Array.from(
    { length: rows },
    (_, i) => `M${x},${y + (i + 0.5) * row}${`q${wave_ / 4},-1.900 ${wave_ / 2},0t${wave_ / 2},0`.repeat(waves)}`,
  ).join('');
}

/**
 * The printed back, the same for every House so that a Spring Tide card cannot be told apart. It has no border and
 * nothing in the middle: a sheet that prints a millimetre out of line then gives nothing away.
 */
export function PlainBack() {
  return (
    <>
      <rect width={CARD_LONG} height={CARD_SHORT} fill="#dcebf5" />
      <path d={backWaves(0, 0, CARD_LONG, CARD_SHORT)} fill="none" stroke={COLOURS.river} strokeWidth={0.9} />
      <rect width={CARD_LONG} height={CARD_SHORT} fill="none" stroke={COLOURS.ink} strokeWidth={0.8} />
    </>
  );
}

function mark(house: HouseId, x: number, y: number, size: number, turned: boolean, colour: string) {
  const s = size / MARK_BOX;
  return (
    <path
      d={HOUSES[house].mark}
      transform={`translate(${x} ${y}) rotate(${turned ? 180 : 0}) scale(${s}) translate(${-MARK_BOX / 2} ${-MARK_BOX / 2})`}
      fill="none"
      stroke={colour}
      strokeWidth={MARK_STROKE * 1.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** The back. It looks exactly the same turned end for end, so it never gives away the direction. */
export function CurrentBack({ house, size, title }: { house: HouseId; size?: number | string; title?: string }) {
  const [w, h] = [CARD_LONG, CARD_SHORT];
  const rows = [-20, -10, 0, 10, 20];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      className="current-card"
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect x={0.6} y={0.6} width={w - 1.2} height={h - 1.2} rx={4} fill={HOUSES[house].colour} stroke={COLOURS.ink} strokeWidth={1.2} />
      <rect x={4} y={4} width={w - 8} height={h - 8} rx={2.5} fill="none" stroke="#fff" strokeWidth={0.7} opacity={0.75} />
      {rows.map((dy) => (
        <path key={dy} d={halfTurnWave(w / 2, h / 2 + dy, 60)} fill="none" stroke="#fff" strokeWidth={0.7} opacity={0.42} />
      ))}
      <g>
        <circle cx={w / 2 - 17} cy={h / 2} r={12} fill={HOUSES[house].colour} />
        <circle cx={w / 2 + 17} cy={h / 2} r={12} fill={HOUSES[house].colour} />
        {mark(house, w / 2 - 17, h / 2, 22, false, '#fff')}
        {mark(house, w / 2 + 17, h / 2, 22, true, '#fff')}
      </g>
    </svg>
  );
}

/** A wave that is its own reflection through its centre. */
function halfTurnWave(cx: number, cy: number, length: number): string {
  const q = length / 4;
  return `M${cx - 2 * q},${cy}q${q / 2},-5 ${q},0t${q},0t${q},0t${q},0`;
}

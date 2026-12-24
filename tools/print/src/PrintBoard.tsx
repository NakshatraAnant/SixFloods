import {
  COLOURS,
  districtName,
  floodSteps,
  forTable,
  HEAD_NAME,
  PRODUCT_NAME,
  RULES,
  type Rules,
  SCORE_TRACK,
  TIER_COUNT,
  TIER_NUMERALS,
} from '@game/data';
import { boardGeometry, branches, type Geometry, mouthPaths, type Plate, plateAt } from '@game/ui';

/** The full board, in millimetres. */
export const BOARD_SIZE = { width: 760, height: 510 };

/** The score track is a frame of nearly square cells: 31 across and 21 down make exactly 100. */
const COLUMNS = 31;
const ROWS = 21;
const CELL = { width: BOARD_SIZE.width / COLUMNS, height: BOARD_SIZE.height / ROWS };

/** The land inside the frame uses the same geometry as the screen, drawn this many units wide. */
const UNITS = 1040;
const INNER = { x: CELL.width, y: CELL.height, width: BOARD_SIZE.width - 2 * CELL.width, height: BOARD_SIZE.height - 2 * CELL.height };
const SCALE = INNER.width / UNITS;

const mm = (millimetres: number) => millimetres / SCALE;

/** Sizes of the pieces that go on the full board, in millimetres. */
export const PIECE_SIZE = { slot: 18.4, siltSpot: 9.4, river: { width: 88, height: 11 } };

interface Tones {
  channel: string;
  strip: string;
  sea: string;
  line: string;
  land: string;
  accent: string;
  tens: string;
}
const COLOUR: Tones = {
  channel: '#cfe5f4',
  strip: '#dcebf5',
  sea: '#cfe5f4',
  line: COLOURS.ink,
  land: '#ffffff',
  accent: COLOURS.river,
  tens: COLOURS.deep,
};
const MONO: Tones = { channel: '#e4e4e4', strip: '#f1f1f1', sea: '#ececec', line: '#000', land: '#fff', accent: '#000', tens: '#000' };

/** Where each number of the score track lies, clockwise from the top left. */
export function trackCell(score: number): { column: number; row: number } {
  if (score < COLUMNS) return { column: score, row: 0 };
  if (score < COLUMNS + ROWS - 1) return { column: COLUMNS - 1, row: score - COLUMNS + 1 };
  if (score < 2 * COLUMNS + ROWS - 2) return { column: COLUMNS - 2 - (score - COLUMNS - ROWS + 1), row: ROWS - 1 };
  return { column: 0, row: ROWS - 2 - (score - 2 * COLUMNS - ROWS + 2) };
}

function ScoreTrack({ tones }: { tones: Tones }) {
  return (
    <g>
      {Array.from({ length: SCORE_TRACK }, (_, score) => {
        const { column, row } = trackCell(score);
        const [x, y] = [column * CELL.width, row * CELL.height];
        const ten = score % 10 === 0;
        return (
          <g key={score}>
            <rect
              x={x}
              y={y}
              width={CELL.width}
              height={CELL.height}
              fill={ten ? tones.tens : score % 2 ? tones.land : tones.strip}
              stroke={tones.line}
              strokeWidth={0.5}
            />
            <text
              x={x + CELL.width / 2}
              y={y + CELL.height / 2}
              fontSize={score % 5 === 0 ? 9.5 : 7.5}
              fontWeight={score % 5 === 0 ? 700 : 500}
              textAnchor="middle"
              dominantBaseline="central"
              fill={ten ? '#fff' : tones.line}
            >
              {score}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** The inner edge of a survey map: a fine line and a graduated one. */
function Neatline({ tones }: { tones: Tones }) {
  const w = 2.4;
  const bars: string[] = [];
  const { x, y, width, height } = INNER;
  for (let i = 0; i < COLUMNS - 2; i += 2)
    bars.push(`M${x + i * CELL.width},${y + w / 2}h${CELL.width}M${x + i * CELL.width},${y + height - w / 2}h${CELL.width}`);
  for (let i = 0; i < ROWS - 2; i += 2)
    bars.push(`M${x + w / 2},${y + i * CELL.height}v${CELL.height}M${x + width - w / 2},${y + i * CELL.height}v${CELL.height}`);
  return (
    <g fill="none" stroke={tones.line}>
      <rect x={x + w} y={y + w} width={width - 2 * w} height={height - 2 * w} strokeWidth={0.4} />
      <path d={bars.join('')} strokeWidth={w} />
    </g>
  );
}

function Place({ plate, tones, rules }: { plate: Plate; tones: Tones; rules: Rules }) {
  const { left, top, width, height, stripHeight } = plate;
  const r = width * 0.07;
  const slot = mm(PIECE_SIZE.slot);
  const most = rules.slotsLargeTable;
  const gap = (width - most * slot) / (most + 1);
  const slotTop = top + stripHeight + mm(1.3);
  const spot = mm(PIECE_SIZE.siltSpot);
  const foot = top + height - spot / 2 - mm(1);
  return (
    <g stroke={tones.line} fill="none">
      <rect x={left} y={top} width={width} height={height} rx={r} fill={tones.land} />
      <path
        d={`M${left},${top + stripHeight}V${top + r}a${r},${r} 0 0 1 ${r},${-r}h${width - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${top + stripHeight}Z`}
        fill={tones.strip}
        stroke="none"
      />
      <path d={`M${left},${top + stripHeight}h${width}`} strokeWidth={0.8} strokeDasharray="3 3" />
      {Array.from({ length: most }, (_, i) => {
        const x = left + gap + i * (slot + gap);
        const extra = i >= rules.slots;
        return (
          <g key={x}>
            <rect
              x={x}
              y={slotTop}
              width={slot}
              height={slot}
              rx={2}
              strokeWidth={0.7}
              strokeDasharray={extra ? '2 3' : undefined}
              opacity={0.75}
            />
            {extra && (
              <text
                x={x + slot / 2}
                y={slotTop + slot / 2}
                fontSize={6}
                textAnchor="middle"
                dominantBaseline="central"
                fill={tones.line}
                stroke="none"
                opacity={0.8}
              >
                <tspan x={x + slot / 2} dy={-3.4}>
                  {rules.largeTableFrom} or {rules.maxPlayers}
                </tspan>
                <tspan x={x + slot / 2} dy={7}>
                  players
                </tspan>
              </text>
            )}
          </g>
        );
      })}
      <text x={left + gap + 1} y={foot} fontSize={8.2} fontWeight={600} dominantBaseline="central" fill={tones.line} stroke="none">
        {districtName(plate.district)}
      </text>
      {Array.from({ length: rules.maxSilt }, (_, i) => (
        <circle
          key={i}
          cx={left + width - gap - spot / 2 - (rules.maxSilt - 1 - i) * (spot + 1.6)}
          cy={foot}
          r={spot / 2}
          strokeWidth={0.7}
        />
      ))}
      <rect x={left} y={top} width={width} height={height} rx={r} strokeWidth={1.7} />
    </g>
  );
}

function Channels({ g, tones }: { g: Geometry; tones: Tones }) {
  const legs: string[] = [];
  for (let tier = 1; tier <= TIER_COUNT; tier++) {
    for (let above = 0; above < tier; above++) {
      const both = branches(g, tier, above);
      legs.push(both.W, both.E);
    }
  }
  for (let p = 0; p <= TIER_COUNT; p++) legs.push(...mouthPaths(g, p));
  return (
    <path
      d={legs.join('')}
      fill="none"
      stroke={tones.channel}
      strokeWidth={g.riverWidth * 0.72}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** Card spaces, the flood track and a reminder of the six steps, in the corners the delta leaves free. */
function Corners({ g, tones, rules, firstFlood }: { g: Geometry; tones: Tones; rules: Rules; firstFlood: boolean }) {
  const card = { width: mm(66), height: mm(91) };
  const top = 46;
  const left = 26;
  const floods = firstFlood ? rules.firstFloodFloods : rules.floods;
  const right = g.width - 26;
  const step = 41;
  const start = right - (floods - 1) * step - 16;
  return (
    <g fill={tones.line}>
      {['Omen deck', 'Omen this flood'].map((name, i) => (
        <g key={name}>
          <rect
            x={left + i * (card.width + 10)}
            y={top}
            width={card.width}
            height={card.height}
            rx={4}
            fill="none"
            stroke={tones.line}
            strokeWidth={1}
            strokeDasharray="5 4"
          />
          <text
            x={left + i * (card.width + 10) + card.width / 2}
            y={top + card.height / 2}
            fontSize={8.5}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {name}
          </text>
        </g>
      ))}
      <text x={left} y={top + card.height + 34} fontSize={25} className="serif">
        {PRODUCT_NAME}
      </text>
      <text x={left} y={top + card.height + 49} fontSize={8}>
        {firstFlood ? 'First Flood, the learning game. ' : ''}Rules version {rules.version}
      </text>

      <text x={start - 16} y={top + 2} fontSize={13} className="serif" dominantBaseline="central">
        Flood
      </text>
      {Array.from({ length: floods }, (_, i) => (
        <g key={i}>
          <circle cx={start + i * step} cy={top + 32} r={16} fill={tones.land} stroke={tones.line} strokeWidth={1.2} />
          <text x={start + i * step} y={top + 32} fontSize={15} fontWeight={700} textAnchor="middle" dominantBaseline="central">
            {i + 1}
          </text>
        </g>
      ))}
      {floodSteps(rules).map((s, i) => (
        <text key={s.id} x={right} y={top + 70 + i * 13.5} fontSize={8} textAnchor="end">
          <tspan fontWeight={700}>
            {i + 1}. {s.name}
          </tspan>
        </text>
      ))}
    </g>
  );
}

/** The whole printed board in millimetres, for use inside an svg whose units are millimetres. */
export function PrintBoard({ mono = false, rules = RULES, firstFlood = false }: { mono?: boolean; rules?: Rules; firstFlood?: boolean }) {
  const tones = mono ? MONO : COLOUR;
  const g = boardGeometry(UNITS, INNER.height / SCALE);
  const bottom = g.height;
  const shared = forTable(rules, rules.minPlayers);
  const waves = [0.4, 0.72].map((at) => {
    const y = g.seaY + (bottom - g.seaY) * at;
    return `M${at * 20},${y}${'q14,-5 28,0t28,0'.repeat(Math.ceil(UNITS / 56))}`;
  });
  return (
    <g className="print-board" data-slots={shared.slots}>
      <rect width={BOARD_SIZE.width} height={BOARD_SIZE.height} fill={tones.land} />
      <g transform={`translate(${INNER.x} ${INNER.y}) scale(${SCALE})`}>
        <rect x={0} y={g.seaY} width={g.width} height={bottom - g.seaY} fill={tones.sea} />
        <clipPath id="board-land">
          <rect width={g.width} height={bottom} />
        </clipPath>
        <g clipPath="url(#board-land)">
          <path d={waves.join('')} fill="none" stroke={tones.accent} strokeWidth={1} opacity={0.5} />
          <Channels g={g} tones={tones} />
        </g>
        <circle cx={g.head.x} cy={g.head.y} r={g.riverWidth * 0.95} fill={tones.accent} stroke={tones.line} strokeWidth={1.4} />
        <text x={g.head.x + g.riverWidth * 1.5} y={g.head.y} fontSize={13} className="serif" dominantBaseline="central" fill={tones.line}>
          {HEAD_NAME}
        </text>
        {(['West', 'East'] as const).map((name, i) => {
          const sign = i === 0 ? -1 : 1;
          const x = g.width / 2 + sign * 214;
          const y = g.head.y + 6;
          return (
            <g key={name} fill={tones.line}>
              <text x={x} y={y} fontSize={20} className="serif" textAnchor="middle" dominantBaseline="central">
                {name}
              </text>
              <path d={`M${x + sign * 34},${y - 6}l${sign * 10},7l${-sign * 10},7z`} />
            </g>
          );
        })}
        {TIER_NUMERALS.map((numeral, i) => {
          const [first, last] = [plateAt(g, i + 1, 0), plateAt(g, i + 1, i + 1)];
          // Beside the top corners of each row, clear of the channels that run down between the tiers.
          return [first.left - 14, last.left + last.width + 14].map((x) => (
            <text
              key={`${numeral}-${x}`}
              x={x}
              y={first.top - 1}
              fontSize={17}
              className="serif"
              textAnchor="middle"
              dominantBaseline="central"
              fill={tones.line}
            >
              {numeral}
            </text>
          ));
        })}
        {g.plates.map((plate) => (
          <Place key={plate.district} plate={plate} tones={tones} rules={rules} />
        ))}
        <Corners g={g} tones={tones} rules={rules} firstFlood={firstFlood} />
        <rect x={g.width / 2 - 34} y={bottom - 25} width={68} height={16} fill={tones.sea} />
        <text x={g.width / 2} y={bottom - 13} fontSize={12} className="serif" textAnchor="middle" fill={tones.line}>
          The sea
        </text>
      </g>
      <Neatline tones={tones} />
      <ScoreTrack tones={tones} />
      <rect width={BOARD_SIZE.width} height={BOARD_SIZE.height} fill="none" stroke={tones.line} strokeWidth={1} />
    </g>
  );
}

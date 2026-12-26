import { type DistrictId, districtName, HEAD_NAME, type HouseId, type Side, TIER_COUNT, TIER_NUMERALS } from '@game/data';
import type { District, PieceKind, Seat } from '@game/engine';
import { type KeyboardEvent, memo, useMemo, useRef } from 'react';
import {
  boardGeometry,
  branches,
  courseLine,
  coursePaths,
  type Geometry,
  mouthPaths,
  neighbourInDirection,
  type Plate,
  plateAt,
  slotCentres,
} from './geometry.ts';
import { Levee, Steading, Stilthouse } from './pieces.tsx';

/** A number that rises from a district: grain taken or points scored. */
export interface Gain {
  key: string;
  district: DistrictId;
  text: string;
  kind: 'grain' | 'points' | 'lost' | 'silt';
}

/** The tier being decided: how hard each side pushes so far, from 0 to 1, and who won. */
export interface Turning {
  tier: number;
  above: number;
  west: number;
  east: number;
  won: Side | null;
}

export interface BoardProps {
  width: number;
  height: number;
  districts: District[];
  /** House of each seat. */
  houses: HouseId[];
  slots: number;
  /** Strength of each levee, by district. */
  leveeStrengths?: Record<DistrictId, number>;
  /** The river this flood, as far as it has run. */
  course: number[];
  /** Last flood's course, whose pull still counts. */
  oldBed: number[] | null;
  /** Courses from earlier floods, oldest first. Purely a memory. */
  earlier?: number[][];
  turning?: Turning | null;
  /** Where the river would run if nobody else pushed. */
  projection?: number[] | null;
  legal?: ReadonlySet<DistrictId> | null;
  selected?: DistrictId | null;
  ghost?: { district: DistrictId; kind: PieceKind | 'levee'; seat: Seat } | null;
  gains?: Gain[];
  /** Marks the flooded and paying districts after the river has run. */
  harvest?: boolean;
  /** Districts to draw the eye to, such as where a rival has just built. */
  noticed?: ReadonlySet<DistrictId>;
  wind?: Side | null;
  describe?: (district: DistrictId) => string;
  onSelect?: (district: DistrictId) => void;
  /** Lays every earlier course over the land, for the end of the game. */
  history?: boolean;
  /** Shows only part of the board, for close-ups in the rulebook. */
  crop?: { x: number; y: number; width: number; height: number };
  /** Hides names on very small copies. */
  names?: boolean;
  label?: string;
}

const NOTHING: ReadonlySet<DistrictId> = new Set();

/** Corner radius of a plate, as a share of its width. */
const CORNER = 0.09;

export const Board = memo(function Board(props: BoardProps) {
  const {
    width,
    height,
    districts,
    houses,
    slots,
    leveeStrengths = {},
    course,
    oldBed,
    earlier = [],
    turning = null,
    projection = null,
    legal = null,
    selected = null,
    ghost = null,
    gains = [],
    harvest = false,
    noticed = NOTHING,
    wind = null,
    describe,
    onSelect,
    history = false,
    crop,
    names = true,
    label = 'The delta',
  } = props;
  const g = useMemo(() => boardGeometry(width, height), [width, height]);
  const root = useRef<SVGSVGElement>(null);
  const flooded = new Set(course.map((position, i) => plateAt(g, i + 1, position).district));
  const wasFlooded = new Set((oldBed ?? []).map((position, i) => plateAt(g, i + 1, position).district));
  const beside = new Set(
    harvest
      ? course.flatMap((position, i) =>
          g.plates.filter((p) => p.tier === i + 1 && Math.abs(p.position - position) === 1).map((p) => p.district),
        )
      : [],
  );
  // One tab stop for the whole board: the arrow keys move between districts.
  const home = selected ?? (legal && legal.size > 0 ? Math.min(...legal) : 0);
  // A close-up names only the districts it shows whole, so that no name is cut in half.
  const named = g.plates.filter(
    (p) =>
      !crop || (p.left >= crop.x && p.left + p.width <= crop.x + crop.width && p.top >= crop.y && p.top + p.height <= crop.y + crop.height),
  );

  const onKeyDown = (event: KeyboardEvent, district: DistrictId) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect?.(district);
      return;
    }
    const next = neighbourInDirection(district, event.key);
    if (next === null) return;
    event.preventDefault();
    root.current?.querySelector<SVGGElement>(`[data-district="${next}"]`)?.focus();
  };

  return (
    <svg
      ref={root}
      className={`board${legal ? ' choosing' : ''}`}
      viewBox={crop ? `${crop.x} ${crop.y} ${crop.width} ${crop.height}` : `0 0 ${width} ${height}`}
      width={crop ? undefined : width}
      height={crop ? undefined : height}
      role={onSelect ? 'group' : 'img'}
      aria-label={label}
    >
      <Sheet g={g} wind={wind} />
      {!history && <Earlier g={g} courses={earlier} />}
      {oldBed && <path className="channel old" d={courseLine(g, oldBed)} strokeWidth={g.riverWidth} />}
      {g.plates.map((plate) => (
        <PlateBase
          key={plate.district}
          plate={plate}
          silt={districts[plate.district]!.silt}
          wet={flooded.has(plate.district)}
          wasWet={wasFlooded.has(plate.district)}
          beside={beside.has(plate.district)}
          dim={harvest && !flooded.has(plate.district) && !beside.has(plate.district)}
        />
      ))}
      {history && <Earlier g={g} courses={earlier} strong />}
      <circle className="spring" cx={g.head.x} cy={g.head.y} r={g.riverWidth * 0.95} />
      {projection && <Projection g={g} course={projection} />}
      {turning && <TurningRiver g={g} turning={turning} />}
      <River g={g} course={course} growing={turning?.won ? turning.tier : null} />
      {g.plates.map((plate) => {
        const place = districts[plate.district]!;
        const centres = slotCentres(plate, slots);
        const here = ghost?.district === plate.district ? ghost : null;
        const raising = here?.kind === 'stilthouse';
        return (
          <g key={plate.district}>
            {centres.map((slot, i) => {
              const piece = place.pieces[i];
              if (piece && !(raising && piece.owner === here.seat)) {
                const Shape = piece.kind === 'steading' ? Steading : Stilthouse;
                return <Shape key={`${piece.owner}-${piece.kind}`} house={houses[piece.owner]!} {...slot} className="piece" />;
              }
              const ghostHere =
                here && here.kind !== 'levee' && (piece ? piece.owner === here.seat : i === place.pieces.length && !raising);
              if (ghostHere) {
                const Shape = here.kind === 'steading' ? Steading : Stilthouse;
                return <Shape key="ghost" house={houses[here.seat]!} {...slot} className="piece ghost" />;
              }
              return <circle key={`empty-${i}`} className="slot" cx={slot.x} cy={slot.y} r={Math.max(1.4, slot.size * 0.075)} />;
            })}
            {place.levee !== null && <Bank plate={plate} house={houses[place.levee]!} strength={leveeStrengths[plate.district] ?? null} />}
            {here?.kind === 'levee' && <Bank plate={plate} house={houses[here.seat]!} strength={null} ghost />}
          </g>
        );
      })}
      {names && named.map((plate) => <Name key={plate.district} g={g} plate={plate} silt={districts[plate.district]!.silt} />)}
      {g.plates.map((plate) => {
        const id = plate.district;
        const can = legal?.has(id) ?? false;
        const state = [can && 'legal', selected === id && 'selected', noticed.has(id) && 'noticed'].filter(Boolean).join(' ');
        if (!onSelect) {
          return state ? <Outline key={id} plate={plate} className={state} /> : null;
        }
        return (
          // biome-ignore lint/a11y/useSemanticElements: an SVG cannot hold a real button
          <g
            key={id}
            data-district={id}
            data-legal={can || undefined}
            className={`district ${state}`}
            role="button"
            tabIndex={id === home ? 0 : -1}
            aria-label={describe?.(id) ?? districtName(id)}
            aria-pressed={selected === id}
            onClick={() => onSelect(id)}
            onKeyDown={(event) => onKeyDown(event, id)}
          >
            <rect className="touch" x={plate.x - g.dx / 2} y={plate.top - g.dy * 0.08} width={g.dx} height={g.dy * 0.98} />
            <Outline plate={plate} />
          </g>
        );
      })}
      <g className="gains">
        {gains.map((gain) => {
          const plate = g.plates[gain.district]!;
          const stack = gains.filter((other) => other.district === gain.district);
          const at = stack.indexOf(gain);
          const size = Math.max(13, Math.min(21, g.dx * 0.17));
          return (
            <text
              key={gain.key}
              className={`gain ${gain.kind}`}
              x={plate.x + (at - (stack.length - 1) / 2) * size * 1.9}
              y={plate.top - size * 0.1}
              fontSize={size}
              textAnchor="middle"
            >
              {gain.text}
            </text>
          );
        })}
      </g>
    </svg>
  );
});

/** Courses of past floods, the most recent the clearest. */
function Earlier({ g, courses, strong = false }: { g: Geometry; courses: number[][]; strong?: boolean }) {
  const [least, more] = strong ? [0.3, 0.4] : [0.16, 0.2];
  return courses.map((course, i) => (
    <path
      key={i}
      className="channel"
      d={courseLine(g, course)}
      strokeWidth={g.riverWidth * 0.9}
      opacity={least + (more * (i + 1)) / courses.length}
    />
  ));
}

function Outline({ plate, className = '' }: { plate: Plate; className?: string }) {
  const r = plate.width * CORNER;
  return (
    <g className={`outline ${className}`}>
      <rect className="halo" x={plate.left} y={plate.top} width={plate.width} height={plate.height} rx={r} />
      <rect className="ring" x={plate.left} y={plate.top} width={plate.width} height={plate.height} rx={r} />
    </g>
  );
}

/** The survey sheet: frame, scale ticks, tier numerals, the sea and the wind. */
function Sheet({ g, wind }: { g: Geometry; wind: Side | null }) {
  const { width: w, height: h } = g;
  const small = Math.max(10, Math.min(15, g.dx * 0.125));
  const columns = 24;
  const rows = 16;
  const ticks: string[] = [];
  for (let i = 1; i < columns; i++) ticks.push(`M${(i * w) / columns},0v${i % 4 ? 4 : 8}`);
  // On a phone the tier numerals need the edge to themselves.
  const sides = w >= 560;
  for (let i = 1; sides && i < rows; i++) ticks.push(`M0,${(i * h) / rows}h${i % 4 ? 4 : 8}M${w},${(i * h) / rows}h${i % 4 ? -4 : -8}`);
  const waves = [0.62, 0.86].map((at) => {
    const y = g.seaY + (h - g.seaY) * at;
    const length = g.dx * 0.34;
    const count = Math.ceil(w / length) + 1;
    return `M${-length / 2 + at * length},${y}${`q${length / 4},${-length * 0.09} ${length / 2},0t${length / 2},0`.repeat(count)}`;
  });
  return (
    <g className="sheet">
      <rect className="paper" width={w} height={h} />
      <rect className="sea" x={0} y={g.seaY} width={w} height={h - g.seaY} />
      <path className="wave" d={waves.join('')} />
      <path className="tick" d={ticks.join('')} />
      {TIER_NUMERALS.map((numeral, i) => {
        const plate = plateAt(g, i + 1, 0);
        return (
          <text
            key={numeral}
            className="numeral"
            x={sides ? w * 0.022 : small * 0.75}
            y={plate.y - (sides ? 0 : plate.height * 0.5 + small * 0.75)}
            fontSize={small * 1.15}
            textAnchor={sides ? 'middle' : 'start'}
            dominantBaseline="central"
          >
            {numeral}
          </text>
        );
      })}
      <text className="place" x={g.head.x + g.riverWidth * 1.6} y={g.head.y} fontSize={small} dominantBaseline="central">
        {HEAD_NAME}
      </text>
      <text className="place" x={small * 1.4} y={g.head.y} fontSize={small} dominantBaseline="central">
        West
      </text>
      <text className="place" x={w - small * 1.4} y={g.head.y} fontSize={small} textAnchor="end" dominantBaseline="central">
        East
      </text>
      {wind && <Wind g={g} wind={wind} small={small} />}
    </g>
  );
}

function Wind({ g, wind, small }: { g: Geometry; wind: Side; small: number }) {
  const sign = wind === 'W' ? -1 : 1;
  const x = g.width / 2 + sign * g.width * 0.3;
  const y = g.head.y;
  const l = g.dx * 0.42;
  const line = (dy: number, k: number) => `M${x - sign * l * k},${y + dy}H${x + sign * l * 0.4}`;
  return (
    <g className="wind">
      <path
        d={`${line(-small * 0.42, 0.55)}${line(0, 0.8)}${line(small * 0.42, 0.45)}M${x + sign * l * 0.14},${y - small * 0.72}L${x + sign * l * 0.42},${y}L${x + sign * l * 0.14},${y + small * 0.72}`}
      />
      <text x={x - sign * l * 0.95} y={y} fontSize={small * 0.95} textAnchor={wind === 'W' ? 'start' : 'end'} dominantBaseline="central">
        Wind
      </text>
    </g>
  );
}

function stripPath(plate: Plate): string {
  const r = plate.width * CORNER;
  const bottom = plate.top + plate.stripHeight;
  return `M${plate.left},${bottom}V${plate.top + r}a${r},${r} 0 0 1 ${r},${-r}h${plate.width - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${bottom}Z`;
}

function PlateBase({
  plate,
  silt,
  wet,
  wasWet,
  beside,
  dim,
}: {
  plate: Plate;
  silt: number;
  wet: boolean;
  wasWet: boolean;
  beside: boolean;
  dim: boolean;
}) {
  const r = plate.width * CORNER;
  return (
    <g className={`plate silt-${silt}${wet ? ' wet' : ''}${beside ? ' beside' : ''}${dim ? ' dim' : ''}`}>
      <rect className="land" x={plate.left} y={plate.top} width={plate.width} height={plate.height} rx={r} />
      <path className={`strip${wasWet ? ' was-wet' : ''}`} d={stripPath(plate)} />
      <path className="bank" d={`M${plate.left},${plate.top + plate.stripHeight}h${plate.width}`} />
      <rect className="edge" x={plate.left} y={plate.top} width={plate.width} height={plate.height} rx={r} />
    </g>
  );
}

function River({ g, course, growing }: { g: Geometry; course: number[]; growing: number | null }) {
  if (course.length === 0) return null;
  const legs = coursePaths(g, course);
  const w = g.riverWidth;
  const mouths = course.length === TIER_COUNT ? mouthPaths(g, course[TIER_COUNT - 1]!) : [];
  return (
    <g className="river">
      {legs.map((d, i) => (
        <g key={`${i + 1}-${course[i]}`} className={growing === i + 1 ? 'leg growing' : 'leg'}>
          <path className="banks" d={d} strokeWidth={w + 2.4} pathLength={1} />
        </g>
      ))}
      {mouths.map((d) => (
        <path key={d} className="banks mouth" d={d} strokeWidth={w * 0.62 + 2} />
      ))}
      {course.map((position, i) => (
        <path
          key={`${i + 1}-${position}`}
          className={growing === i + 1 ? 'pool filling' : 'pool'}
          d={stripPath(plateAt(g, i + 1, position))}
        />
      ))}
      {legs.map((d, i) => (
        <path
          key={`${i + 1}-${course[i]}`}
          className={growing === i + 1 ? 'water growing' : 'water'}
          d={d}
          strokeWidth={w}
          pathLength={1}
        />
      ))}
      {mouths.map((d) => (
        <path key={d} className="water mouth" d={d} strokeWidth={w * 0.62} />
      ))}
      {/* The key makes the water flow afresh with every tier the river enters. */}
      <path key={course.join()} className="current" d={`${legs.join('')}${mouths.join('')}`} strokeWidth={Math.max(1, w * 0.13)} />
    </g>
  );
}

/** Two trickles that swell as the cards are counted. The stronger becomes the river and the other dries up. */
function TurningRiver({ g, turning }: { g: Geometry; turning: Turning }) {
  const paths = branches(g, turning.tier, turning.above);
  return (
    <g className="turning">
      {(['W', 'E'] as const).map((side) => {
        const push = side === 'W' ? turning.west : turning.east;
        const lost = turning.won !== null && turning.won !== side;
        return (
          <path
            key={side}
            d={paths[side]}
            className={lost ? 'trickle dry' : 'trickle'}
            strokeWidth={lost ? 0 : g.riverWidth * (0.16 + 0.62 * push)}
          />
        );
      })}
    </g>
  );
}

function Projection({ g, course }: { g: Geometry; course: number[] }) {
  return <path className="projection" d={coursePaths(g, course).join('')} strokeWidth={Math.max(1.6, g.riverWidth * 0.26)} />;
}

function Bank({ plate, house, strength, ghost = false }: { plate: Plate; house: HouseId; strength: number | null; ghost?: boolean }) {
  const size = plate.stripHeight * 0.62;
  return (
    <g className={ghost ? 'ghost' : ''}>
      <Levee house={house} strength={strength} x={plate.x} y={plate.top + plate.stripHeight} width={plate.width} size={size} />
    </g>
  );
}

function Name({ g, plate, silt }: { g: Geometry; plate: Plate; silt: number }) {
  const size = Math.max(10, Math.min(14, g.dx * 0.112));
  const name = districtName(plate.district);
  const lines = plate.width < 84 ? name.split(/ (?=\S+$)/) : [name];
  const bottom = plate.top + plate.height;
  const pip = Math.max(2.6, g.dx * 0.03);
  return (
    <g className="name">
      {Array.from({ length: silt }, (_, i) => (
        <circle key={`silt-${i + 1}`} className="pip" cx={plate.x + (i - (silt - 1) / 2) * pip * 2.7} cy={bottom} r={pip} />
      ))}
      <text x={plate.x} y={bottom + size * (silt > 0 ? 1.35 : 1.15)} fontSize={size} textAnchor="middle">
        {lines.map((line, i) => (
          <tspan key={line} x={plate.x} dy={i === 0 ? 0 : size * 0.98}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

import { COLOURS, HOUSES, type HouseId, MARK_BOX } from '@game/data';
import { onHouse } from '@game/ui';

/** Paper pieces for the full board, in millimetres. */
export const FOLD = {
  width: 17.5,
  steading: { face: 19, base: 11, tab: 6 },
  stilthouse: { face: 34, base: 11, tab: 6 },
} as const;

export type FoldKind = 'steading' | 'stilthouse';

/** The length of the strip before it is folded: two faces, a base and a tab to glue. */
export function stripLength(kind: FoldKind): number {
  const { face, base, tab } = FOLD[kind];
  return 2 * face + base + tab;
}

function Mark({
  house,
  x,
  y,
  size,
  colour,
  weight = 3.2,
}: {
  house: HouseId;
  x: number;
  y: number;
  size: number;
  colour: string;
  weight?: number;
}) {
  return (
    <path
      d={HOUSES[house].mark}
      transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / MARK_BOX})`}
      fill="none"
      stroke={colour}
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** One side of a paper piece, drawn upright: a roof over a wall, or a house on three legs over water. */
function Face({ house, kind }: { house: HouseId; kind: FoldKind }) {
  const w = FOLD.width;
  const { face } = FOLD[kind];
  const { colour } = HOUSES[house];
  const light = onHouse(house);
  const wall = 19;
  const roof = 5.5;
  return (
    <g>
      <rect width={w} height={wall} fill={colour} />
      <path d={Array.from({ length: 9 }, (_, i) => `M${1 + i * 1.94},0.600v${roof - 1.2}`).join('')} stroke={light} strokeWidth={0.45} />
      <path d={`M0,${roof}h${w}`} stroke={light} strokeWidth={0.8} />
      <Mark house={house} x={w / 2} y={roof + (wall - roof) / 2 + 0.2} size={11.5} colour={light} />
      {kind === 'stilthouse' && (
        <g>
          <rect y={wall} width={w} height={face - wall} fill="#e4f0f8" />
          <path
            d={`M0,${face - 4}q2.200,-1.600 4.375,0t4.375,0t4.375,0t4.375,0M0,${face - 1.6}q2.200,-1.600 4.375,0t4.375,0t4.375,0t4.375,0`}
            fill="none"
            stroke={COLOURS.river}
            strokeWidth={0.5}
          />
          <path d={`M2.600,${wall}V${face}M${w / 2},${wall}V${face}M${w - 2.6},${wall}V${face}`} stroke={COLOURS.ink} strokeWidth={2} />
        </g>
      )}
    </g>
  );
}

/** A strip that folds into a small tent: tab, back, front and base. The back is printed head to head with the front. */
export function FoldUp({ house, kind, x, y }: { house: HouseId; kind: FoldKind; x: number; y: number }) {
  const w = FOLD.width;
  const { face, base, tab } = FOLD[kind];
  const ridge = tab + face;
  const length = stripLength(kind);
  return (
    <g transform={`translate(${x} ${y})`} data-piece={kind}>
      <rect width={w} height={length} fill="#fff" />
      <text x={w / 2} y={tab / 2} fontSize={2.5} textAnchor="middle" dominantBaseline="central" fill={COLOURS.ink}>
        glue
      </text>
      <g transform={`translate(${w} ${ridge}) rotate(180)`}>
        <Face house={house} kind={kind} />
      </g>
      <g transform={`translate(0 ${ridge})`}>
        <Face house={house} kind={kind} />
      </g>
      <rect y={ridge + face} width={w} height={base} fill="#fff" />
      <text x={w / 2} y={ridge + face + base / 2} fontSize={2.5} textAnchor="middle" dominantBaseline="central" fill={COLOURS.ink}>
        base
      </text>
      <path d={`M0,${tab}h${w}M0,${ridge}h${w}M0,${ridge + face}h${w}`} className="fold" />
      <rect width={w} height={length} fill="none" className="cut-line" />
    </g>
  );
}

const SEAL =
  'M20 1.500l4.3 3.2 5.3-.6 2.1 4.900 4.900 2.1-.6 5.300L39 20l-3 4.300.6 5.300-4.900 2.1-2.1 4.900-5.300-.6L20 38.500l-4.300-3.200-5.300.6-2.1-4.900-4.900-2.1.6-5.300L1 20l3-4.300-.6-5.300 4.900-2.100 2.100-4.900 5.300.6Z';

/** A seal, drawn on a square so it can be cut with four straight cuts. */
export function SealToken({ house, x, y, size }: { house: HouseId; x: number; y: number; size: number }) {
  const s = size / 44;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={size} height={size} fill="#fff" className="cut-line" />
      <g transform={`scale(${s}) translate(2 2)`}>
        <path d={SEAL} fill={HOUSES[house].colour} stroke={COLOURS.ink} strokeWidth={1.2} />
      </g>
      <Mark house={house} x={size / 2} y={size / 2} size={size * 0.5} colour={onHouse(house)} weight={3} />
    </g>
  );
}

export function ScoreMarker({ house, x, y, size }: { house: HouseId; x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={size} height={size} fill={HOUSES[house].colour} className="cut-line" />
      <Mark house={house} x={size / 2} y={size / 2} size={size * 0.78} colour={onHouse(house)} />
    </g>
  );
}

/** Flat tokens for the first-table kit: a solid house, or a house on three legs. */
export function FlatPiece({ house, kind, x, y, size }: { house: HouseId; kind: FoldKind; x: number; y: number; size: number }) {
  const s = size / 24;
  const stilts = kind === 'stilthouse';
  return (
    <g transform={`translate(${x} ${y})`} data-piece={kind}>
      <rect width={size} height={size} fill="#fff" className="cut-line" />
      <g transform={`scale(${s})`} stroke="#000" strokeWidth={1.2} strokeLinejoin="round">
        {stilts ? (
          <>
            <path d="M6 13V22M12 13V22M18 13V22" strokeWidth={2.2} />
            <path d="M3.500 8.500L12 2L20.500 8.500V15H3.500Z" fill="#fff" />
          </>
        ) : (
          <path d="M3 11L12 3.500L21 11V21.500H3Z" fill="#000" />
        )}
      </g>
      <Mark
        house={house}
        x={size / 2}
        y={stilts ? size * 0.43 : size * 0.58}
        size={size * (stilts ? 0.36 : 0.46)}
        colour={stilts ? '#000' : '#fff'}
        weight={4}
      />
    </g>
  );
}

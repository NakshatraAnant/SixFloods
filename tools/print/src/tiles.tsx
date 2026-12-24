import type { ReactNode } from 'react';
import { BOARD_SIZE } from './PrintBoard.tsx';
import { Overlay, PAPER, Sheet } from './sheet.tsx';

/** How a board is spread over A4 sheets laid sideways. */
export interface Tiling {
  columns: number;
  rows: number;
  /** Size on paper compared with the full 760 by 510 mm board. */
  scale: number;
  /** Millimetres by which each sheet runs under the next. */
  overlap: number;
}

const MARGIN = 10;
const WINDOW = { width: PAPER['a4-wide'].width - 2 * MARGIN, height: PAPER['a4-wide'].height - 2 * MARGIN };

/** The largest board that fits on this many sheets. */
export function tiling(columns: number, rows: number, overlap: number, largest = 1): Tiling {
  const width = columns * WINDOW.width - (columns - 1) * overlap;
  const height = rows * WINDOW.height - (rows - 1) * overlap;
  return { columns, rows, overlap, scale: Math.min(largest, width / BOARD_SIZE.width, height / BOARD_SIZE.height) };
}

/** Where a sheet's top left corner falls, in millimetres on the finished board. */
function origin(t: Tiling, column: number, row: number) {
  const width = t.columns * WINDOW.width - (t.columns - 1) * t.overlap;
  const height = t.rows * WINDOW.height - (t.rows - 1) * t.overlap;
  return {
    x: column * (WINDOW.width - t.overlap) - (width - BOARD_SIZE.width * t.scale) / 2,
    y: row * (WINDOW.height - t.overlap) - (height - BOARD_SIZE.height * t.scale) / 2,
  };
}

const diamond = (x: number, y: number, r = 2.6) => `M${x - r},${y}L${x},${y - r}L${x + r},${y}L${x},${y + r}Z`;

/** One A4 sheet of the board, with the marks that line it up with its neighbours. */
export function BoardTile({ t, column, row, board, name }: { t: Tiling; column: number; row: number; board: ReactNode; name: string }) {
  const at = origin(t, column, row);
  const seams = {
    left: column > 0,
    right: column < t.columns - 1,
    top: row > 0,
    bottom: row < t.rows - 1,
  };
  // Every mark sits where the edge of one sheet meets the sheet beneath, so half of it is on each.
  const rightSeam = WINDOW.width - t.overlap;
  const bottomSeam = WINDOW.height - t.overlap;
  const downs = [0.2, 0.5, 0.8].map((k) => k * (WINDOW.height - t.overlap));
  const acrosses = [0.2, 0.5, 0.8].map((k) => k * (WINDOW.width - t.overlap));
  const marks = [
    ...(seams.left ? downs.map((y) => diamond(0, y)) : []),
    ...(seams.right ? downs.map((y) => diamond(rightSeam, y)) : []),
    ...(seams.top ? acrosses.map((x) => diamond(x, 0)) : []),
    ...(seams.bottom ? acrosses.map((x) => diamond(x, bottomSeam)) : []),
  ];
  const [l, r, u, d] = [MARGIN, MARGIN + WINDOW.width, MARGIN, MARGIN + WINDOW.height];
  const cut = [seams.left ? `M${l},${u - 6}V${d + 6}` : '', seams.top ? `M${l - 6},${u}H${r + 6}` : ''].join('');
  const number = row * t.columns + column + 1;
  const rowName = t.rows === 2 ? ['top', 'bottom'][row] : ['top', 'middle', 'bottom'][row];
  const columnName = t.columns === 2 ? ['left', 'right'][column] : ['left', 'centre', 'right'][column];
  // Crop marks where the finished board ends on this sheet.
  const edge = { left: -at.x, top: -at.y, right: BOARD_SIZE.width * t.scale - at.x, bottom: BOARD_SIZE.height * t.scale - at.y };
  const inX = (x: number) => x >= 0 && x <= WINDOW.width;
  const inY = (y: number) => y >= 0 && y <= WINDOW.height;
  const crops: string[] = [];
  for (const x of [edge.left, edge.right]) {
    if (!inX(x)) continue;
    if (inY(edge.top)) crops.push(`M${l + x},${u + edge.top - 1.5}v-5`);
    if (inY(edge.bottom)) crops.push(`M${l + x},${u + edge.bottom + 1.5}v5`);
  }
  for (const y of [edge.top, edge.bottom]) {
    if (!inY(y)) continue;
    if (inX(edge.left)) crops.push(`M${l + edge.left - 1.5},${u + y}h-5`);
    if (inX(edge.right)) crops.push(`M${l + edge.right + 1.5},${u + y}h5`);
  }
  return (
    <Sheet paper="a4-wide">
      <svg
        className="placed"
        style={{ left: `${MARGIN}mm`, top: `${MARGIN}mm`, width: `${WINDOW.width}mm`, height: `${WINDOW.height}mm` }}
        viewBox={`0 0 ${WINDOW.width} ${WINDOW.height}`}
        aria-hidden="true"
      >
        <g transform={`translate(${-at.x} ${-at.y}) scale(${t.scale})`}>{board}</g>
        <path className="join" d={marks.join('')} />
      </svg>
      <Overlay paper="a4-wide">
        <path className="cut" d={cut} />
        <path className="crop" d={crops.join('')} />
        <text x={l} y={PAPER['a4-wide'].height - 4.4} className="tile-name">
          {name}, sheet {number} of {t.columns * t.rows}: {rowName} {columnName}.
          {seams.left || seams.top ? ' Cut along the dashed lines.' : ''}
        </text>
      </Overlay>
    </Sheet>
  );
}

/** A small plan of how the sheets go together. */
export function TilePlan({ t, width }: { t: Tiling; width: number }) {
  const cell = { width: 40, height: (40 * WINDOW.height) / WINDOW.width };
  const [w, h] = [cell.width * t.columns, cell.height * t.rows];
  return (
    <svg viewBox={`-1 -1 ${w + 2} ${h + 2}`} style={{ width: `${width}mm`, display: 'block' }} aria-hidden="true">
      {Array.from({ length: t.columns * t.rows }, (_, i) => {
        const [column, row] = [i % t.columns, Math.floor(i / t.columns)];
        return (
          <g key={i}>
            <rect
              x={column * cell.width}
              y={row * cell.height}
              width={cell.width}
              height={cell.height}
              fill="#fff"
              stroke="#17212b"
              strokeWidth={0.5}
            />
            <text
              x={(column + 0.5) * cell.width}
              y={(row + 0.5) * cell.height}
              fontSize={11}
              textAnchor="middle"
              dominantBaseline="central"
              className="serif"
            >
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

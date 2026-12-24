import type { ReactNode } from 'react';

/** Paper sizes in millimetres. */
export const PAPER = {
  a4: { width: 210, height: 297 },
  'a4-wide': { width: 297, height: 210 },
  'a3-wide': { width: 420, height: 297 },
} as const;
export type Paper = keyof typeof PAPER;

/** One page of paper. Everything on it is placed in millimetres. */
export function Sheet({
  paper = 'a4',
  children,
  foot,
  className = '',
}: {
  paper?: Paper;
  children: ReactNode;
  foot?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`sheet ${paper} ${className}`}>
      {children}
      {foot && <p className="sheet-foot">{foot}</p>}
    </section>
  );
}

/** Lines drawn over a whole page: crop marks, cutting lines, the check ruler. */
export function Overlay({ paper = 'a4', children }: { paper?: Paper; children: ReactNode }) {
  const { width, height } = PAPER[paper];
  return (
    <svg className="overlay" viewBox={`0 0 ${width} ${height}`} style={{ width: `${width}mm`, height: `${height}mm` }} aria-hidden="true">
      {children}
    </svg>
  );
}

const MARK_GAP = 1.5;
const MARK_LENGTH = 4.5;

/** Crop marks for a grid of cuts. They stay outside the printed area, so none is left on a finished piece. */
export function CropMarks({ xs, ys }: { xs: number[]; ys: number[] }) {
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const across = xs.map((x) => `M${x},${top - MARK_GAP}v${-MARK_LENGTH}M${x},${bottom + MARK_GAP}v${MARK_LENGTH}`);
  const down = ys.map((y) => `M${left - MARK_GAP},${y}h${-MARK_LENGTH}M${right + MARK_GAP},${y}h${MARK_LENGTH}`);
  return <path className="crop" d={[...across, ...down].join('')} />;
}

/** Evenly spaced cuts, starting at `from`. */
export function cuts(from: number, size: number, count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => from + i * size);
}

/** The scale bar of the map doubles as the check that the printer has not shrunk the page. */
export function Ruler({ x, y, lines }: { x: number; y: number; lines?: string[] }) {
  const words = lines ?? ['This bar must measure 50 mm. If it does not, print again', 'at 100 percent, with “fit to page” switched off.'];
  return (
    <g className="ruler">
      <rect x={x} y={y} width={50} height={2.6} fill="#fff" stroke="#17212b" strokeWidth={0.25} />
      {[0, 2, 4].map((i) => (
        <rect key={i} x={x + i * 10} y={y} width={10} height={2.6} fill="#17212b" />
      ))}
      <path d={Array.from({ length: 51 }, (_, i) => `M${x + i},${y + 2.6}v${i % 10 === 0 ? 1.8 : i % 5 === 0 ? 1.2 : 0.7}`).join('')} />
      {[0, 10, 20, 30, 40, 50].map((mm) => (
        <text key={mm} x={x + mm} y={y + 7} textAnchor="middle">
          {mm}
        </text>
      ))}
      {words.map((line, i) => (
        <text key={line} x={x + 55} y={y + 2.4 + i * 3.9} className="ruler-words">
          {line}
        </text>
      ))}
    </g>
  );
}

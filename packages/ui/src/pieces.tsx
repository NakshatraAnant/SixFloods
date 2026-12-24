import { COLOURS, HOUSES, MARK_BOX, MARK_STROKE, type HouseId } from '@game/data';

/** White on most House colours. Ombrel's gold is too light for it, so its pieces are lettered in ink. */
export function onHouse(house: HouseId): string {
  return house === 'ombrel' ? COLOURS.ink : '#ffffff';
}

/** Below this size a mark is a smudge, so the House's initial stands in for it. All eight initials differ. */
const MARK_FROM = 24;

interface PieceProps {
  house: HouseId;
  x: number;
  y: number;
  size: number;
  /** Always draw the mark, whatever the size. For print, where units are millimetres. */
  mark?: boolean;
  className?: string;
}

function Emblem({ house, x, y, size, mark }: { house: HouseId; x: number; y: number; size: number; mark: boolean }) {
  const colour = onHouse(house);
  if (mark) {
    const scale = size / MARK_BOX;
    return (
      <path
        d={HOUSES[house].mark}
        transform={`translate(${x - size / 2} ${y - size / 2}) scale(${scale})`}
        fill="none"
        stroke={colour}
        strokeWidth={MARK_STROKE * 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  return (
    <text
      x={x}
      y={y}
      className="initial"
      fill={colour}
      fontSize={size * 0.95}
      textAnchor="middle"
      dominantBaseline="central"
      fontWeight={700}
    >
      {HOUSES[house].name[0]}
    </text>
  );
}

/** A solid house on the ground. */
export function Steading({ house, x, y, size, mark = size >= MARK_FROM, className }: PieceProps) {
  const s = size / 24;
  return (
    <g className={className}>
      <path
        d="M2.5 11.5L12 3L21.5 11.5V21.5H2.5Z"
        transform={`translate(${x - 12 * s} ${y - 12 * s}) scale(${s})`}
        fill={HOUSES[house].colour}
        stroke={COLOURS.ink}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <Emblem house={house} x={x} y={y + 2.3 * s} size={size * 0.56} mark={mark} />
    </g>
  );
}

/** A house standing clear of the water on three legs. Taller than a steading, with its feet on the same ground. */
export function Stilthouse({ house, x, y, size, mark = size >= MARK_FROM, className }: PieceProps) {
  const s = size / 24;
  return (
    <g className={className}>
      <g transform={`translate(${x - 12 * s} ${y - 12 * s}) scale(${s})`} strokeLinejoin="round">
        <path d="M5 8V21.5M12 8V21.5M19 8V21.5" stroke={COLOURS.ink} strokeWidth={2.4} strokeLinecap="butt" fill="none" />
        <path d="M2 0L12 -8.5L22 0V9.5H2Z" fill={HOUSES[house].colour} stroke={COLOURS.ink} strokeWidth={1.1} />
      </g>
      <Emblem house={house} x={x} y={y - 9.3 * s} size={size * 0.52} mark={mark} />
    </g>
  );
}

/** A hachured bank, as a survey draws one, with a tab in its builder's colour showing how hard it pushes. */
export function Levee({
  house,
  strength,
  x,
  y,
  width,
  size,
}: {
  house: HouseId;
  strength: number | null;
  x: number;
  y: number;
  width: number;
  size: number;
}) {
  const teeth = Math.max(6, Math.round(width / (size * 0.8)));
  const left = x - width / 2;
  const tab = { x: left + size * 0.05, y: y - size * 0.55, w: size * 1.5, h: size * 1.45 };
  return (
    <g className="levee">
      <path
        d={`M${left},${y}H${left + width}${Array.from({ length: teeth }, (_, i) => `M${left + ((i + 0.5) * width) / teeth},${y}v${size * 0.5}`).join('')}`}
        stroke={COLOURS.ink}
        strokeWidth={size * 0.24}
        fill="none"
      />
      <rect
        x={tab.x}
        y={tab.y}
        width={tab.w}
        height={tab.h}
        rx={size * 0.2}
        fill={HOUSES[house].colour}
        stroke={COLOURS.ink}
        strokeWidth={size * 0.09}
      />
      <text
        x={tab.x + tab.w / 2}
        y={tab.y + tab.h / 2}
        fontSize={size * 1.25}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
        fill={onHouse(house)}
      >
        {strength ?? HOUSES[house].name[0]}
      </text>
    </g>
  );
}

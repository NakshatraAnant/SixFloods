import { districtAt, positionOf, step, TIER_COUNT, tierOf, type DistrictId, type Side } from '@game/data';

export interface Point {
  x: number;
  y: number;
}

export interface Plate {
  district: DistrictId;
  tier: number;
  position: number;
  /** Centre. */
  x: number;
  y: number;
  left: number;
  top: number;
  width: number;
  height: number;
  /** The channel strip along the top edge. Pieces stand below it. */
  stripHeight: number;
  stripY: number;
}

export interface Geometry {
  width: number;
  height: number;
  dx: number;
  dy: number;
  head: Point;
  riverWidth: number;
  plates: Plate[];
  /** Where the delta meets the sea. */
  seaY: number;
}

/** Places the Head and the 20 districts on a sheet of any size, in pixels on screen and millimetres in print. */
export function boardGeometry(width: number, height: number): Geometry {
  const dx = width / 6.35;
  const dy = (height - 110) / 5.02;
  const plateWidth = dx * 0.84;
  const plateHeight = dy * 0.6;
  const riverWidth = Math.min(dx * 0.15, plateHeight * 0.23);
  const stripHeight = riverWidth * 1.35;
  const plates: Plate[] = [];
  for (let tier = 1; tier <= TIER_COUNT; tier++) {
    for (let position = 0; position <= tier; position++) {
      const x = width / 2 + (position - tier / 2) * dx;
      const y = 64 + (tier - 0.42) * dy;
      const top = y - plateHeight / 2;
      plates.push({
        district: districtAt(tier, position),
        tier,
        position,
        x,
        y,
        left: x - plateWidth / 2,
        top,
        width: plateWidth,
        height: plateHeight,
        stripHeight,
        stripY: top + stripHeight / 2,
      });
    }
  }
  const lastTop = plates[plates.length - 1]!.top;
  return { width, height, dx, dy, head: { x: width / 2, y: 26 }, riverWidth, plates, seaY: lastTop + plateHeight + dy * 0.05 };
}

export function plateAt(g: Geometry, tier: number, position: number): Plate {
  return g.plates[districtAt(tier, position)]!;
}

const n = (value: number) => Number(value.toFixed(2));

/** The channel from the Head, or from a district, to a district in the next tier. */
export function legPath(g: Geometry, tier: number, from: number, to: number): string {
  const end = plateAt(g, tier, to);
  if (tier === 1) {
    const drop = end.stripY - g.head.y;
    return `M${n(g.head.x)},${n(g.head.y)}C${n(g.head.x)},${n(g.head.y + drop * 0.55)} ${n(end.x)},${n(end.stripY - drop * 0.6)} ${n(end.x)},${n(end.stripY)}`;
  }
  const start = plateAt(g, tier - 1, from);
  const sign = Math.sign(end.x - start.x);
  // Along the strip, over the plate's edge, down the gap between two plates, then a lazy bend before the next strip.
  const s = sign * g.dx;
  const [x, y, gap] = [start.x, start.stripY, end.x];
  return [
    `M${n(x)},${n(y)}L${n(x + s * 0.3)},${n(y)}`,
    `C${n(x + s * 0.46)},${n(y)} ${n(gap + s * 0.012)},${n(y + g.dy * 0.07)} ${n(gap + s * 0.012)},${n(y + g.dy * 0.3)}`,
    `C${n(gap + s * 0.012)},${n(y + g.dy * 0.5)} ${n(gap + s * 0.07)},${n(y + g.dy * 0.54)} ${n(gap + s * 0.06)},${n(y + g.dy * 0.68)}`,
    `C${n(gap + s * 0.045)},${n(y + g.dy * 0.82)} ${n(gap)},${n(y + g.dy * 0.8)} ${n(end.x)},${n(end.stripY)}`,
  ].join('');
}

/** The two mouths of a district in the last tier, running down to the sea on either side. */
export function mouthPaths(g: Geometry, position: number): string[] {
  const plate = plateAt(g, TIER_COUNT, position);
  return [-1, 1].map((sign) => {
    const s = sign * g.dx;
    const [x, y, gap] = [plate.x, plate.stripY, plate.x + s * 0.5];
    return [
      `M${n(x)},${n(y)}L${n(x + s * 0.3)},${n(y)}`,
      `C${n(x + s * 0.46)},${n(y)} ${n(gap)},${n(y + g.dy * 0.08)} ${n(gap)},${n(y + g.dy * 0.32)}`,
      `C${n(gap)},${n(y + g.dy * 0.48)} ${n(gap + s * 0.05)},${n(y + g.dy * 0.52)} ${n(gap + s * 0.05)},${n(g.seaY + g.riverWidth)}`,
    ].join('');
  });
}

/** The legs of a course, one for each tier it has reached. */
export function coursePaths(g: Geometry, course: number[]): string[] {
  return course.map((position, i) => legPath(g, i + 1, i === 0 ? 0 : course[i - 1]!, position));
}

/** A whole course as one line, for drawing several over each other. */
export function courseLine(g: Geometry, course: number[]): string {
  const legs = coursePaths(g, course).join('');
  return course.length === TIER_COUNT ? `${legs}${mouthPaths(g, course[TIER_COUNT - 1]!).join('')}` : legs;
}

/** The two ways the river could turn from where it stands. */
export function branches(g: Geometry, tier: number, above: number): Record<Side, string> {
  return { W: legPath(g, tier, above, step(above, 'W')), E: legPath(g, tier, above, step(above, 'E')) };
}

/** Where the pieces stand: one row of three, or two rows of two at a large table. */
export function slotCentres(plate: Plate, slots: number): (Point & { size: number })[] {
  const top = plate.top + plate.stripHeight;
  const room = { width: plate.width * 0.94, height: plate.height - plate.stripHeight };
  if (slots <= 3) {
    const size = Math.min(room.width / 3, room.height * 0.64);
    const gap = Math.min(size * 1.25, room.width / 3);
    return Array.from({ length: slots }, (_, i) => ({ x: plate.x + (i - (slots - 1) / 2) * gap, y: top + room.height * 0.56, size }));
  }
  // Four in a row when the plate is wide enough, otherwise two by two.
  const row = Math.min(room.width / 4, room.height * 0.64);
  const square = Math.min(room.width / 2, room.height * 0.4);
  if (row >= square)
    return Array.from({ length: slots }, (_, i) => ({ x: plate.x + (i - 1.5) * row * 1.02, y: top + room.height * 0.56, size: row }));
  const pitch = Math.min(square * 1.15, room.width / 2);
  return Array.from({ length: slots }, (_, i) => ({
    x: plate.x + ((i % 2) - 0.5) * pitch,
    y: top + room.height * (i < 2 ? 0.28 : 0.75),
    size: square,
  }));
}

/** The next district for each arrow key. */
export function neighbourInDirection(district: DistrictId, key: string): DistrictId | null {
  const tier = tierOf(district);
  const position = positionOf(district);
  if (key === 'ArrowLeft') return position > 0 ? district - 1 : null;
  if (key === 'ArrowRight') return position < tier ? district + 1 : null;
  if (key === 'ArrowUp') return tier > 1 ? districtAt(tier - 1, Math.min(position, tier - 1)) : null;
  if (key === 'ArrowDown') return tier < TIER_COUNT ? districtAt(tier + 1, position) : null;
  return null;
}

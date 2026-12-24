import { districtName, listOf, tierName, tierOf, type DistrictId } from '@game/data';
import { leveeStrength, projectCourse, slotLimit, windOf, type GameEvent, type PlayerView } from '@game/engine';
import { Board, boardGeometry, plateAt, type Gain, type Turning } from '@game/ui';
import { useCallback, useMemo } from 'react';
import type { Moment, Shown } from '../game/session.ts';
import { TIER_BEATS } from '../game/pacing.ts';
import { useSize } from '../parts/hooks.ts';
import { useCompact, usePlay } from './context.tsx';
import { useKeepInSight, type Stretch } from './sight.ts';

/** Tall on a phone, wide on a desk. */
function heightFor(width: number, room: number): number {
  const ratio = Math.max(0.78, Math.min(1.26, 1.26 - ((width - 400) / 420) * 0.48));
  return Math.round(Math.max(Math.min(width * ratio, room), 380));
}

const tierEvent = (moment: Moment | null) =>
  moment?.events.find((event): event is Extract<GameEvent, { type: 'tierResolved' }> => event.type === 'tierResolved');

/** The river being pulled both ways while a tier is counted. */
function turningOf(moment: Moment | null): Turning | null {
  const reveal = tierEvent(moment)?.reveal;
  if (!reveal || !moment) return null;
  const standing = (side: 'west' | 'east') => reveal[side].parts.reduce((sum, part) => sum + (part.kind === 'card' ? 0 : part.strength), 0);
  const counted = moment.beat >= TIER_BEATS.counted;
  const most = Math.max(reveal.west.total, reveal.east.total, 1);
  return {
    tier: reveal.tier,
    above: reveal.side === 'W' ? reveal.position : reveal.position - 1,
    west: (counted ? reveal.west.total : standing('west')) / most,
    east: (counted ? reveal.east.total : standing('east')) / most,
    won: moment.settled ? reveal.side : null,
  };
}

function gainsOf(moment: Moment | null): Gain[] {
  if (!moment) return [];
  const gains: Gain[] = [];
  const beside = new Set<DistrictId>();
  moment.events.forEach((event, i) => {
    const key = `${moment.id}-${i}`;
    if (event.type === 'grain' && event.district !== undefined && !beside.has(event.district)) {
      beside.add(event.district);
      gains.push({ key, district: event.district, text: `+${event.amount}`, kind: 'grain' });
    }
    if (event.type === 'stilthouseScored') gains.push({ key, district: event.district, text: `+${event.points}`, kind: 'points' });
    if (event.type === 'steadingLost') gains.push({ key, district: event.district, text: `+${event.points}`, kind: 'lost' });
    if (event.type === 'leveeTook' && event.points > 0)
      gains.push({ key, district: event.district, text: `+${event.points}`, kind: 'points' });
    if (event.type === 'silted') gains.push({ key, district: event.district, text: `Silt ${event.to}`, kind: 'silt' });
  });
  return gains;
}

/** Districts a rival has just built in. */
function noticedIn(moment: Moment | null, you: number | null): ReadonlySet<DistrictId> {
  const places = new Set<DistrictId>();
  for (const event of moment?.events ?? []) {
    if ((event.type === 'settled' || event.type === 'raised' || event.type === 'embanked' || event.type === 'placed') && event.seat !== you)
      places.add(event.district);
    if (event.type === 'slid' && event.seat !== you) places.add(event.to);
  }
  return places;
}

/** Which river to draw. Between floods the last course still runs. */
function rivers(shown: Shown): { course: number[]; oldBed: number[] | null; earlier: number[][] } {
  const { view } = shown;
  const between =
    view.course.length === 0 && (shown.resting || view.phase === 'omen' || view.phase === 'scoring' || view.phase === 'finished');
  if (between && view.oldBed) return { course: view.oldBed, oldBed: null, earlier: view.courses.slice(0, -1) };
  return { course: view.course, oldBed: view.oldBed, earlier: view.courses.slice(0, -1) };
}

function useProjection(view: PlayerView, seat: number | null): number[] | null {
  return useMemo(() => {
    if (view.phase !== 'commit' || seat === null || !view.own || view.viewer !== seat) return null;
    return projectCourse(view, seat, view.own.commit).map((tier) => tier.position);
  }, [view, seat]);
}

export function Stage() {
  const { shown, choice, telling, you } = usePlay();
  const compact = useCompact();
  const { view, moment, seat } = shown;
  const [frame, size] = useSize<HTMLDivElement>();
  const names = telling.names;

  const describe = useCallback(
    (district: DistrictId) => {
      const place = view.board[district]!;
      const pieces = place.pieces.map((piece) => `${piece.owner === you ? 'your' : `${names[piece.owner]}'s`} ${piece.kind}`);
      const says = [
        `${districtName(district)}, ${tierName(tierOf(district))}`,
        `silt ${place.silt}`,
        pieces.length > 0 ? listOf(pieces) : 'nobody here',
        place.levee === null ? '' : `levee by ${place.levee === you ? 'you' : names[place.levee]}`,
        choice.legal?.has(district) ? 'can be chosen' : '',
      ];
      return says.filter(Boolean).join(', ');
    },
    [view, names, you, choice.legal],
  );

  const strengths = useMemo(() => {
    const result: Record<DistrictId, number> = {};
    view.board.forEach((place, district) => {
      if (place.levee !== null) result[district] = leveeStrength(view, place.levee);
    });
    return result;
  }, [view]);

  const { course, oldBed, earlier } = rivers(shown);
  const harvest = shown.resting || ['beside', 'under', 'silt', 'discard', 'scoring'].includes(view.phase);
  const projection = useProjection(view, seat);
  const houses = useMemo(() => view.players.map((player) => player.house), [view.players]);
  const turning = useMemo(() => turningOf(moment), [moment]);
  const gains = useMemo(() => gainsOf(moment), [moment]);
  const noticed = useMemo(() => noticedIn(moment, you), [moment, you]);

  const width = Math.floor(size?.width ?? 0);
  // On a phone the board makes its own height. On a desk it fills the room it is given.
  const height = heightFor(width, compact || !size ? Number.POSITIVE_INFINITY : Math.floor(size.height));
  const watch = useMemo((): Stretch | null => {
    if (width === 0) return null;
    const g = boardGeometry(width, height);
    if (choice.district !== null) {
      const plate = plateAt(g, tierOf(choice.district), 0);
      return { from: plate.top - 10, to: plate.top + plate.height + 34 };
    }
    if (turning) {
      const [above, here] = [turning.tier === 1 ? null : plateAt(g, turning.tier - 1, 0), plateAt(g, turning.tier, 0)];
      return { from: above ? above.top - 6 : 0, to: here.top + here.height + 34 };
    }
    return choice.mode !== null || harvest ? { from: 0, to: height } : null;
  }, [width, height, choice.district, choice.mode, turning, harvest]);
  useKeepInSight(() => frame.current, watch);

  return (
    <div className="stage" ref={frame}>
      {width > 0 && (
        <Board
          width={width}
          height={height}
          districts={view.board}
          houses={houses}
          slots={slotLimit(view)}
          leveeStrengths={strengths}
          course={course}
          oldBed={oldBed}
          earlier={earlier}
          history={view.phase === 'finished'}
          turning={turning}
          projection={projection}
          legal={choice.legal}
          selected={choice.district}
          ghost={choice.ghost}
          gains={gains}
          harvest={harvest && course.length > 0}
          noticed={noticed}
          wind={view.omen && view.phase !== 'finished' ? windOf(view) : null}
          describe={describe}
          onSelect={choice.pick}
        />
      )}
    </div>
  );
}

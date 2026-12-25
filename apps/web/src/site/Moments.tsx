import { count, type DistrictId, findDistrict, type HouseId, positionOf, RULES } from '@game/data';
import { besideGrain, createGame, stilthouseFlood } from '@game/engine';
import { Board, type BoardProps, boardGeometry, CurrentBack, CurrentFace, plateAt } from '@game/ui';
import { type ReactNode, useMemo } from 'react';

const SHEET = { width: 900, height: 700 };
const HOUSES: HouseId[] = ['ishel', 'kesh', 'tiska'];
const COURSE = ['Bellwether', 'Tern Market', 'Marl Cross', 'The Shallows', 'Amber Mouth'].map((name) => positionOf(findDistrict(name)));

/** One turn of the river: the district it stands in, and the two it can go to. */
function oneTurn(): BoardProps['crop'] {
  const g = boardGeometry(SHEET.width, SHEET.height);
  const [above, west] = [plateAt(g, 2, 1), plateAt(g, 3, 1)];
  const y = above.top - g.dy * 0.3;
  const width = g.dx * 2.3;
  return { x: above.x - width / 2, y, width, height: west.top + west.height + g.dy * 0.3 - y };
}

/** The same place at three moments of one flood, with what the rules engine says each piece earns. */
export function Moments() {
  const { build, gains } = useMemo(() => {
    const s = createGame({ players: HOUSES.map((house) => ({ name: house, house })), rules: { ...RULES, minPlayers: 3 } }, 'three moments');
    const [lantern, marl, sedge] = ['Lantern Bar', 'Marl Cross', 'Sedge Gate'].map(findDistrict) as [DistrictId, DistrictId, DistrictId];
    const before = structuredClone(s.board);
    before[lantern]!.pieces.push({ owner: 0, kind: 'steading' });
    before[marl]!.pieces.push({ owner: 1, kind: 'steading' }, { owner: 0, kind: 'steading' });
    before[sedge]!.pieces.push({ owner: 2, kind: 'steading' });
    s.board = structuredClone(before);
    s.board[marl]!.pieces[1]!.kind = 'stilthouse';
    return {
      build: s.board,
      gains: [
        { key: 'beside', district: lantern, text: `+${besideGrain(s, lantern)} grain`, kind: 'grain' as const },
        { key: 'stilts', district: marl, text: `+${count(stilthouseFlood(s, 0, marl).points, 'point')}`, kind: 'points' as const },
      ],
    };
  }, []);
  const spot = { ...SHEET, crop: oneTurn(), districts: build, houses: HOUSES, slots: 3, oldBed: null };
  return (
    <ol className="moments">
      <Moment
        name="Build"
        words="Settle new land, raise a house on stilts, or bank up a levee. Then talk: trade grain and make promises."
        picture={<Board {...spot} course={[]} label="Houses on the delta. One of them stands on stilts." />}
      />
      <Moment
        name="Push"
        words="Everyone lays cards face down, pointing west or east. Nobody knows what the others chose."
        picture={
          <>
            <Board
              {...spot}
              course={COURSE.slice(0, 2)}
              turning={{ tier: 3, above: COURSE[1]!, west: 0.5, east: 0.5, won: null }}
              label="The river has reached Tern Market and could turn either way."
            />
            <span className="moment-cards" aria-hidden="true">
              <span>
                <CurrentBack house="kesh" />
                <CurrentBack house="tiska" />
              </span>
              <span>
                <CurrentFace strength={4} side="E" />
              </span>
            </span>
          </>
        }
      />
      <Moment
        name="Let it run"
        words="The cards turn over, and the stronger side bends the river. Land beside it pays grain. A house under it is lost, unless it stands on stilts."
        picture={
          <Board
            {...spot}
            course={COURSE}
            gains={gains}
            ghost={{ district: findDistrict('Marl Cross'), kind: 'steading', seat: 1 }}
            harvest
            label="The river runs under the house on stilts, which scores. The house beside it earns grain."
          />
        }
      />
    </ol>
  );
}

function Moment({ name, words, picture }: { name: string; words: string; picture: ReactNode }) {
  return (
    <li>
      <div className="moment-picture">{picture}</div>
      <h3>{name}</h3>
      <p>{words}</p>
    </li>
  );
}

import {
  DISTRICT_COUNT,
  districtName,
  EXAMPLE,
  type FigureId,
  findDistrict,
  HOUSES,
  type HouseId,
  listOf,
  positionOf,
  type Rules,
  TIER_COUNT,
  TIER_NUMERALS,
} from '@game/data';
import {
  besideDistricts,
  besideGrain,
  createGame,
  type District,
  decideTier,
  describePart,
  describeReason,
  leveeStrength,
  lostSteadingPoints,
  type PublicState,
  type PushSide,
  playExample,
  siltAdded,
  stilthouseFlood,
  type Telling,
  type TierReveal,
} from '@game/engine';
import { useMemo } from 'react';
import { Board, type BoardProps, type Gain } from '../Board.tsx';
import { CurrentFace, PlainBack } from '../cards.tsx';
import { boardGeometry, plateAt } from '../geometry.ts';
import { Levee, Steading, Stilthouse } from '../pieces.tsx';

/** Boards in the rulebook are drawn at this size, then shrunk or cropped, so that their names stay readable. */
const SHEET = { width: 560, height: 470 };

const emptyDelta = (): District[] => Array.from({ length: DISTRICT_COUNT }, () => ({ silt: 0, levee: null, pieces: [] }));

const position = (name: string) => positionOf(findDistrict(name));

/** The lines "Mira 5 + Sluice 2" and so on, for one side of a junction. */
export function pushLines(side: PushSide, telling: Telling): string[] {
  return side.parts.map((part) => describePart(part, telling));
}

function DeltaFigure() {
  const districts = emptyDelta();
  const put = (name: string, owner: number, kind: 'steading' | 'stilthouse' = 'steading') =>
    districts[findDistrict(name)]!.pieces.push({ owner, kind });
  put('Upper Weir', 0);
  put('Tern Market', 1, 'stilthouse');
  put('Sedge Gate', 2);
  put('Lantern Bar', 3);
  put('Heron Stair', 0, 'stilthouse');
  put('Netmakers', 2);
  put('Netmakers', 1);
  put('Long Reed', 3);
  put('Amber Mouth', 0);
  put('Last Light', 1);
  districts[findDistrict('Bellwether')]!.silt = 1;
  districts[findDistrict('Tern Market')]!.silt = 1;
  districts[findDistrict('Amber Mouth')]!.silt = 2;
  districts[findDistrict('Lantern Bar')]!.levee = 3;
  return (
    <Board
      {...SHEET}
      districts={districts}
      houses={['ishel', 'kesh', 'tiska', 'varrun']}
      slots={3}
      course={['Bellwether', 'Tern Market', 'Marl Cross', 'The Shallows', 'Amber Mouth'].map(position)}
      oldBed={null}
      label="The board: the river runs from the Head, through one district in each of five tiers, to the sea."
    />
  );
}

/** One district, drawn large, with its parts named. */
function DistrictFigure() {
  const plate = { x: 86, y: 34, w: 188, h: 104, strip: 26 };
  const slot = (i: number) => plate.x + plate.w * (0.2 + i * 0.3);
  const label = (x: number, y: number, words: string[], anchor: 'start' | 'end' | 'middle' = 'start') => (
    <text x={x} y={y} textAnchor={anchor}>
      {words.map((line, i) => (
        <tspan key={line} x={x} dy={i === 0 ? 0 : 13}>
          {line}
        </tspan>
      ))}
    </text>
  );
  return (
    <svg
      viewBox="-26 0 386 176"
      className="figure-drawing"
      role="img"
      aria-label="One district close up: the channel, the levee, the slots and the silt."
    >
      <rect x={plate.x} y={plate.y} width={plate.w} height={plate.h} rx={12} className="land" />
      <path
        d={`M${plate.x},${plate.y + plate.strip}V${plate.y + 12}a12,12 0 0 1 12,-12h${plate.w - 24}a12,12 0 0 1 12,12v${plate.strip - 12}Z`}
        className="channel"
      />
      <rect x={plate.x} y={plate.y} width={plate.w} height={plate.h} rx={12} className="edge" />
      <Levee house="varrun" strength={3} x={plate.x + plate.w / 2} y={plate.y + plate.strip} width={plate.w} size={13} />
      <Steading house="varrun" x={slot(0)} y={plate.y + 70} size={36} />
      <Stilthouse house="ishel" x={slot(1)} y={plate.y + 70} size={36} />
      <circle cx={slot(2)} cy={plate.y + 72} r={3} className="empty" />
      {[0, 1].map((i) => (
        <circle key={i} cx={plate.x + plate.w / 2 - 7 + i * 14} cy={plate.y + plate.h} r={5.5} className="pip" />
      ))}
      <text x={plate.x + plate.w / 2} y={plate.y + plate.h + 20} textAnchor="middle" className="strong">
        {districtName(findDistrict('Tern Market'))}
      </text>
      <path
        className="pointer"
        d={`M78,24L112,42M78,72L${plate.x + 12},${plate.y + plate.strip + 6}M282,88L${slot(2) + 7},${plate.y + 72}M282,144L${plate.x + plate.w / 2 + 16},${plate.y + plate.h + 1}`}
      />
      {label(76, 14, ['The channel, where', 'the river runs'], 'end')}
      {label(76, 74, ['A levee'], 'end')}
      {label(286, 86, ['A slot for', 'one piece'])}
      {label(286, 144, ['Silt, here 2'])}
    </svg>
  );
}

function PiecesFigure() {
  const names = 100;
  return (
    <svg viewBox="0 0 360 112" className="figure-drawing" role="img" aria-label="A steading, a stilthouse and a levee.">
      <path d="M12 80H348" className="ground" />
      <Steading house="ishel" x={62} y={56} size={54} />
      <Stilthouse house="ishel" x={170} y={56} size={54} />
      <Levee house="varrun" strength={3} x={288} y={66} width={104} size={17} />
      <text x={62} y={names} textAnchor="middle">
        Steading
      </text>
      <text x={170} y={names} textAnchor="middle">
        Stilthouse
      </text>
      <text x={288} y={names} textAnchor="middle">
        Levee
      </text>
    </svg>
  );
}

/** How to turn a card so that west stays west. Shown wherever people learn to turn cards. */
export function HowToTurn() {
  const cards = [4, 127, 250];
  const w = 106;
  const h = (w * 63) / 88;
  const top = 18;
  const ends = (x: number) => (
    <>
      <text x={x + 2} y={12} className="end">
        West
      </text>
      <text x={x + w - 2} y={12} textAnchor="end" className="end">
        East
      </text>
    </>
  );
  const arrow = (x: number) => (
    <path className="turn-arrow" d={`M${x},${top + 10}q26,${h / 2 - 12} 0,${h - 24}m9,-9l-9,9.500l-10,-7.500`} />
  );
  const middle = cards[1]! + w / 2;
  return (
    <svg
      viewBox="0 0 360 136"
      className="figure-drawing turning"
      role="img"
      aria-label="A card is turned by lifting its top edge and bringing it down. Its marked end stays west."
    >
      {cards.map((x) => (
        <g key={x}>{ends(x)}</g>
      ))}
      <svg x={cards[0]} y={top} width={w} height={h} viewBox="0 0 88 63" aria-hidden="true">
        <PlainBack />
      </svg>
      {arrow(cards[0]! + w / 2)}
      <path
        className="rule-card"
        d={`M${cards[1]! + 3},${top + h - 4}L${cards[1]! - 4},${top + h - 34}H${cards[1]! + w + 4}L${cards[1]! + w - 3},${top + h - 4}Z`}
      />
      <path className="turning-edge" d={`M${cards[1]! + 3},${top + h - 4}H${cards[1]! + w - 3}`} />
      <path className="turn-arrow" d={`M${middle},${top + h - 46}v26m9,-9l-9,9.500l-9,-9.500`} />
      <svg x={cards[2]} y={top} width={w} height={h} viewBox="0 0 88 63" aria-hidden="true">
        <CurrentFace strength={3} side="W" print />
      </svg>
      <text x={cards[0]! + w / 2} y={top + h + 16} textAnchor="middle">
        <tspan x={cards[0]! + w / 2}>Face down.</tspan>
        <tspan x={cards[0]! + w / 2} dy={13}>
          Lift the top edge
        </tspan>
      </text>
      <text x={middle} y={top + h + 16} textAnchor="middle">
        <tspan x={middle}>Bring it down</tspan>
        <tspan x={middle} dy={13}>
          towards you
        </tspan>
      </text>
      <text x={cards[2]! + w / 2} y={top + h + 16} textAnchor="middle">
        <tspan x={cards[2]! + w / 2}>The marked end</tspan>
        <tspan x={cards[2]! + w / 2} dy={13}>
          is still west
        </tspan>
      </text>
    </svg>
  );
}

/** Part of the board around one turn of the river. */
function junction(tier: number, above: number) {
  const g = boardGeometry(SHEET.width, SHEET.height);
  const west = plateAt(g, tier, above);
  const x = west.x + g.dx / 2;
  const top = tier === 1 ? 0 : plateAt(g, tier - 1, above).top - g.dy * 0.1;
  const bottom = west.top + west.height + g.dy * 0.42;
  return { x: x - g.dx * 1.1, y: top, width: g.dx * 2.2, height: bottom - top };
}

const leveesOf = (s: PublicState): BoardProps['leveeStrengths'] =>
  Object.fromEntries(s.board.flatMap((d, i) => (d.levee === null ? [] : [[i, leveeStrength(s, d.levee)]])));

/** Both sides of one turn: what pushed, how hard, and the totals. */
function Totals({ west, east, won, lines }: { west: number; east: number; won: 'W' | 'E'; lines: { west: string[]; east: string[] } }) {
  const side = (name: string, total: number, parts: string[], wins: boolean) => (
    <div className={wins ? 'rule-push wins' : 'rule-push'}>
      <span className="rule-push-name">{name}</span> <b>{total}</b>
      <span className="rule-push-parts">{parts.length > 0 ? parts.join(', ') : 'nothing'}</span>
    </div>
  );
  return (
    <div className="rule-totals">
      {side('West', west, lines.west, won === 'W')}
      {side('East', east, lines.east, won === 'E')}
    </div>
  );
}

function JunctionFigure({ rules }: { rules: Rules }) {
  const cards = { west: 2, east: 3 };
  const west = cards.west + rules.oldBedStrength;
  const east = cards.east + rules.leveeStrength;
  const { side } = decideTier(west, east, 'W', 'E');
  const districts = emptyDelta();
  districts[findDistrict('Lantern Bar')]!.levee = 0;
  districts[findDistrict('Lantern Bar')]!.pieces.push({ owner: 0, kind: 'steading' });
  const above = position('Tern Market');
  return (
    <div className="figure-pair">
      <Board
        {...SHEET}
        crop={junction(3, above)}
        districts={districts}
        houses={['suvan']}
        slots={3}
        leveeStrengths={{ [findDistrict('Lantern Bar')]: rules.leveeStrength }}
        course={[position('Bellwether'), above, side === 'W' ? above : above + 1]}
        oldBed={['Bellwether', 'Tern Market', 'Lantern Bar', 'Netmakers', 'Broken Quay'].map(position)}
        label={`The river turns ${side === 'W' ? 'west' : 'east'} from Tern Market.`}
      />
      <Totals
        west={west}
        east={east}
        won={side}
        lines={{
          west: [`card ${cards.west}`, `old bed ${rules.oldBedStrength}`],
          east: [`card ${cards.east}`, `levee ${rules.leveeStrength}`],
        }}
      />
    </div>
  );
}

function HarvestFigure({ rules }: { rules: Rules }) {
  const { state, gains, lines } = useMemo(() => {
    const houses: HouseId[] = ['ishel', 'kesh', 'tiska', 'yalde'];
    const s = createGame(
      { players: houses.map((house) => ({ name: HOUSES[house].name, house })), rules, firstPlayer: 0 },
      'harvest figure',
    );
    const at = (name: string) => s.board[findDistrict(name)]!;
    at('Old Ropewalk').pieces.push({ owner: 3, kind: 'steading' });
    at('Lantern Bar').pieces.push({ owner: 0, kind: 'steading' });
    at('Lantern Bar').silt = 1;
    at('Marl Cross').pieces.push({ owner: 1, kind: 'stilthouse' }, { owner: 2, kind: 'steading' });
    at('Marl Cross').silt = 1;
    at('Heron Stair').pieces.push({ owner: 3, kind: 'stilthouse' });
    const [west, wet, east] = [findDistrict('Lantern Bar'), findDistrict('Marl Cross'), findDistrict('Heron Stair')];
    const stilts = stilthouseFlood(s, 1, wet).points;
    const lost = lostSteadingPoints(s, 2);
    const marks: Gain[] = [
      { key: 'west', district: west, text: `+${besideGrain(s, west)}`, kind: 'grain' },
      { key: 'wet', district: wet, text: `+${stilts}`, kind: 'points' },
      { key: 'lost', district: wet, text: `+${lost}`, kind: 'lost' },
      { key: 'east', district: east, text: `+${besideGrain(s, east)}`, kind: 'grain' },
    ];
    return {
      state: s,
      gains: marks,
      lines: [
        ['Old Ropewalk', 'Dry. Nothing happens.'],
        ['Lantern Bar', `Beside, with silt 1. The steading earns ${besideGrain(s, west)} grain.`],
        ['Marl Cross', `Under, with silt 1. The stilthouse scores ${stilts}. The steading is lost and scores ${lost}.`],
        ['Heron Stair', `Beside, with no silt. The stilthouse earns ${besideGrain(s, east)} grain.`],
      ] as const,
    };
  }, [rules]);
  const g = boardGeometry(SHEET.width, SHEET.height);
  const [first, last] = [plateAt(g, 3, 0), plateAt(g, 3, 3)];
  return (
    <div>
      <Board
        {...SHEET}
        crop={{ x: first.left - 14, y: first.top - g.dy * 0.34, width: last.left + last.width - first.left + 28, height: g.dy * 1.28 }}
        districts={state.board}
        houses={state.players.map((p) => p.house)}
        slots={3}
        course={['Bellwether', 'Tern Market', 'Marl Cross', 'The Shallows', 'Amber Mouth'].map(position)}
        oldBed={null}
        gains={gains}
        harvest
        label="Four districts of tier III after the river has run through Marl Cross."
      />
      <dl className="rule-harvest">
        {lines.map(([name, words]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{words}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function outcome(reveal: TierReveal, names: string[]): string {
  const who = (seats: number[]) => listOf(seats.map((seat) => names[seat]!));
  const parts: string[] = [];
  if (reveal.spent.length > 0)
    parts.push(`${who(reveal.spent)} ${reveal.spent.length === 1 ? 'discards that card' : 'discard those cards'}.`);
  if (reveal.kept.length > 0) parts.push(`${who(reveal.kept)} ${reveal.kept.length === 1 ? 'keeps the card' : 'keep their cards'}.`);
  if (parts.length === 0) parts.push('No cards were played, and the levee stays.');
  return parts.join(' ');
}

function ExampleFigure({ rules }: { rules: Rules }) {
  const { names, before, after } = useMemo(() => playExample(rules), [rules]);
  const telling: Telling = { names, rules };
  const houses = before.players.map((p) => p.house);
  const board = { districts: before.board, houses, slots: 3, leveeStrengths: leveesOf(before), oldBed: before.oldBed };
  const people = EXAMPLE.players.map((p) => `${p.name} plays ${HOUSES[p.house].name}`);
  const levees = EXAMPLE.levees.map((l) => `${l.player} has a levee in ${l.district}`);
  const suvan = EXAMPLE.players.find((p) => p.house === 'suvan')!.name;
  const joel = EXAMPLE.players.find((p) => p.house === 'varrun')!.name;
  const siltThen = Math.min(rules.maxSilt, 1 + siltAdded(after, 1));
  return (
    <div className="example">
      <p>
        {listOf(people)}. {listOf(levees)}. The wind is {EXAMPLE.omen.endsWith('E') ? 'east' : 'west'}. The pale line is the old bed:{' '}
        {listOf(EXAMPLE.oldBed)}.
      </p>
      {after.reveals.map((reveal, i) => {
        const above = i === 0 ? 0 : after.course[i - 1]!;
        return (
          <section key={reveal.tier} className="example-tier">
            <Board
              {...SHEET}
              {...board}
              crop={junction(reveal.tier, above)}
              course={after.course.slice(0, reveal.tier)}
              label={`Tier ${TIER_NUMERALS[i]}: the river runs to ${districtName(reveal.side === 'W' ? reveal.west.district : reveal.east.district)}.`}
            />
            <div>
              <h4>Tier {TIER_NUMERALS[i]}</h4>
              <Totals
                west={reveal.west.total}
                east={reveal.east.total}
                won={reveal.side}
                lines={{ west: pushLines(reveal.west, telling), east: pushLines(reveal.east, telling) }}
              />
              <p>
                {describeReason(reveal)} {outcome(reveal, names)}
              </p>
            </div>
          </section>
        );
      })}
      <section className="example-tier whole">
        <Board {...SHEET} {...board} course={after.course} harvest label="The whole course, with the districts beside the river marked." />
        <div>
          <h4>The Harvest</h4>
          <p>The river ran through {listOf(after.course.map((p, i) => districtName(plateDistrict(i + 1, p))))}.</p>
          <p>Beside it are {listOf(besideDistricts(after).map(districtName))}. Pieces there earn grain.</p>
          <p>
            If {suvan} had a steading in {EXAMPLE.result[TIER_COUNT - 1]!.to} with no levee, it would be lost. {suvan} plays Suvan, so it
            would score {rules.suvanLostSteadingPoints}.
          </p>
          <p>
            If {joel} had a stilthouse in {EXAMPLE.result[0]!.to}, with silt 1 already there, it would score {rules.stilthousePoints + 1}.
            Then the silt there would become {siltThen}.
          </p>
        </div>
      </section>
    </div>
  );
}

const plateDistrict = (tier: number, at: number) => plateAt(boardGeometry(SHEET.width, SHEET.height), tier, at).district;

export function RuleFigure({ figure, rules }: { figure: FigureId; rules: Rules }) {
  switch (figure) {
    case 'delta':
      return (
        <div className="delta-figure">
          <DeltaFigure />
          <DistrictFigure />
        </div>
      );
    case 'pieces':
      return <PiecesFigure />;
    case 'turning':
      return <HowToTurn />;
    case 'junction':
      return <JunctionFigure rules={rules} />;
    case 'harvest':
      return <HarvestFigure rules={rules} />;
    case 'example':
      return <ExampleFigure rules={rules} />;
  }
}

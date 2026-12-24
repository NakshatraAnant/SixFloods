import {
  ACTION_LIST,
  finalScoring,
  floodSteps,
  HOUSE_LIST,
  type House,
  LARGE_GRAIN_TOKEN,
  number,
  OMEN_CARDS,
  OMENS,
  type OmenId,
  ONE_SENTENCE,
  PRODUCT_NAME,
  type Rules,
  siltSentence,
  TIER_NUMERALS,
} from '@game/data';
import { CARD_LONG, CARD_SHORT, HouseMark, HowToTurn } from '@game/ui';
import type { ReactNode } from 'react';
import { CurrentFront, WindArt } from '../cards.tsx';
import { PrintBoard } from '../PrintBoard.tsx';
import { FlatPiece } from '../pieces.tsx';
import { CropMarks, cuts, Overlay, Ruler, Sheet } from '../sheet.tsx';
import { BoardTile, TilePlan, tiling } from '../tiles.tsx';

/** Small cards, three across. The shape matches a full-size Current card. */
const SMALL = { width: 62, height: (62 * CARD_SHORT) / CARD_LONG };
const LEFT = (210 - 3 * SMALL.width) / 2;
const TOP = 10;

const BOARD = tiling(2, 2, 10);
/** Sheets before the Houses begin. */
const COMMON = 4 + BOARD.columns * BOARD.rows;

function StartHere({ rules }: { rules: Rules }) {
  const firstHouse = COMMON + 1;
  const last = COMMON + 2 * HOUSE_LIST.length;
  return (
    <Sheet className="mono page-text" foot={`Sheet 1 of ${last}`}>
      <h1>{PRODUCT_NAME}: first-table kit</h1>
      <p className="lead">
        Everything you need to play First Flood, the learning game, with {rules.minPlayers} to {rules.maxPlayers} people. Black ink is
        enough, and nothing is printed on both sides.
      </p>
      <h2>1. Print</h2>
      <p>
        Use A4 paper at 100 percent, one side only. Print sheets 1 to {COMMON} once. Then print the two sheets of one House for each player.
        Thick paper is best. On ordinary paper, check that a card cannot be read through its back.
      </p>
      <div className="two-up">
        <table>
          <thead>
            <tr>
              <th>Sheet</th>
              <th>What it is</th>
              <th>Cut it up?</th>
            </tr>
          </thead>
          <tbody>
            <Row sheet="1" what="This page" cut="No" />
            <Row sheet="2" what="The rules of First Flood" cut="No" />
            <Row sheet={`3 to ${COMMON - 2}`} what="The board" cut="Join them" />
            <Row sheet={String(COMMON - 1)} what={`${OMEN_CARDS.length} omen cards`} cut="Yes" />
            <Row sheet={String(COMMON)} what="Grain, levees, river strips" cut="Yes" />
          </tbody>
        </table>
        <table>
          <thead>
            <tr>
              <th>Sheets</th>
              <th>House</th>
            </tr>
          </thead>
          <tbody>
            {HOUSE_LIST.map((h, i) => (
              <tr key={h.id}>
                <td>
                  {firstHouse + 2 * i} and {firstHouse + 2 * i + 1}
                </td>
                <td>{h.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>2. Cut and join</h2>
      <div className="with-plan">
        <div>
          <p>
            <b>The board.</b> Lay out sheets 3 to {COMMON - 2} as in the plan. Cut along the dashed lines. Lay each sheet over its neighbour
            so that the diamonds meet, and tape them down.
          </p>
          <p>
            <b>Each player’s first sheet.</b> Cut it into {rules.currentDeck.length} cards, {rules.steadingSupply} steadings,{' '}
            {rules.stilthouseSupply} stilthouses and a score marker. The second sheet is that player’s House mat: keep it whole.
          </p>
        </div>
        <TilePlan t={BOARD} width={52} />
      </div>
      <h2>3. Set up</h2>
      <ol>
        <li>
          Give each player a House: its cards, pieces and mat. Everyone takes {rules.startingGrainWithoutPowers} grain and puts a score
          marker on 0.
        </li>
        <li>Shuffle your own cards and draw {rules.startingHand}.</li>
        <li>Shuffle the omens and put {rules.firstFloodFloods} face down on the board. Put a coin on flood 1.</li>
        <li>Choose a first player at random. They take the First Voice marker.</li>
        <li>
          In turn order, everyone places one steading for free. Then, in reverse order, everyone places{' '}
          {rules.openingSteadings === 2 ? 'a second' : 'another'}. One piece each in a district, and no more than {rules.slots} pieces (
          {rules.slotsLargeTable} with {rules.largeTableFrom} or {rules.maxPlayers} players).
        </li>
      </ol>
      <p>
        Keep a pencil by the board. When the river leaves silt, fill in a circle. Silt never goes down, so nothing has to be rubbed out
        until the next game. Now turn to sheet 2.
      </p>
      <Overlay>
        <CropMarks xs={[10, 200]} ys={[10, 287]} />
        <Ruler x={16} y={272} />
      </Overlay>
    </Sheet>
  );
}

function Row({ sheet, what, cut }: { sheet: string; what: string; cut: string }) {
  return (
    <tr>
      <td>{sheet}</td>
      <td>{what}</td>
      <td>{cut}</td>
    </tr>
  );
}

function Step({ n, name, children }: { n: number; name: string; children: ReactNode }) {
  return (
    <section className="step">
      <span className="step-number">{n}</span>
      <div>
        <h3>{name}</h3>
        {children}
      </div>
    </section>
  );
}

/** First Flood on one page. */
export function FirstFloodSheet({ rules: r }: { rules: Rules }) {
  const [omen, works, parley, commit, river, harvest] = floodSteps(r).map((s) => s.name);
  return (
    <Sheet className="mono page-text first-flood" foot={`${PRODUCT_NAME}, First Flood. Rules version ${r.version}`}>
      <h1>First Flood</h1>
      <p className="lead">
        {ONE_SENTENCE} Play {number(r.firstFloodFloods)} floods. The most points wins.
      </p>
      <Step n={1} name={omen!}>
        <p>
          Turn over an omen. It names the wind, and may change this flood. Everyone takes {r.incomeGrain} grain. From flood{' '}
          {r.reliefFromFlood}, if at least half the players are ahead of you, take {r.reliefGrain} more. Everyone draws {r.drawPerFlood}{' '}
          cards. Then the player with the fewest points takes First Voice.
        </p>
      </Step>
      <Step n={2} name={works!}>
        <p>
          From First Voice clockwise, everyone takes one action. Then go round again. With {r.largeTableFrom} or {r.maxPlayers} players, go
          round once only.
        </p>
        <table>
          <tbody>
            {ACTION_LIST.filter((a) => a.id !== 'commission').map((a) => (
              <tr key={a.id}>
                <th scope="row">{a.name}</th>
                <td>{a.cost(r)}</td>
                <td>{a.text(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Step>
      <Step n={3} name={parley!}>
        <p>
          Talk for up to {number(r.parleySeconds / 60)} minutes. Give or trade grain if you like. Do not show anyone a card. Nothing you say
          is binding.
        </p>
      </Step>
      <Step n={4} name={commit!}>
        <p>
          In secret, lay up to one card face down in each tier of your mat. The marked end leads: point it west or east. The number is how
          hard it pushes.
        </p>
      </Step>
      <Step n={5} name={river!}>
        <div className="with-figure">
          <div>
            <p>From tier I to tier V, one at a time:</p>
            <ol>
              <li>Everyone turns over their card for this tier, the way the picture shows.</li>
              <li>Add up west. Add up east.</li>
              <li>
                <b>Old bed.</b> If the river stands where it stood last flood, one tier up, add {r.oldBedStrength} to the way it went last
                time.
              </li>
              <li>
                <b>Levees.</b> A levee adds {r.leveeStrength} against its own district.
              </li>
              <li>The higher total turns the river. If it is level, follow the old bed. If there is none here, follow the wind.</li>
              <li>Cards that pushed the winning way are discarded. All the others go back to their owners’ hands.</li>
            </ol>
          </div>
          <HowToTurn />
        </div>
      </Step>
      <Step n={6} name={harvest!}>
        <ul>
          <li>
            <b>Beside the river,</b> in the next district west or east: take {r.besideGrain} grain, plus the silt, for each of your pieces.
          </li>
          <li>
            <b>Under the river:</b> a stilthouse scores {r.stilthousePoints}, plus the silt. A steading is lost and scores{' '}
            {r.lostSteadingPoints}. If there is a levee, take the levee away instead, and every steading there is safe.
          </li>
          <li>
            <b>Silt.</b> Then add {siltSentence(r)}. Never more than {r.maxSilt}.
          </li>
          <li>Discard down to {r.handLimit} cards. This course is now the old bed: lay the old bed strips along it.</li>
        </ul>
      </Step>
      <section className="ending">
        <h3>After flood {r.firstFloodFloods}</h3>
        <p>
          {finalScoring(r)
            .filter((row) => !row.full)
            .map((row) => `${row.what} scores ${row.points}.`)
            .join(' ')}
        </p>
      </section>
    </Sheet>
  );
}

function OmenSheet({ rules }: { rules: Rules }) {
  return (
    <Sheet className="mono" foot={`Omens. Cut out all ${OMEN_CARDS.length} cards.`}>
      {OMEN_CARDS.map((id, i) => (
        <SmallCell key={`${id}-${i}`} i={i}>
          <SmallOmen id={id} rules={rules} />
        </SmallCell>
      ))}
      <SmallGrid rows={6} />
    </Sheet>
  );
}

function SmallCell({ i, children }: { i: number; children: ReactNode }) {
  return (
    <div
      className="small-cell"
      data-box="card"
      data-safe="1.5"
      style={{
        left: `${LEFT + (i % 3) * SMALL.width}mm`,
        top: `${TOP + Math.floor(i / 3) * SMALL.height}mm`,
        width: `${SMALL.width}mm`,
        height: `${SMALL.height}mm`,
      }}
    >
      {children}
    </div>
  );
}

function SmallGrid({ rows, extra }: { rows: number; extra?: ReactNode }) {
  const xs = cuts(LEFT, SMALL.width, 3);
  const ys = cuts(TOP, SMALL.height, rows);
  return (
    <Overlay>
      <path className="hair" d={[...xs.map((x) => `M${x},${ys[0]}V${ys[rows]}`), ...ys.map((y) => `M${xs[0]},${y}H${xs[3]}`)].join('')} />
      <CropMarks xs={xs} ys={ys} />
      {extra}
    </Overlay>
  );
}

function SmallOmen({ id, rules }: { id: OmenId; rules: Rules }) {
  const omen = OMENS[id];
  return (
    <div className="small-omen">
      <WindArt wind={omen.wind} size={15} colour="#000" />
      <div>
        <h3>{omen.name}</h3>
        <p>
          <b>{omen.wind === 'W' ? 'Wind west.' : 'Wind east.'}</b> {omen.text(rules)}
        </p>
      </div>
    </div>
  );
}

function TokenSheet({ rules }: { rules: Rules }) {
  const s = BOARD.scale;
  const river = { width: 88 * s, height: 11 * s };
  const levee = { width: 44, height: 9 };
  const grain = 15;
  const x0 = 10;
  let y = 14;
  const parts: ReactNode[] = [];
  const title = (words: string) => {
    parts.push(
      <text key={words} x={x0} y={y} className="token-title">
        {words}
      </text>,
    );
    y += 2.5;
  };
  const block = (
    columns: number,
    rows: number,
    w: number,
    h: number,
    left: number,
    cell: (i: number, x: number, y: number) => ReactNode,
  ) => {
    for (let i = 0; i < columns * rows; i++) parts.push(cell(i, left + (i % columns) * w, y + Math.floor(i / columns) * h));
  };

  title('River strips (dark) and old bed strips (light): five of each');
  block(2, 5, river.width + 6, river.height + 2, x0, (i, x, top) => (
    <RiverStrip key={`river-${i}`} x={x} y={top} {...river} old={i % 2 === 1} mono />
  ));
  y += 5 * (river.height + 2) + 6;
  title(`Levees. The ones marked V push ${rules.varrunLeveeStrength} and are for Varrun, if you play with House powers.`);
  block(4, 7, levee.width + 2, levee.height, x0, (i, x, top) => (
    <LeveeToken key={`levee-${i}`} x={x} y={top} {...levee} varrun={i >= 20} rules={rules} mono />
  ));
  y += 7 * levee.height + 8;
  title(`Grain: ones, and ${number(LARGE_GRAIN_TOKEN)}s`);
  block(12, 6, grain, grain, x0, (i, x, top) => <GrainToken key={`one-${i}`} x={x} y={top} size={grain} value={1} mono />);
  y += 6 * grain;
  block(12, 2, grain, grain, x0, (i, x, top) => <GrainToken key={`five-${i}`} x={x} y={top} size={grain} value={LARGE_GRAIN_TOKEN} mono />);
  y += 2 * grain + 4;
  parts.push(
    <g key="voice" transform={`translate(${x0} ${y})`}>
      <rect width={45} height={15} fill="#fff" className="cut-line" />
      <text x={22.5} y={7.8} fontSize={5.2} className="serif" textAnchor="middle" dominantBaseline="central">
        First Voice
      </text>
    </g>,
  );
  return (
    <Sheet className="mono" foot="Tokens. Cut along the lines. If you run out of grain or levees, use anything small.">
      <Overlay>{parts}</Overlay>
    </Sheet>
  );
}

/** A strip that lies in the channel of a flooded district. */
export function RiverStrip({
  x,
  y,
  width,
  height,
  old,
  mono = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  old: boolean;
  mono?: boolean;
}) {
  const line = mono ? '#000' : '#1f6aa5';
  const fill = old ? (mono ? '#fff' : '#cfe5f4') : line;
  const wave = `q${width / 32},${-height * 0.22} ${width / 16},0t${width / 16},0`.repeat(8);
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} className="cut-line" />
      <path
        d={`M${x},${y + height * 0.36}${wave}M${x},${y + height * 0.68}${wave}`}
        fill="none"
        stroke={old ? line : '#fff'}
        strokeWidth={old ? 0.3 : 0.5}
      />
      {old && (
        <>
          <rect x={x + width / 2 - 9} y={y + 0.3} width={18} height={height - 0.6} fill={fill} />
          <text x={x + width / 2} y={y + height / 2 + 0.1} fontSize={3.4} textAnchor="middle" dominantBaseline="central">
            old bed
          </text>
        </>
      )}
    </g>
  );
}

export function LeveeToken({
  x,
  y,
  width,
  height,
  varrun,
  rules,
  mono = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  varrun: boolean;
  rules: Rules;
  mono?: boolean;
}) {
  const teeth = Array.from({ length: 11 }, (_, i) => `M${x + 11 + i * ((width - 13) / 10)},${y + height * 0.36}v${height * 0.34}`).join('');
  const tab = varrun && !mono ? '#1f6aa5' : '#000';
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill="#fff" className="cut-line" />
      <path d={`M${x + 9},${y + height * 0.36}h${width - 9}${teeth}`} stroke="#000" strokeWidth={0.9} fill="none" />
      <rect x={x} y={y} width={9} height={height} fill={varrun ? tab : '#fff'} stroke="#000" strokeWidth={0.3} />
      <text
        x={x + 4.5}
        y={y + height / 2 + 0.1}
        fontSize={5.4}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
        fill={varrun ? '#fff' : '#000'}
      >
        {varrun ? `V${rules.varrunLeveeStrength}` : rules.leveeStrength}
      </text>
    </g>
  );
}

export function GrainToken({ x, y, size, value, mono = false }: { x: number; y: number; size: number; value: number; mono?: boolean }) {
  const many = value > 1;
  const s = size / 24;
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} fill={mono ? '#fff' : many ? '#ecd18a' : '#faf1d9'} className="cut-line" />
      <g
        transform={`translate(${x + size * 0.02} ${y + size * 0.08}) scale(${s * 0.78})`}
        fill={mono ? '#fff' : '#c99312'}
        stroke="#17212b"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M9 23V9" fill="none" />
        <path d="M9 9c-2.600-1-2.600-4.500 0-7c2.600 2.500 2.600 6 0 7Z" />
        <path d="M9 15c-3.800.4-5.600-1.900-5.700-5c3.300 0 5.500 1.600 5.700 5Z" />
        <path d="M9 15c3.800.4 5.600-1.900 5.700-5c-3.300 0-5.500 1.600-5.700 5Z" />
      </g>
      <text
        x={x + size * 0.72}
        y={y + size * 0.52}
        fontSize={size * (many ? 0.62 : 0.5)}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {value}
      </text>
    </g>
  );
}

/** One player's cards and pieces. The pieces fit the slots of the four-sheet board. */
function CutSheet({ house, rules, number: n, of }: { house: House; rules: Rules; number: number; of: number }) {
  const deck = rules.currentDeck;
  const size = 13;
  const y = TOP + 5 * SMALL.height + 9;
  const pieces = [
    ...Array<'steading'>(rules.steadingSupply).fill('steading'),
    ...Array<'stilthouse'>(rules.stilthouseSupply).fill('stilthouse'),
  ];
  const at = (i: number) => ({ x: LEFT + i * size, y });
  const marker = at(pieces.length);
  return (
    <Sheet className="mono" foot={`Sheet ${n} of ${of}. ${house.name}: cut this one up.`}>
      {deck.map((strength, i) => (
        <SmallCell key={i} i={i}>
          <svg className="fill" viewBox={`0 0 ${CARD_LONG} ${CARD_SHORT}`} aria-hidden="true">
            <CurrentFront strength={strength} house={house.id} foot={`${house.name}, Current card ${i + 1} of ${deck.length}`} mono />
          </svg>
        </SmallCell>
      ))}
      <SmallCell i={deck.length}>
        <div className="house-label">
          <HouseMark house={house.id} size="14mm" colour="#000" />
          <div>
            <h3>{house.name}</h3>
            <p>
              {deck.length} cards, {rules.steadingSupply} steadings, {rules.stilthouseSupply} stilthouses and a score marker.
            </p>
          </div>
        </div>
      </SmallCell>
      <SmallGrid
        rows={5}
        extra={
          <>
            {pieces.map((kind, i) => (
              <FlatPiece key={i} house={house.id} kind={kind} {...at(i)} size={size} />
            ))}
            <g transform={`translate(${marker.x} ${marker.y})`}>
              <rect width={size} height={size} fill="#fff" className="cut-line" />
              <path
                d={house.mark}
                transform={`translate(${size * 0.24} ${size * 0.06}) scale(${(size * 0.52) / 40})`}
                fill="none"
                stroke="#000"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text x={size / 2} y={size * 0.8} fontSize={3.4} textAnchor="middle">
                score
              </text>
            </g>
          </>
        }
      />
    </Sheet>
  );
}

function Mat({ house, rules, number: n, of }: { house: House; rules: Rules; number: number; of: number }) {
  const pitch = SMALL.height + 5.4;
  const top = 33;
  return (
    <Sheet className="mono mat" foot={`Sheet ${n} of ${of}. ${house.name}: keep this one whole.`}>
      <header className="mat-head">
        <HouseMark house={house.id} size="17mm" colour="#000" />
        <div>
          <h1>{house.name}</h1>
          <p>{house.title}</p>
        </div>
      </header>
      {TIER_NUMERALS.map((numeral, i) => (
        <div key={numeral} className="mat-row" style={{ top: `${top + i * pitch}mm` }}>
          <p>
            <span>West</span>
            <b>Tier {numeral}</b>
            <span>East</span>
          </p>
          <div className="mat-slot" style={{ width: `${SMALL.width}mm`, height: `${SMALL.height}mm` }} />
        </div>
      ))}
      <div className="mat-side">
        <h2>Each flood</h2>
        <ol>
          {floodSteps(rules, false).map((s) => (
            <li key={s.id}>
              <b>{s.name}.</b> {s.line}
            </li>
          ))}
        </ol>
        <h2>What you can do in Works</h2>
        <table>
          <tbody>
            {ACTION_LIST.filter((a) => a.id !== 'commission').map((a) => (
              <tr key={a.id}>
                <th scope="row">{a.name}</th>
                <td>{a.id === 'settle' ? a.tiny(rules) : a.cost(rules)}</td>
                <td>{a.short(rules)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2>Turning a card</h2>
        <HowToTurn />
        <h2>When the river has run</h2>
        <ul>
          <li>
            <b>Beside it:</b> {rules.besideGrain} grain, plus the silt, for each of your pieces.
          </li>
          <li>
            <b>Under it:</b> a stilthouse scores {rules.stilthousePoints}, plus the silt. A steading is lost and scores{' '}
            {rules.lostSteadingPoints}, unless a levee saves it.
          </li>
          <li>Keep {rules.handLimit} cards at most.</li>
        </ul>
        <h2>After the last flood</h2>
        <p>
          {finalScoring(rules)
            .filter((row) => !row.full)
            .map((row) => `${row.what}: ${row.points}.`)
            .join(' ')}
        </p>
        <h2>Your House power</h2>
        <p>{house.power(rules)}</p>
        <p className="small">
          Leave this out in your first game. With powers, start with {rules.startingGrain[house.id]} grain.
          {house.id === 'maroun' ? ' It does nothing in First Flood, which has no prophecies.' : ''}
        </p>
      </div>
    </Sheet>
  );
}

export function firstTableKit(rules: Rules): ReactNode {
  const board = <PrintBoard mono rules={rules} firstFlood />;
  const of = COMMON + 2 * HOUSE_LIST.length;
  return (
    <>
      <StartHere rules={rules} />
      <FirstFloodSheet rules={rules} />
      {Array.from({ length: BOARD.columns * BOARD.rows }, (_, i) => (
        <BoardTile
          key={i}
          t={BOARD}
          column={i % BOARD.columns}
          row={Math.floor(i / BOARD.columns)}
          board={board}
          name={`Board (sheet ${i + 3} of the kit)`}
        />
      ))}
      <OmenSheet rules={rules} />
      <TokenSheet rules={rules} />
      {HOUSE_LIST.flatMap((house, i) => [
        <CutSheet key={`${house.id}-cut`} house={house} rules={rules} number={COMMON + 2 * i + 1} of={of} />,
        <Mat key={`${house.id}-mat`} house={house} rules={rules} number={COMMON + 2 * i + 2} of={of} />,
      ])}
    </>
  );
}

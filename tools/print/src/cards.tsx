import {
  ACTION_LIST,
  COLOURS,
  cardCounts,
  finalScoring,
  floodSteps,
  GUILD,
  type GuildId,
  guildCards,
  HOUSE_LIST,
  HOUSES,
  type HouseId,
  MARK_BOX,
  OMEN_CARDS,
  OMENS,
  type OmenId,
  type ProphecyId,
  prophecy,
  prophecyCards,
  type Rules,
  type Side,
} from '@game/data';
import { backWaves, CARD_LONG, CARD_SHORT, GrainIcon, MouthMap, onHouse, Waves } from '@game/ui';
import type { ReactNode } from 'react';
import { CropMarks, cuts, Overlay, Sheet } from './sheet.tsx';

/** Three across and three down, centred on A4. */
export const GRID = { columns: 3, rows: 3, left: (210 - 3 * CARD_SHORT) / 2, top: (297 - 3 * CARD_LONG) / 2 };
const PER_SHEET = GRID.columns * GRID.rows;

export interface PrintedCard {
  key: string;
  front: ReactNode;
  back: ReactNode;
}

// ---------------------------------------------------------------- Current cards

interface CurrentProps {
  strength: number;
  /** Null for a Spring Tide card, which belongs to whoever buys it. */
  house: HouseId | null;
  foot: string;
  /** Black lines on white, for the first-table kit. */
  mono?: boolean;
}

/** The front of a Current card, 88 by 63 mm, lying sideways with its marked end to the left. */
export function CurrentFront({ strength, house, foot, mono = false }: CurrentProps) {
  const ink = mono ? '#000' : COLOURS.ink;
  const band = mono ? '#000' : house ? HOUSES[house].colour : COLOURS.deep;
  const onBand = mono || !house ? '#fff' : onHouse(house);
  return (
    <g>
      <rect width={CARD_LONG} height={CARD_SHORT} fill="#fff" />
      <rect width={22} height={CARD_SHORT} fill={band} />
      <path d="M15,18.500L6,31.500L15,44.500" fill="none" stroke={onBand} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
      <text x={11} y={9.7} className="numeral-print" fontSize={11} textAnchor="middle" dominantBaseline="central" fill={onBand}>
        {strength}
      </text>
      <text
        x={11}
        y={CARD_SHORT - 9.7}
        className="numeral-print"
        fontSize={11}
        textAnchor="middle"
        dominantBaseline="central"
        fill={onBand}
        transform={`rotate(180 11 ${CARD_SHORT - 9.7})`}
      >
        {strength}
      </text>
      <text x={37.5} y={31} className="numeral-print" fontSize={36} textAnchor="middle" dominantBaseline="central" fill={ink}>
        {strength}
      </text>
      <Waves strength={strength} x={52} y={31} width={26} gap={7.4} weight={1.7} stroke={mono ? '#000' : COLOURS.river} />
      {house && (
        <path
          d={HOUSES[house].mark}
          transform={`translate(75.500 50.400) scale(${9 / MARK_BOX})`}
          fill="none"
          stroke={mono ? '#000' : HOUSES[house].colour}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <text x={26} y={58.2} fontSize={2.6} fill={ink}>
        {foot}
      </text>
    </g>
  );
}

function Turned({ children }: { children: ReactNode }) {
  return (
    <svg className="fill" viewBox={`0 0 ${CARD_SHORT} ${CARD_LONG}`} aria-hidden="true">
      <g transform={`translate(0 ${CARD_LONG}) rotate(-90)`}>{children}</g>
    </svg>
  );
}

function CurrentBackArt() {
  return (
    <Turned>
      <rect width={CARD_LONG} height={CARD_SHORT} fill="#e4f0f8" />
      <path d={backWaves(0, 0, CARD_LONG, CARD_SHORT)} fill="none" stroke={COLOURS.river} strokeWidth={0.8} />
    </Turned>
  );
}

// ---------------------------------------------------------------- Other decks

function Art({ d, size, colour, weight = 1.5 }: { d: string; size: number; colour: string; weight?: number }) {
  return (
    <svg
      viewBox={`0 0 ${MARK_BOX} ${MARK_BOX}`}
      style={{ width: `${size}mm`, height: `${size}mm` }}
      fill="none"
      stroke={colour}
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function GuildFront({ id, foot, rules }: { id: GuildId; foot: string; rules: Rules }) {
  const card = GUILD[id];
  return (
    <div className="card guild">
      <header>
        <h3>{card.name}</h3>
        <span className="cost">
          {card.cost(rules)}
          <GrainIcon size={17} />
        </span>
      </header>
      <div className="art">
        <Art d={card.mark} size={27} colour={COLOURS.clay} />
      </div>
      <p className="when">{card.when}</p>
      <p className="words">{card.text(rules)}</p>
      <p className="card-foot">{foot}</p>
    </div>
  );
}

const WIND = 'M3,20H35M25,9L36,20L25,31M8,12H20M12,28H20';

function OmenFront({ id, foot, rules }: { id: OmenId; foot: string; rules: Rules }) {
  const omen = OMENS[id];
  return (
    <div className="card omen">
      <h3>{omen.name}</h3>
      <div className={`art wind-${omen.wind}`}>
        <WindArt wind={omen.wind} size={26} colour={COLOURS.plum} />
      </div>
      <p className="when">{omen.wind === 'W' ? 'The wind is west' : 'The wind is east'}</p>
      <p className="words">{omen.text(rules)}</p>
      <p className="card-foot">{foot}</p>
    </div>
  );
}

export function WindArt({ wind, size, colour }: { wind: Side; size: number; colour: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      style={{ width: `${size}mm`, height: `${size}mm` }}
      fill="none"
      stroke={colour}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={WIND} transform={wind === 'W' ? 'translate(40 0) scale(-1 1)' : undefined} />
    </svg>
  );
}

function ProphecyFront({ id, foot, rules }: { id: ProphecyId; foot: string; rules: Rules }) {
  const card = prophecy(id);
  return (
    <div className="card prophecy">
      <h3>{card.name}</h3>
      <div className="art">
        <MouthMap mouths={card.mouths} size="51mm" />
      </div>
      <p className="points">
        <b>{card.points(rules)}</b> points
      </p>
      <p className="words">{card.text(rules)}</p>
      <p className="card-foot">{foot}</p>
    </div>
  );
}

function ReferenceFront({ rules, foot }: { rules: Rules; foot: string }) {
  return (
    <div className="card reference">
      <h3>A flood</h3>
      <ol>
        {floodSteps(rules).map((step) => (
          <li key={step.id}>
            <b>{step.name}.</b> {step.line}
          </li>
        ))}
      </ol>
      <p className="card-foot">{foot}</p>
    </div>
  );
}

function ReferenceBack({ rules }: { rules: Rules }) {
  return (
    <div className="card reference">
      <h3>Works</h3>
      <table>
        <tbody>
          {ACTION_LIST.map((action) => (
            <tr key={action.id}>
              <th scope="row">{action.name}</th>
              <td>{action.id === 'commission' ? 'As printed' : action.id === 'settle' ? action.tiny(rules) : action.cost(rules)}</td>
              <td>{action.brief(rules)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>At the end</h3>
      <table className="scoring">
        <tbody>
          {finalScoring(rules).map((row) => (
            <tr key={row.what}>
              <th scope="row">{row.brief[0]}</th>
              <td>{row.brief[1]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const BACKS = {
  guild: { name: 'Guild', colour: COLOURS.clay, mark: 'M20,5L33,14V34H7V14ZM7,20H33M15,34V26H25V34' },
  omen: {
    name: 'Omen',
    colour: COLOURS.plum,
    mark: 'M4,14H28a5,5 0 1 0 -5,-5M4,21H33a5,5 0 1 1 -5,5M4,28H18a4.500,4.500 0 1 1 -4.500,4.500',
  },
  prophecy: {
    name: 'Prophecy',
    colour: COLOURS.reed,
    mark: 'M3,20Q20,4 37,20Q20,36 3,20ZM20,14a6,6 0 1 0 .01,0ZM20,18.500a1.500,1.500 0 1 0 .01,0Z',
  },
} as const;

function DeckBack({ deck }: { deck: keyof typeof BACKS }) {
  const { name, colour, mark } = BACKS[deck];
  const lines = Array.from({ length: 23 }, (_, i) => `M0,${2 + i * 3.82}H${CARD_SHORT}`).join('');
  return (
    <div className="card back" style={{ color: colour }}>
      <svg className="fill" viewBox={`0 0 ${CARD_SHORT} ${CARD_LONG}`} aria-hidden="true">
        <path d={lines} stroke={colour} strokeWidth={0.35} opacity={0.55} />
        <rect x={9.5} y={22} width={44} height={44} rx={22} fill="#fff" stroke={colour} strokeWidth={0.7} />
      </svg>
      <div className="emblem">
        <Art d={mark} size={18} colour={colour} />
        <span>{name}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Decks

export function currentCards(rules: Rules): PrintedCard[] {
  const size = rules.currentDeck.length;
  const counts = cardCounts(rules);
  const house = HOUSE_LIST.flatMap((h) =>
    rules.currentDeck.map((strength, i) => ({
      key: `${h.id}-${i}`,
      front: (
        <Turned>
          <CurrentFront strength={strength} house={h.id} foot={`${h.name}, Current card ${i + 1} of ${size}`} />
        </Turned>
      ),
      back: <CurrentBackArt />,
    })),
  );
  const tides = Array.from({ length: counts.springTide }, (_, i) => ({
    key: `spring-tide-${i}`,
    front: (
      <Turned>
        <CurrentFront strength={rules.springTideStrength} house={null} foot={`Spring Tide card ${i + 1} of ${counts.springTide}`} />
      </Turned>
    ),
    back: <CurrentBackArt />,
  }));
  return [...house, ...tides];
}

export function guildDeck(rules: Rules): PrintedCard[] {
  const cards = guildCards(rules);
  return cards.map((id, i) => ({
    key: `guild-${i}`,
    front: <GuildFront id={id} rules={rules} foot={`Guild card ${i + 1} of ${cards.length}`} />,
    back: <DeckBack deck="guild" />,
  }));
}

export function omenDeck(rules: Rules): PrintedCard[] {
  return OMEN_CARDS.map((id, i) => ({
    key: `omen-${i}`,
    front: <OmenFront id={id} rules={rules} foot={`Omen card ${i + 1} of ${OMEN_CARDS.length}`} />,
    back: <DeckBack deck="omen" />,
  }));
}

export function prophecyDeck(rules: Rules): PrintedCard[] {
  const cards = prophecyCards(rules);
  return cards.map((id, i) => ({
    key: `prophecy-${i}`,
    front: <ProphecyFront id={id} rules={rules} foot={`Prophecy card ${i + 1} of ${cards.length}`} />,
    back: <DeckBack deck="prophecy" />,
  }));
}

export function referenceCards(rules: Rules): PrintedCard[] {
  const { reference } = cardCounts(rules);
  return Array.from({ length: reference }, (_, i) => ({
    key: `reference-${i}`,
    front: <ReferenceFront rules={rules} foot={`Reference card ${i + 1} of ${reference}`} />,
    back: <ReferenceBack rules={rules} />,
  }));
}

function Cell({ column, row, children }: { column: number; row: number; children: ReactNode }) {
  return (
    <div
      className="cell"
      data-box="card"
      data-safe="2.5"
      style={{ left: `${GRID.left + column * CARD_SHORT}mm`, top: `${GRID.top + row * CARD_LONG}mm` }}
    >
      {children}
    </div>
  );
}

const marks = <CropMarks xs={cuts(GRID.left, CARD_SHORT, GRID.columns)} ys={cuts(GRID.top, CARD_LONG, GRID.rows)} />;

/** Hairlines between cards, on fronts only, so that nothing on a back can give a card away. */
const innerCuts = [
  ...[1, 2].map((i) => `M${GRID.left + i * CARD_SHORT},${GRID.top}v${GRID.rows * CARD_LONG}`),
  ...[1, 2].map((i) => `M${GRID.left},${GRID.top + i * CARD_LONG}h${GRID.columns * CARD_SHORT}`),
].join('');

/** The wave field behind Current cards runs past the edge of the grid, so a sheet that prints out of line shows no white. */
function WaveField() {
  const bleed = { along: CARD_LONG / 12, across: CARD_SHORT / 14 };
  const long = GRID.rows * CARD_LONG + 2 * bleed.along;
  const short = GRID.columns * CARD_SHORT + 2 * bleed.across;
  return (
    <g transform={`translate(${GRID.left - bleed.across} ${GRID.top + GRID.rows * CARD_LONG + bleed.along}) rotate(-90)`}>
      <rect width={long} height={short} fill="#e4f0f8" />
      <path d={backWaves(0, 0, long, short)} fill="none" stroke={COLOURS.river} strokeWidth={0.8} />
    </g>
  );
}

/**
 * Fronts and backs, one after the other. Turned over on its long edge, a sheet's left column lies behind its right
 * one, so each row of backs is printed in reverse.
 */
export function cardSheets(cards: PrintedCard[], name: string, field = false): ReactNode[] {
  const sheets: ReactNode[] = [];
  const total = Math.ceil(cards.length / PER_SHEET);
  for (let s = 0; s < total; s++) {
    const here = cards.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
    const place = (i: number) => ({ column: i % GRID.columns, row: Math.floor(i / GRID.columns) });
    sheets.push(
      <Sheet key={`${name}-${s}-front`} foot={`${name}, sheet ${s + 1} of ${total}, front`}>
        {here.map((card, i) => (
          <Cell key={card.key} {...place(i)}>
            {card.front}
          </Cell>
        ))}
        <Overlay>
          <path className="hair" d={innerCuts} />
          {marks}
        </Overlay>
      </Sheet>,
      <Sheet key={`${name}-${s}-back`} foot={`${name}, sheet ${s + 1} of ${total}, back`}>
        {field ? (
          <Overlay>
            <WaveField />
          </Overlay>
        ) : (
          here.map((card, i) => {
            const { column, row } = place(i);
            return (
              <Cell key={card.key} column={GRID.columns - 1 - column} row={row}>
                {card.back}
              </Cell>
            );
          })
        )}
        <Overlay>{marks}</Overlay>
      </Sheet>,
    );
  }
  return sheets;
}

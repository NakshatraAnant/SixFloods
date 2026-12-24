import { ACTION_LIST, HOUSE_LIST, type House, PRODUCT_NAME, type Rules, TIER_NUMERALS } from '@game/data';
import { CARD_LONG, CARD_SHORT, HouseMark, HowToTurn, onHouse } from '@game/ui';
import type { ReactNode } from 'react';
import { CropMarks, Overlay, Ruler, Sheet } from '../sheet.tsx';

/** The trimmed board, in millimetres on an A4 sheet laid sideways. */
const EDGE = { left: 10, top: 8, width: 277, height: 187 };
const COLUMN = EDGE.width / 3;
const HEAD = 48;
const LABEL = 5.6;
const ROW = LABEL + CARD_SHORT + 0.6;

function place(i: number) {
  return { left: `${EDGE.left + (i % 3) * COLUMN + (COLUMN - CARD_LONG) / 2}mm`, top: `${EDGE.top + HEAD + Math.floor(i / 3) * ROW}mm` };
}

function HouseBoard({ house, rules, first }: { house: House; rules: Rules; first: boolean }) {
  return (
    <Sheet paper="a4-wide" className="house-board">
      <header style={{ left: `${EDGE.left}mm`, top: `${EDGE.top}mm`, width: `${EDGE.width}mm`, height: `${HEAD - 3}mm` }}>
        <div className="house-name" data-box="House name" style={{ background: house.colour, color: onHouse(house.id) }}>
          <HouseMark house={house.id} size="25mm" colour={onHouse(house.id)} />
          <div>
            <h1>{house.name}</h1>
            <p>{house.title}</p>
          </div>
        </div>
        <div className="house-power" data-box="House power">
          <p>{house.power(rules)}</p>
          <p className="start">Start with {rules.startingGrain[house.id]} grain.</p>
        </div>
        <div className="house-turn">
          <HowToTurn />
        </div>
      </header>
      {TIER_NUMERALS.map((numeral, i) => (
        <div key={numeral} className="commit-slot" style={{ ...place(i), width: `${CARD_LONG}mm` }}>
          <p>
            <span>West</span>
            <b>Tier {numeral}</b>
            <span>East</span>
          </p>
          <div style={{ height: `${CARD_SHORT}mm` }}>{numeral}</div>
        </div>
      ))}
      <div
        className="house-actions"
        data-box="actions"
        style={{ ...place(TIER_NUMERALS.length), width: `${CARD_LONG}mm`, height: `${ROW}mm` }}
      >
        <h2>Works</h2>
        <table>
          <tbody>
            {ACTION_LIST.map((action) => (
              <tr key={action.id}>
                <th scope="row">{action.name}</th>
                <td>{action.id === 'settle' ? action.tiny(rules) : action.cost(rules)}</td>
                <td>{action.short(rules)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Hand limit after Harvest: {rules.handLimit} cards. Guild cards: {rules.guildLimit} at most.
        </p>
      </div>
      <Overlay paper="a4-wide">
        <CropMarks xs={[EDGE.left, EDGE.left + EDGE.width]} ys={[EDGE.top, EDGE.top + EDGE.height]} />
        {first && <Ruler x={22} y={198.5} />}
      </Overlay>
      <p className="house-foot">
        {PRODUCT_NAME}, rules version {rules.version}
      </p>
    </Sheet>
  );
}

export function houseBoards(rules: Rules): ReactNode {
  return HOUSE_LIST.map((house, i) => <HouseBoard key={house.id} house={house} rules={rules} first={i === 0} />);
}

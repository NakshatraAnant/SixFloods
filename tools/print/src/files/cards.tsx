import { cardCounts, PRODUCT_NAME, type Rules } from '@game/data';
import type { ReactNode } from 'react';
import { cardSheets, currentCards, guildDeck, omenDeck, prophecyDeck, referenceCards } from '../cards.tsx';
import { CropMarks, Overlay, Ruler, Sheet } from '../sheet.tsx';

const TARGETS = [
  { x: 60, y: 200 },
  { x: 150, y: 200 },
  { x: 60, y: 240 },
  { x: 150, y: 240 },
];

function Targets() {
  return <path className="crop" d={TARGETS.map(({ x, y }) => `M${x - 7},${y}h14M${x},${y - 7}v14`).join('')} />;
}

export function cardsFile(rules: Rules): ReactNode {
  const counts = cardCounts(rules);
  const decks: [string, number][] = [
    ['Current cards', counts.current],
    ['Spring Tide cards', counts.springTide],
    ['Guild cards', counts.guild],
    ['Omen cards', counts.omen],
    ['Prophecy cards', counts.prophecy],
    ['Reference cards', counts.reference],
  ];
  return (
    <>
      <Sheet className="page-text" foot="Page 1, front. Print pages 1 and 2 first, as a test.">
        <h1>{PRODUCT_NAME}: the cards</h1>
        <p className="lead">Every card is 63 by 88 mm, which is the size of common card sleeves. Nine fit on a sheet.</p>
        <h2>Print</h2>
        <ol>
          <li>Use thick A4 paper, at 100 percent, on both sides. Choose “flip on long edge”.</li>
          <li>
            Print this sheet first and hold it up to the light. The crosses on the back must meet the crosses below, to within a millimetre
            or two. If they do not, change the two-sided setting and try again.
          </li>
          <li>Then print the rest. Each front is followed by its own back.</li>
        </ol>
        <h2>Cut</h2>
        <p>Cut along the marks at the edges of the sheet. Every cut runs the full length of the page.</p>
        <h2>Count</h2>
        <table className="counts">
          <tbody>
            {decks.map(([name, size]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{size}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Overlay>
          <Targets />
          <CropMarks xs={[10, 200]} ys={[10, 287]} />
          <Ruler x={16} y={262} />
        </Overlay>
      </Sheet>
      <Sheet className="page-text" foot="Page 2, back.">
        <h2>The backs of the Current cards</h2>
        <p>
          All {counts.current + counts.springTide} have the same back, and it looks the same whichever way round it lies. That keeps the
          direction of a card secret, and it hides which one is a Spring Tide. If one back turns out lighter than the others, print that
          sheet again.
        </p>
        <Overlay>
          <Targets />
        </Overlay>
      </Sheet>
      {cardSheets(currentCards(rules), 'Current and Spring Tide cards', true)}
      {cardSheets(guildDeck(rules), 'Guild cards')}
      {cardSheets(omenDeck(rules), 'Omen cards')}
      {cardSheets(prophecyDeck(rules), 'Prophecy cards')}
      {cardSheets(referenceCards(rules), 'Reference cards')}
    </>
  );
}

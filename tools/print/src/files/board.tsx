import { PRODUCT_NAME, type Rules, SCORE_TRACK } from '@game/data';
import type { ReactNode } from 'react';
import { BOARD_SIZE, PrintBoard } from '../PrintBoard.tsx';
import { CropMarks, Overlay, PAPER, Ruler, Sheet } from '../sheet.tsx';
import { BoardTile, TilePlan, tiling } from '../tiles.tsx';

/** Three by three A4 sheets make the board at its full size. */
const FULL = tiling(3, 3, 12);
const SHEETS = FULL.columns * FULL.rows;

/** The same board on a single A3 sheet. */
const A3 = (() => {
  const paper = PAPER['a3-wide'];
  const width = 402;
  const height = (width * BOARD_SIZE.height) / BOARD_SIZE.width;
  return { width, height, left: (paper.width - width) / 2, top: (paper.height - height) / 2 };
})();

export function boardFile(rules: Rules): ReactNode {
  const board = <PrintBoard rules={rules} />;
  return (
    <>
      <Sheet paper="a4-wide" className="page-text">
        <h1>{PRODUCT_NAME}: the board</h1>
        <p className="lead">
          The finished board is {BOARD_SIZE.width} by {BOARD_SIZE.height} mm. It comes twice in this file: spread over {SHEETS} sheets of
          A4, and once on a single sheet of A3.
        </p>
        <div className="with-plan wide-plan">
          <div>
            <h2>On A4</h2>
            <ol>
              <li>Print pages 2 to {SHEETS + 1} at 100 percent, on one side. Thick paper keeps the board flat.</li>
              <li>Lay the sheets out as in the plan.</li>
              <li>Take one row at a time. Leave the left-hand sheet whole. On the next one, cut along the dashed line on its left edge.</li>
              <li>
                Lay the cut edge over the sheet before it, until each half diamond meets its other half. Glue or tape it. Do the same with
                the third sheet.
              </li>
              <li>Join the three rows in the same way: cut the top edge of a row along its dashed line, and lay it over the row above.</li>
              <li>Trim the outside of the board at the crop marks.</li>
            </ol>
            <h2>On A3</h2>
            <p>
              Print page {SHEETS + 2} on A3 paper. It is a little over half the size of the full board. Use the pieces from the first-table
              kit with it, laid close together, because the paper houses are too big.
            </p>
            <h2>The score track</h2>
            <p>The numbers around the edge run from 0 to {SCORE_TRACK - 1}. Fill in or cover a circle for each silt.</p>
          </div>
          <TilePlan t={FULL} width={92} />
        </div>
        <Overlay paper="a4-wide">
          <CropMarks xs={[10, 287]} ys={[10, 200]} />
          <Ruler x={16} y={186} />
        </Overlay>
      </Sheet>
      {Array.from({ length: SHEETS }, (_, i) => (
        <BoardTile key={i} t={FULL} column={i % FULL.columns} row={Math.floor(i / FULL.columns)} board={board} name="Board" />
      ))}
      <Sheet paper="a3-wide">
        <svg
          className="placed"
          style={{ left: `${A3.left}mm`, top: `${A3.top}mm`, width: `${A3.width}mm`, height: `${A3.height}mm` }}
          viewBox={`0 0 ${BOARD_SIZE.width} ${BOARD_SIZE.height}`}
          aria-hidden="true"
        >
          {board}
        </svg>
        <Overlay paper="a3-wide">
          <CropMarks xs={[A3.left, A3.left + A3.width]} ys={[A3.top, A3.top + A3.height]} />
        </Overlay>
      </Sheet>
    </>
  );
}

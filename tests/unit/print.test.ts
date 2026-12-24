import { cardCounts, HOUSE_LIST, RULES, SCORE_TRACK } from '@game/data';
import { describe, expect, it } from 'vitest';
import { currentCards, GRID, guildDeck, omenDeck, prophecyDeck, referenceCards } from '../../tools/print/src/cards.tsx';
import { BOARD_SIZE, trackCell } from '../../tools/print/src/PrintBoard.tsx';
import { tiling } from '../../tools/print/src/tiles.tsx';

describe('the print kit', () => {
  it('deals the right number of cards into every deck', () => {
    const counts = cardCounts(RULES);
    expect(currentCards(RULES)).toHaveLength(counts.current + counts.springTide);
    expect(guildDeck(RULES)).toHaveLength(counts.guild);
    expect(omenDeck(RULES)).toHaveLength(counts.omen);
    expect(prophecyDeck(RULES)).toHaveLength(counts.prophecy);
    expect(referenceCards(RULES)).toHaveLength(HOUSE_LIST.length);
  });

  it('centres the card grid on A4, so that backs fall behind their fronts', () => {
    expect(GRID.left * 2 + 3 * 63).toBe(210);
    expect(GRID.top * 2 + 3 * 88).toBe(297);
  });

  it('spreads the board over nine sheets at its full size', () => {
    expect(BOARD_SIZE).toEqual({ width: 760, height: 510 });
    expect(tiling(3, 3, 12).scale).toBe(1);
  });

  it('runs the score track once round the edge, without a gap or a repeat', () => {
    const cells = Array.from({ length: SCORE_TRACK }, (_, score) => trackCell(score));
    expect(new Set(cells.map((c) => `${c.column},${c.row}`)).size).toBe(SCORE_TRACK);
    cells.forEach((cell, score) => {
      const next = cells[(score + 1) % SCORE_TRACK]!;
      expect(Math.abs(next.column - cell.column) + Math.abs(next.row - cell.row)).toBe(1);
    });
  });
});

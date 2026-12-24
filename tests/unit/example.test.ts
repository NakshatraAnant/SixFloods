import { describe, expect, it } from 'vitest';
import { districtAt, districtName, EXAMPLE, findDistrict } from '@game/data';
import { besideDistricts, describeTotals, explainReveal, type GameState } from '@game/engine';
import { act, advance, build, river, setLevee, setSilt, table } from '../helpers.ts';

const seatOf = (name: string) => EXAMPLE.players.findIndex((p) => p.name === name);
const names = EXAMPLE.players.map((p) => p.name);

function exampleGame(arrange: (s: GameState) => void = () => {}): GameState {
  const s = table({ houses: EXAMPLE.players.map((p) => p.house) });
  for (const levee of EXAMPLE.levees) setLevee(s, levee.district, seatOf(levee.player));
  arrange(s);
  const plans: Record<number, Record<number, `W${number}` | `E${number}`>> = {};
  const sluice: Record<number, number> = {};
  for (const card of EXAMPLE.cards) {
    const seat = seatOf(card.player);
    plans[seat] = { ...plans[seat], [card.tier]: `${card.side}${card.strength}` as const };
    if (card.sluice) sluice[seat] = card.tier;
  }
  return river(s, plans, { flood: EXAMPLE.flood, omen: EXAMPLE.omen, oldBed: EXAMPLE.oldBed, sluice });
}

/** Runs all five tiers. Ben (Yalde) leaves his cards alone. */
function runRiver(s: GameState): GameState {
  let state = advance(s, 2).state;
  expect(state.phase).toBe('turnCard');
  expect(state.turn).toBe(seatOf('Ben'));
  state = act(state, { type: 'skip', seat: seatOf('Ben') }).state;
  return advance(state, 3).state;
}

describe('the worked example', () => {
  it('runs the river as printed, tier by tier', () => {
    const state = runRiver(exampleGame());
    EXAMPLE.result.forEach((expected, i) => {
      const reveal = state.reveals[i]!;
      expect(reveal.west.total, `west in tier ${i + 1}`).toBe(expected.west);
      expect(reveal.east.total, `east in tier ${i + 1}`).toBe(expected.east);
      expect(districtName(districtAt(i + 1, reveal.position))).toBe(expected.to);
      expect(reveal.spent.map((seat) => names[seat]).sort()).toEqual([...expected.spent].sort());
      expect(reveal.kept.map((seat) => names[seat]).sort()).toEqual([...expected.kept].sort());
    });
  });

  it('explains itself in words', () => {
    const state = runRiver(exampleGame());
    const telling = { names, rules: state.rules };
    expect(describeTotals(state.reveals[1]!, telling)).toBe('West 3 (Asha 1, old bed 2) / East 7 (Mira 5 + Sluice 2)');
    expect(describeTotals(state.reveals[2]!, telling)).toBe('West 0 / East 3 (levee in Marl Cross 3)');
    expect(explainReveal(state.reveals[3]!, telling)).toBe(
      'West 3 (Ben 3) / East 3 (Mira 3). A tie, and no old bed here. The east wind takes the river to Long Reed.',
    );
  });

  it('discards the cards that pushed the winning way and returns the others', () => {
    const state = runRiver(exampleGame());
    expect(state.players[seatOf('Mira')]!.discard).toEqual([5, 3]);
    expect(state.players[seatOf('Joel')]!.discard).toEqual([1]);
    expect(state.players[seatOf('Asha')]!.discard).toEqual([2, 4]);
    expect(state.players[seatOf('Ben')]!.discard).toEqual([2]);
    expect(state.secret.hands[seatOf('Mira')]).toContain(2);
    expect(state.secret.hands[seatOf('Joel')]).toContain(4);
  });

  it('keeps the levee in Marl Cross and names the districts beside the river', () => {
    const state = runRiver(exampleGame());
    expect(state.board[findDistrict('Marl Cross')]!.levee).toBe(seatOf('Joel'));
    expect(besideDistricts(state).map(districtName).sort()).toEqual([...EXAMPLE.beside].sort());
  });

  it('scores 3 for an unprotected Suvan steading in Eel Mouth', () => {
    const state = advance(runRiver(exampleGame((s) => build(s, seatOf('Asha'), 'Eel Mouth'))), 2).state;
    expect(state.players[seatOf('Asha')]!.points).toBe(3);
    expect(state.board[findDistrict('Eel Mouth')]!.pieces).toEqual([]);
  });

  it('scores 4 for a stilthouse in Bellwether with silt 1, then the silt becomes 2', () => {
    const before = runRiver(
      exampleGame((s) => {
        build(s, seatOf('Joel'), 'Bellwether', 'stilthouse');
        setSilt(s, 'Bellwether', 1);
      }),
    );
    const state = advance(before, 3).state;
    expect(state.players[seatOf('Joel')]!.points).toBe(4);
    expect(state.board[findDistrict('Bellwether')]!.silt).toBe(2);
  });
});

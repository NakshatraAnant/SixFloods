import { describe, expect, it } from 'vitest';
import { PROPHECY_LIST, prophecyCards, RULES_1_0, SCORE_SOURCES } from '@game/data';
import { score, type GameState } from '@game/engine';
import { advance, build, giveGuild, setSilt, table } from '../helpers.ts';

/** A quiet game about to be scored, with the river's last mouth at the given position. */
function atTheEnd(mouth = 0, arrange: (s: GameState) => void = () => {}): GameState {
  const s = table({ powers: false });
  s.flood = 6;
  s.omen = 'wind-W';
  s.phase = 'scoring';
  s.turn = null;
  s.oldBed = [0, 0, 0, 0, mouth];
  s.players.forEach((p) => {
    p.grain = 0;
  });
  s.secret.prophecies = s.players.map(() => []);
  arrange(s);
  return s;
}

const finish = (s: GameState) => advance(s).state;

describe('scoring at the end', () => {
  it('counts silt once for a steading and twice for a stilthouse', () => {
    const s = finish(
      atTheEnd(0, (g) => {
        build(g, 0, 'Tern Market');
        build(g, 0, 'Clay Pits', 'stilthouse');
        setSilt(g, 'Tern Market', 2);
        setSilt(g, 'Clay Pits', 3);
      }),
    );
    expect(s.players[0]!.sources).toMatchObject({ siltSteadings: 2, siltStilthouses: 6 });
    expect(s.players[0]!.points).toBe(8);
  });

  it('pays 6 for the exact mouth and 4 for the coast', () => {
    expect(prophecyCards(RULES_1_0)).toHaveLength(27);
    for (let mouth = 0; mouth < 6; mouth++) {
      for (const card of PROPHECY_LIST) {
        const s = finish(
          atTheEnd(mouth, (g) => {
            g.secret.prophecies[0] = [card.id];
          }),
        );
        const hit = card.mouths.includes(mouth);
        expect(s.players[0]!.points).toBe(hit ? (card.mouths.length === 1 ? 6 : 4) : 0);
      }
    }
  });

  it('adds up prophecies that agree', () => {
    const s = finish(
      atTheEnd(5, (g) => {
        g.secret.prophecies[0] = ['mouth-5', 'coast-east', 'mouth-0'];
      }),
    );
    expect(s.players[0]!.sources.prophecies).toBe(10);
    expect(s.result!.prophecies[0]).toEqual(['mouth-5', 'coast-east', 'mouth-0']);
  });

  it('pays 3 for each rival seal, 1 for every 4 grain, and end-scoring guild cards', () => {
    const s = finish(
      atTheEnd(0, (g) => {
        g.players[0]!.heldSeals = [1, 1, 3];
        g.players[0]!.grain = 11;
        build(g, 0, 'Last Light');
        build(g, 0, 'Upper Weir');
        giveGuild(g, 0, 'causeway', 'fanCharter');
      }),
    );
    expect(s.players[0]!.sources).toMatchObject({ seals: 9, grain: 2, guild: 3 });
    expect(s.players[0]!.grain).toBe(11);
    expect(s.players[0]!.points).toBe(14);
  });

  it('keeps points and their sources in step', () => {
    const s = finish(
      atTheEnd(0, (g) => {
        g.players[0]!.points = 7;
        g.players[0]!.sources.tithes = 4;
        g.players[0]!.sources.stilthouses = 3;
        g.players[0]!.grain = 8;
      }),
    );
    const total = SCORE_SOURCES.reduce((sum, source) => sum + s.players[0]!.sources[source], 0);
    expect(total).toBe(9);
    expect(s.players[0]!.points).toBe(9);
    expect(score(s)[0]).toMatchObject({ now: 9, total: 9 });
  });

  it('can be forecast at any time', () => {
    const s = atTheEnd(0, (g) => {
      g.players[0]!.points = 5;
      g.players[0]!.grain = 4;
    });
    expect(score(s)[0]).toMatchObject({ now: 5, total: 6 });
  });
});

describe('the winner', () => {
  const winner = (rows: { points: number; grain: number; pieces: number }[]) => {
    const places = ['Upper Weir', 'Bellwether', 'Hollow Kiln', 'Tern Market', 'Sedge Gate'];
    const s = finish(
      atTheEnd(0, (g) => {
        rows.forEach((row, seat) => {
          g.players[seat]!.points = row.points;
          g.players[seat]!.grain = row.grain;
          for (let i = 0; i < row.pieces; i++) build(g, seat, places[i]!);
        });
      }),
    );
    return s.result!;
  };
  const last = { points: 0, grain: 0, pieces: 0 };

  it('has the most points', () => {
    const result = winner([{ points: 9, grain: 0, pieces: 0 }, { points: 10, grain: 0, pieces: 0 }, last, last]);
    expect(result).toMatchObject({ winners: [1], decidedBy: 'points' });
    expect(result.ranking.map((r) => r.seat)).toEqual([1, 0, 2, 3]);
  });

  it('on a tie, has the most grain left, counted whole', () => {
    // 5 and 7 grain both add 1 point, so the totals tie at 11 and the whole grain decides.
    const result = winner([{ points: 10, grain: 5, pieces: 0 }, { points: 10, grain: 7, pieces: 0 }, last, last]);
    expect(result).toMatchObject({ winners: [1], decidedBy: 'grain' });
  });

  it('then the most pieces', () => {
    const result = winner([{ points: 10, grain: 2, pieces: 3 }, { points: 10, grain: 2, pieces: 2 }, last, last]);
    expect(result).toMatchObject({ winners: [0], decidedBy: 'pieces' });
  });

  it('then is shared', () => {
    const same = { points: 10, grain: 2, pieces: 2 };
    const result = winner([same, last, same, last]);
    expect(result).toMatchObject({ winners: [0, 2], decidedBy: 'shared' });
    expect(result.ranking.map((r) => r.place)).toEqual([1, 1, 3, 3]);
  });
});

# Build status

To resume after an interruption: read `CLAUDE.md`, then this file, then carry on from the first unticked item.

| | Deliverable | State |
|---|---|---|
| A | Rules engine | **Done** |
| B | Bots | **Done** |
| C | Balance simulator | Next |
| D | Web game, single device | |
| E | Print-and-play kit | |
| F | Online rooms | |
| G | Tutorial and rulebook | |
| H | Public site | |
| I | Founder studio | |
| | Finish: clean install, full verify, play-through, README | |

## Known gaps

- `Six_Floods_Blueprint.pdf` was not in the folder. See `reference/README.md` for what that affects.

## A. Rules engine

**Works:** every rule in version 1.0, in `packages/engine`, reading every number and sentence from `packages/data`.
Setup, six floods, House powers, omens, guild cards, trades, two-sided offers, pledges, harvest, scoring, tie-breaks, First Flood, and the `1.1-candidate` preset.

**Prove it:** `npx vitest run tests/unit tests/property`

- `tests/unit/example.test.ts` is the worked example from the brief.
- `tests/property` plays 2,100 random games at 4 to 8 players and checks: no crash or deadlock, card counts, grain, slots, west/east mirror, replay, and that hidden information never reaches a view.

**How to use it:** `createGame(setup, seed)`, then `applyAction(state, action)`. When `isAutomatic(state.phase)`, send `{ type: 'advance' }`; that is what lets the screen show one step at a time. Never show a `GameState`: call `viewFor(state, seat)`.

## B. Bots

**Works:** six characters (random, aggressive, defensive, economic, negotiator, strategist) and three difficulties. They value a course by looking down the lattice, put their strongest cards where the result matters most, build for the floods ahead, trade, pledge and usually keep their word. Hard bots search over commit plans against sampled opponents.

**Prove it:** `npx vitest run tests/unit/bots.test.ts tests/unit/botLadder.test.ts`

- A bot's `act` takes a `PlayerView`. Passing the full state is a compile error, and a test scrambles everything hidden and checks the decision does not change.
- In 240 mixed six-player games: easy won 7, normal 106, hard 127.

**Not a port:** the C source was missing, so these were written from the brief's description. See `DECISIONS.md` D3.

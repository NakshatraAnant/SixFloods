# Build status

To resume after an interruption: read `CLAUDE.md`, then this file, then carry on from the first unticked item.

| | Deliverable | State |
|---|---|---|
| A | Rules engine | **Done** |
| B | Bots | Next |
| C | Balance simulator | |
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

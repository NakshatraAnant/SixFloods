# Build status

To resume after an interruption: read `CLAUDE.md`, then this file, then carry on from the first unticked item.

| | Deliverable | State |
|---|---|---|
| A | Rules engine | **Done** |
| B | Bots | **Done** |
| C | Balance simulator | **Done** |
| D | Web game, single device | **Done** |
| E | Print-and-play kit | Next |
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

## C. Balance simulator

**Works:** `npm run sim` plays thousands of games on worker threads and writes a plain-English report and the raw numbers into `output/`. Any number in the rules can be changed from the command line, and the report then shows version 1.0 beside the change.

| Command | Report |
|---|---|
| `npm run sim -- --players 4,5,6,7,8` | `output/balance-1.0.html`: the game as it is played |
| `npm run sim -- --two-actions` | `output/balance-1.0-two-actions.html`: the blueprint's setup beside its table, with an explanation |
| `npm run sim -- --preset 1.1-candidate` | `output/balance-1.1-candidate.html`: 7 and 8 players |
| `npm run sim -- --set raiseCost=4` | `output/balance-1.0-changed.html` |
| `npm run sim -- --list` | every number that can be changed |

**Prove it:** `npx vitest run tests/unit/sim.test.ts`

**Results** (10,000 games at each size; win rate in percent):

| | Varrun | Ishel | Ombrel | Tiska | Kesh | Maroun | Suvan | Yalde | Mean score |
|---|---|---|---|---|---|---|---|---|---|
| 4 players, blueprint | 25.7 | 27.5 | 24.0 | 22.6 | 24.9 | 26.0 | 24.6 | 24.6 | 43.2 |
| 4 players, these bots | 45.2 | 26.9 | 21.5 | 19.5 | 24.3 | 21.3 | 17.8 | 23.5 | 81.1 |
| 6 players, blueprint | 16.7 | 17.2 | 15.7 | 14.7 | 17.3 | 17.2 | 17.1 | 17.4 | 48.7 |
| 6 players, these bots | 30.7 | 14.4 | 11.8 | 10.6 | 17.6 | 15.3 | 14.9 | 18.0 | 72.8 |
| 8 players, blueprint | 15.0 | 12.8 | 11.4 | 10.4 | 12.7 | 12.7 | 12.6 | 12.3 | 49.4 |
| 8 players, these bots | 28.3 | 10.3 | 8.4 | 7.2 | 12.3 | 11.6 | 9.7 | 12.3 | 74.3 |

- **The targets are not met.** Mean scores are 50 to 90 percent higher, and Varrun is far above its target at every size.
- **No rule error was found.** The worked example, a test for every rule, 2,100 random games and a line-by-line reading of a full game all agree with section 5 of the brief.
- **Varrun's free levee is the cause.** Take away only that and Varrun wins 20.8, 17.5 and 11.8 percent at 4, 6 and 8 players.
- **Scores follow skill.** With six players the same rules average 21 points for random players, 57 for easy bots and 73 for normal bots.
- **Varrun is strongest at 7 and 8 players with Short Works**, the usual rule: 47 and 43 percent. With one action a flood, a free levee is worth nearly a second action.
- **1.1-candidate helps, but not enough.** Varrun falls from 47 to 39 percent at 7 players and from 43 to 34 at 8. Tiska rises by about one point.

## D. Web game, single device

**Works:** `npm run dev`, then open the address it prints and choose Play.
Solo against 3 to 7 computer players, or several people round one screen. First Flood is the default; the full game has House powers, guild cards, prophecies and pledges. The river is revealed one tier at a time with pause, step and skip. There is a plain-English log, a "Why did the river go there?" button for every tier, sounds (off by default), and a save after every step.

**Prove it:** `npx playwright test` (it makes the production build and plays in a headless browser)

| Test | What it shows |
|---|---|
| `solo.test.ts` | A First Flood game and a six-flood game with five computer players, clicked through to the final scores |
| `pass-and-play.test.ts` | Every cover screen holds nothing but the cover, in a four-player flood |
| `refresh.test.ts` | A refresh in Works, half way through committing, during the reveal and after the flood |
| `keyboard.test.ts` | A turn played with the keyboard alone, and "You need 3 grain, you have 2" |
| `sound-page.test.ts` | No sideways scrolling and no serious accessibility failure at 360, 820 and 1440 pixels, on every kind of screen, with eight players |

**How it fits together**

- `apps/web/src/game/session.ts`: `GameSession` turns engine events into a show with beats. `local.ts` runs a game on this device. Online play is another `GameSession`.
- `apps/web/src/play`: the screen. It only sees a `PlayerView`, and asks the session why something is not allowed.
- On a phone, what must stay in reach goes into a dock at the foot of the screen (`Foot.tsx`). From 1100 pixels wide the board stays put on the left.
- `apps/server`: one Node process on one port (4600, or `PORT`). `dev.ts` builds pages on the fly; `main.ts` serves the production build.

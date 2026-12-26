# Build status

To resume after an interruption: read `CLAUDE.md`, then this file, then carry on from the first item that is not marked Done. Everything in the brief is done. What nobody could test here is listed at the end, under "Finish".

| | Deliverable | State |
|---|---|---|
| A | Rules engine | **Done** |
| B | Bots | **Done** |
| C | Balance simulator | **Done** |
| D | Web game, single device | **Done** |
| E | Print-and-play kit | **Done** |
| F | Online rooms | **Done** |
| G | Tutorial and rulebook | **Done** |
| H | Public site | **Done** |
| I | Founder studio | **Done** |
| | Finish: clean install, full verify, play-through, README | **Done** |

## Known gaps

- `Six_Floods_Blueprint.pdf` was not in the folder. See `reference/README.md` for what that affects.

## A. Rules engine

**Works:** every rule in version 1.0, in `packages/engine`, reading every number and sentence from `packages/data`.
Setup, six floods, House powers, omens, guild cards, trades, two-sided offers, pledges, harvest, scoring, tie-breaks, First Flood, and the `1.1-candidate` preset.
A new version of the rules is one block in `packages/data/src/rules.ts`, and `USUAL_VERSION` in the same file says which one everything follows. The README explains it step by step.

**Prove it:** `npx vitest run tests/unit tests/property`

- `tests/unit/example.test.ts` is the worked example from the brief.
- `tests/unit/versions.test.ts` guards the numbers of version 1.0. The tests of single rules always use 1.0, whatever the usual version is.
- `tests/property` plays 2,100 random games at 4 to 8 players and checks: no crash or deadlock, card counts, grain, slots, west/east mirror, replay, and that hidden information never reaches a view.

**How to use it:** `createGame(setup, seed)`, then `applyAction(state, action)`. When `isAutomatic(state.phase)`, send `{ type: 'advance' }`; that is what lets the screen show one step at a time. Never show a `GameState`: call `viewFor(state, seat)`.

## B. Bots

**Works:** six characters (random, aggressive, defensive, economic, negotiator, strategist) and three difficulties. They value a course by looking down the lattice, put their strongest cards where the result matters most, build for the floods ahead, trade, pledge and usually keep their word. Hard bots also search over commit plans against sampled opponents, and think of their next action before taking this one, so they save up for what matters.

**Prove it:** `npx vitest run tests/unit/bots.test.ts tests/unit/botLadder.test.ts`

- A bot's `act` takes a `PlayerView`. Passing the full state is a compile error, and a test scrambles everything hidden and checks the decision does not change.
- In 240 mixed six-player games: easy won 14, normal 109, hard 117.
- Three hard bots against three normal ones win about 55 percent of 800 games. That is a real edge, but a small one: luck and the House dealt still matter more.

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
- **Scores follow skill.** With six players the same rules average 21 points for random players, 57 for easy bots, 73 for normal bots and 74 for hard ones.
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
| `sound-page.test.ts`, `sound-shared.test.ts` | No sideways scrolling, nothing cut off at the side and no serious accessibility failure at 360, 820 and 1440 pixels, on every kind of screen, with eight players, online and passing one device round |
| `tight.test.ts` | Five different cards fit a narrow phone, and the whole board fits a low laptop window |

**How it fits together**

- `apps/web/src/game/session.ts`: `GameSession` turns engine events into a show with beats. `local.ts` runs a game on this device. Online play is another `GameSession`.
- `apps/web/src/play`: the screen. It only sees a `PlayerView`, and asks the session why something is not allowed.
- On a phone, what must stay in reach goes into a dock at the foot of the screen (`Foot.tsx`). From 1100 pixels wide the board stays put on the left.
- `apps/server`: one Node process on one port (4600, or `PORT`). `dev.ts` builds pages on the fly; `main.ts` serves the production build.

## E. Print-and-play kit

**Works:** `npm run print` makes all eight PDFs in `output/print/` and then checks them. It takes about half a minute on a free computer. `npm run print -- 03 06` makes only those two.

| File | Pages | What it is |
|---|---|---|
| `01-first-table-kit.pdf` | 24 | The least needed to play this week, in black and white, one-sided. Print sheets 1 to 8 once, and two sheets for each player |
| `02-board.pdf` | 11 | The full board on nine A4 sheets, and once on A3 |
| `03-cards.pdf` | 48 | All 201 cards, fronts and backs. Print the first sheet as a test |
| `04-house-boards.pdf` | 8 | One for each House |
| `05-tokens-and-pieces.pdf` | 7 | Paper houses to fold, tokens and markers |
| `06-rulebook.pdf` | 17 | With a contents page, a worked example and common questions |
| `07-host-script.pdf` | 1 | Teach the game in 12 minutes |
| `08-session-sheet.pdf` | 1 | Record a test by hand |

**Prove it:** `npm run print`, and `npx vitest run tests/unit/rulebook.test.ts tests/unit/print.test.ts`

- The checks read the finished PDFs: card counts, page sizes, the 50 mm ruler, no pictures, contents page numbers, fronts and backs in line, every Current back the same as the others and the same upside down, and no words outside their box or near a cut.
- The rulebook test changes each of the 77 settings in the rules in turn and checks that the text changes with it.
- Every page was looked at. **Nothing has been printed on real paper yet.** The first print run is yours: measure the bar on page 1.

**How it fits together:** the words come from `packages/data` (`rulebook.ts`, `teaching.ts`, `playtest.ts`, `parts.ts`), the drawings from `packages/ui`, and `tools/print` lays them out. The rulebook page on the web site must read the same source.

## F. Online rooms

**Works:** `npm run dev`, then Play online. Open a room, and friends on the same Wi-Fi join with the six-character code, the link or the square code. No accounts.
The host sets the number of players, computer players in empty seats, First Flood or the full game, Short Works, the time for Parley and, if wanted, for each decision. In Parley there is a shared clock, talk to everyone or to one player, gifts, two-sided offers and pledges, each confirmed. A lost connection gets its seat back.

**Prove it:** `npx vitest run tests/unit/rooms.test.ts tests/unit/sockets.test.ts` and `npx playwright test online`

| Test | What it shows |
|---|---|
| `online.test.ts` | Four browsers finish a six-flood game with a grain trade, a pledge kept, a pledge broken and one lost connection, and all four end with the same scores |
| `sockets.test.ts` | Reads every message that arrives in a whole game: each player gets exactly their own view and nothing else. Also nonsense, floods of messages, other web sites and guessed codes |
| `rooms.test.ts` | Seats kept and lost, the computer stepping in, the next host, clocks, removing a player, idle rooms |

**How it fits together**

- `packages/online`: the messages and limits both sides share.
- `apps/server/src/rooms`: `table.ts` is the only place that holds a full game state, and it answers only with `viewFor` and `viewEvents`. `room.ts` holds people, settings, clocks and chat. `checks.ts` checks every message with Zod. `sockets.ts` limits size and speed.
- `apps/web/src/online`: `onlineGame.ts` is a `GameSession` that plays the server's steps at this screen's speed.

## G. Tutorial and rulebook

**Works:**

- `/learn`: nine short lessons on the real board with the real engine, in the order the brief asks. One idea at a time, always by doing. Leaving, resuming, skipping and jumping to any lesson all work, and a refresh returns to the same step.
- `/rules`: the whole rulebook on one page, from the same source as the printed one, with a contents list and a search that also finds words still being typed. Every rule has its own address, such as `/rules#old-bed`.
- In every game, "Read the rule" beside the headline and the dotted words on the screen open the right rule in a small window, without leaving the game.

**Prove it:** `npx vitest run tests/unit/lessons.test.ts tests/unit/ruleSearch.test.ts` and `npx playwright test tests/browser/learn.test.ts tests/browser/rulebook.test.ts`

**How it fits together:** the script of the lessons is `apps/web/src/learn/lessons.ts` (words, moves, what the rivals do). `lessonGame.ts` runs it, `LessonScreen.tsx` draws it with the same panels as a game. A word that opens a rule is `<Term rule="section-id">`; a test checks that every id exists.

**Not done:** nobody has been watched taking the lessons yet, so "about 8 minutes" is an estimate.

## H. Public site

**Works:** `npm run dev`, then open the address it prints.

- The first screen is a small game on the real board with the real rules engine and three computer rivals. The visitor pushes the river for four floods, by tapping the golden land or with the west and east buttons. The computer does the building for everyone.
- Below it: the idea in one sentence, a flood in three steps, three ways to play now, the print kit (each file, or all in one zip), and the form for hosting a test.
- A sign-up is checked by the server, saved in SQLite, and answered with an honest thank-you: no email is sent. `/delete-my-data` deletes everything kept under an address, and can clear this browser too.
- The page says that the game is in development and looking for testers. It names no player numbers, prices or dates, and calls simulated games simulated.

**Prove it:** `npx vitest run tests/unit/demo.test.ts tests/unit/signups.test.ts tests/unit/storage.test.ts` and `npx playwright test home`

**How it fits together**

- `apps/web/src/site`: `demoGame.ts` is a `GameSession` like every other game; `PushDemo.tsx` draws it. `HostForm.tsx` shows what the server says about each answer.
- `packages/data/src/kit.ts` lists the files of the print kit, for the site and for `npm run print`. Only files that exist are offered.
- `apps/server/src`: `store.ts` keeps everything in `storage/studio.db` (never committed), `hosts.ts` checks and deletes sign-ups, `api.ts` is the list of addresses under `/api`.
- `packages/records`: the shape of what is kept, shared by the pages and the server.

## I. Founder studio

**Works:** `npm run dev`, then add `/studio` to the address. The key is printed once on the first start and stays in the file `.env`.

- **Playtests.** A form for a phone, in three parts: before, at the table, after. It has a live clock for every phase of every flood, and room for everything the brief asks: date, city, venue, rules version, players and their experience, Houses and seats, rules looked up or played wrongly, cards turned the wrong way, scores by source, pledges, enjoyment, playing again, price, what to take out, and exact quotes. Every answer is saved on the device at once and sent when the server is there. A form can be left and picked up again.
- **Finished games on screens** write the same record by themselves, without names or chat. Players may add what they thought, or refuse.
- **Results.** Win rates by House and seat with 95% intervals, and "too few games to tell" below 40 appearances. Minutes per game, flood and action, enjoyment, playing again, price, common errors, quotes. Four piles that are never mixed: at a table, on screens, on screens with the computer, simulated.
- **Gate 1.** Six gauges against your conditions, with "too early to tell" while there is little evidence.
- **Finance.** Six sliders, five years of revenue and EBITDA, the cash curve, peak cash need, value and a balance sheet that ties. The base case gives the brief's figures.
- **Hosts.** Sign-ups with a CSV file and delete. **Files.** Everything as CSV and JSON.
- The database is empty at first. `npm run demo-data` starts a separate site, on its own port and with its own records, marked as invented on every page.

**Prove it:** `npx vitest run tests/unit/finance.test.ts tests/unit/records.test.ts tests/unit/studio.test.ts tests/unit/studioForm.test.ts tests/unit/keeping.test.ts` and `npx playwright test studio solo`

**How it fits together**

- `packages/records`: the shape of a playtest, how results and the gate are worked out, the finance plan, and the tables for a spreadsheet. No screen and no server in it.
- `apps/server/src`: `key.ts` makes and checks the key, `playtests.ts` checks every record, `studio.ts` answers the studio's pages, `simulated.ts` reads the simulator's reports from `output/`.
- `apps/web/src/studio`: one file for each page. `drafts.ts` keeps unfinished forms, `outbox.ts` (one folder up) sends what is waiting, `public/sw.js` lets the form open without a connection.
- `apps/web/src/game/stopwatch.ts` measures games on screens.

**Limits:** the real inputs of `financial_model.py` are missing (D58). On a phone on your Wi-Fi the form must be opened before the connection is lost (D67).

## Finish

**Done on 26 December 2026:**

- Deleted everything that `npm install` brings, and installed it afresh.
- `npm run verify` on the final code: all 8 checks passed in 3.6 minutes. That is types, lint, 425 unit tests, the finance figures, 2,100 random games, 2,000 simulated games, the print kit, and 48 browser tests.
- The same 48 browser tests in the engines of Safari and Firefox. All passed. The game with four people passes in Safari's engine only when nothing else runs beside it: four such browsers at once are too much for a small laptop.
- Played a whole six-flood game by hand and fixed what was confusing, slow or ugly.
- Looked at every screen at 390, 820 and 1440 pixels, and at all 117 printed pages.
- Searched the code for unfinished notes and placeholder text, and found none. A test keeps it that way. Went through all 123 buttons and 33 links one by one: each does something.
- `README.md` for someone who does not program.

**Not tested, because it could not be done here:**

- Nobody has played it yet. The bots only show that the rules hold together.
- Nothing has been printed on real paper.
- No real phone, and no second device over Wi-Fi. Phone sizes were tested in browsers on one laptop.
- "About 8 minutes" for the lessons and "12 minutes" for the host script are estimates.
- Hosting on the internet, as sketched in the README, was not tried.

**Missing:** `Six_Floods_Blueprint.pdf` and the three files inside it. See `reference/README.md`. So the bots are written from the description, the finance inputs are worked back from the results, and the C program was never run beside the simulator.

**On GitHub:** the founder asked for it on 26 December 2026, and `main` was pushed to the repository linked as `origin`. It is public. Later changes stay on this laptop until the founder asks for another push.

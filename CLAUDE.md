# Project rules

A strategy board game for 4 to 8 players, built as a playtest machine: play it on screens, print it, record what happens.
The founder is not a programmer. Write everything they read in plain English.

## Where things live

| Folder | What it is |
|---|---|
| `packages/data` | The single source of truth: every number, House, card, omen, district, rule sentence. |
| `packages/engine` | Pure rules. No screen, no files, no clock, no `Math.random`. |
| `packages/bots` | Computer players. They only ever receive a `PlayerView`. |
| `packages/ui` | Board, cards, pieces and theme, shared by the web app and the print kit. |
| `packages/online` | What browsers and the server say to each other in online rooms. |
| `packages/records` | What is written down about people and tests: sign-ups, playtests, results, gates, finance. |
| `apps/web` | Game, tutorial, rulebook, public site, founder studio. |
| `apps/server` | Online rooms, sign-ups, playtest storage. One Node process, one port. |
| `tools/sim`, `tools/print`, `tools/verify` | Balance report, PDFs, the full check. |
| `tests` | Unit, property and browser tests. |
| `reference` | Files from the blueprint PDF. See `reference/README.md`. |

## Rules for changing the code

1. A number from the rules lives in `packages/data/src/rules.ts` and nowhere else. Text that mentions it is built from it.
2. The product name is `PRODUCT_NAME` in `packages/data/src/product.ts`. Never type the name anywhere else in code.
3. The engine is the only place a rule is implemented. The screen asks it what is legal and why not.
4. Secrets leave the engine only through `viewFor` and `viewEvents`. Never send or show a `GameState`.
5. Never weaken or delete a test to make it pass.
6. No placeholder screens, dead buttons, or invented reviews, numbers and results.
7. When a rule is unclear, take the simplest reading, and log it in `DECISIONS.md`.
8. Do not change rules version 1.0. Put experiments in a preset.
9. Nothing is pushed, published or sent anywhere.

## Commands

```
npm install      first-time setup
npm run dev      starts everything and prints the addresses
npm run sim      balance report into output/
npm run print    all PDFs into output/print/
npm run verify   every check
npm run build    production build
npm start        runs the production build
npm run demo-data  the site with invented games, on its own port and records
```

Faster checks while working: `npm run typecheck`, `npm run lint`, `npx vitest run tests/unit`, `npx playwright test tests/browser/<file>`.

After each deliverable, update `BUILD_STATUS.md` so that work can resume from that file alone.

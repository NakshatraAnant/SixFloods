# Decisions

Each entry says what was unclear, what I chose and why. Entries marked **Review** are worth the founder's attention.

## Missing sources

**D1. The blueprint PDF was not in the folder. Review.**
`Six_Floods_Blueprint.pdf` was missing when the build ran, so `six_floods_simulator.c`, `financial_model.py` and `simulation_results.json` could not be extracted. As instructed, the build continued from the written brief. What that affects is listed in `reference/README.md`.

**D2. This laptop has no Python and no C compiler.**
Even with the PDF, the two commands in the brief would not run here. `npm run reference` does the extraction with Node instead: put the PDF in this folder and run it.

**D3. The bots are written from the brief's description, not ported. Review.**
The brief says the C players "value a course by looking down the lattice, then assign their strongest cards to the tiers where the result matters most to them". Commitments work exactly that way. How the C players choose what to build, trade and draw is not described, so that part is my own design. The simulator's comparison with the blueprint's table is therefore a comparison between two different sets of players using the same rules.

**D4. The finance model's inputs are reconstructed. Review.**
See D58 below, and `reference/README.md`.

## Rules readings

**D5. Starting grain in First Flood. Review.**
The House table gives uneven grain (Ombrel 2, most others 5) to balance uneven powers. With powers off, that would leave Ombrel three grain short with nothing in return, and the first-table print kit has no House boards to look it up on. So when powers are off everyone starts with 5. With powers on, the House table applies. One constant: `startingGrainWithoutPowers`.

**D6. Nothing is shown until everyone has locked.**
Players may see which tiers rivals committed to and where the Sluice marker is, but only once all cards are locked. Otherwise the last player to commit would see more than the first.

**D7. The Sluice marker is part of Kesh's commitment.**
It is placed with the cards and shown when all lock.

**D8. Discards, pledges and offers are public.**
The brief lists what is secret. Discard piles, pledges and trade offers are not on that list.

**D9. No discarding after the final flood.**
Discarding down to 8 cards after flood 6 cannot change anything, so the step is skipped.

**D10. Powers with nothing to do are passed over.**
Tiska, Varrun and Yalde are only asked when they have a legal choice.

**D11. Two-sided offers may include a pledge on either side.**
Grain for grain alone is a strange trade. "Two grain for your pledge on tier III" is what people will say at a table, so an offer can hold grain, a pledge, or both, on each side. Accepting it does both at once. Up to three offers may be open per player.

**D12. Tiska's two slides in 1.1-candidate move two different steadings.**

**D13. Flood 1 gives First Voice to the random first player.** From flood 2 it goes to the fewest points.

## Balance

**D14. The simulator does not match the blueprint's table, and nothing was tuned to make it. Review.**
Results are in `BUILD_STATUS.md` under C, with the explanation in `output/balance-1.0-two-actions.html`. The main finding is that Varrun's free levee is too strong when players use it well. The brief sets no limit on levees, so none is applied. If the blueprint gives Varrun a limited number of levees, tell me: that would change this result.

**D15. A default report uses 10,000 games.** At six players that takes about half a minute and gives win rates to within about one point.

**D72. A change to the rules gets a version of its own.** Version 1.0 stays exactly as you wrote it, and a test guards it, so that old results keep their meaning. A new version can be chosen when a game is set up, wherever it plays differently from the usual one, and every record says which version was played. One line in `packages/data/src/rules.ts`, `USUAL_VERSION`, decides which version the rulebook, the lessons and the printed kit follow. I tried this with a version in which Raise costs 4: every page followed. The lessons and the opening scene of the front page were written for the numbers of 1.0. After a larger change they may no longer fit, and then `npm run verify` says so.

## Web game

**D16. The game rests after every flood.** It waits for "Begin flood 2" so there is time to read what the river brought. Everything else moves by itself.

**D17. Every Works action is confirmed.** Until then it can be undone. After it, it cannot, because rivals may already have answered it.

**D18. Computer players lock their cards while you are still thinking.** On a table everyone chooses at once. They cannot see your choice, and you cannot see theirs.

**D19. The clock in pass-and-play Parley reminds, but never cuts anyone off.** The host ends Parley with "Everyone is done".

**D20. With several people round one screen, the log leaves out private things.** It never says which cards someone drew.

**D21. House powers can be switched off only in First Flood.** The full game is balanced around them.

**D22. Leaving a game deletes it.** The menu says so and asks first. A closed page or a refresh keeps it.

**D23. In First Flood with powers on, Maroun's power does nothing,** because there are no prophecies to draw.

**D24. Gathering cards is allowed even with an empty deck.** The rules say to stop drawing when both piles are empty, so it draws what there is.

**D69. Choosing a House shows what it can do.** When you set up a game, and in an online room, the power and starting grain appear under the House you picked. If powers are off, it says so.

**D70. In a low laptop window the prophecies lose their sentence.** The board, five tiers and your hand must fit together, so there each prophecy shows its name, points and places, with one sentence above them all. Screen readers still get every word.

**D71. The river often repeats itself. Review.** When I played a whole game against four normal computer players, floods 3 to 6 all took the same course. Everyone builds stilthouses along the old bed and then pushes the river back to them. Between normal computer players the whole course repeats in about a quarter to a half of the later floods at four players, a seventh to two fifths at six, and a tenth at eight. I changed nothing: people may play differently. Watch for it in your first playtests.

**D73. Movement on the board rests after five seconds.** Glowing places and running water used to move for as long as a page was open. That kept a phone at work while people were only thinking, and drained its battery. Now both draw the eye for just under five seconds. Then the glow stays and the movement stops.

**D74. Which browsers it is built for.** Any browser from 2023 or later (for Firefox, from the end of that year), and iPhones and iPads from iOS 15.4. `npm run verify` tests in the engine of Chrome, Edge and most Android phones. I also ran the same 48 tests in the engines of Safari and Firefox on 26 December 2026. All of them passed there, the game with four people only when nothing else ran beside it. No real phone has been used yet.

## Print kit

**D28. Open design issue: Spring Tide has no card of its own in the blueprint. Review.**
Whoever buys Spring Tide needs a strength 4 card with a Current back. The kit adds four extra cards for this, "Spring Tide 1 of 4" and so on. Buying it returns the guild card to the box and gives the player one of them. The question for the finished game: keep four loose cards that must be sorted out again after every game, or change what Spring Tide does so that it needs no card.

**D29. Every Current card has the same back, whichever House it belongs to.** It is one pattern of waves with no border, no name and no House mark, and it looks the same upside down. So a slightly crooked print or a Spring Tide card gives nothing away. The House mark is on the front.

**D30. The board has a score track. Review.** The brief does not mention one, but points decide relief and First Voice in every flood, so the table must see them. It runs from 0 to 99 around the edge.

**D31. The first-table kit is smaller than the full kit.** Its cards are 62 by 44 mm and printed on one side, its board takes four sheets instead of nine, and silt is pencilled in. Each player needs two sheets of paper, and the table shares eight.

**D32. The House boards are laid sideways, with the five card spaces in two rows.** Five full-size cards do not fit down one A4 page. Tiers I to III are on top, tiers IV and V below, beside the list of actions.

**D33. Grain comes in ones and fives.** The five is only for convenience. The kit makes 104 ones, 40 fives, 20 levees and 12 Varrun levees. The rules set no limit, so the rulebook says to use anything small if they run out.

**D34. On the A3 board, use the small flat pieces.** The fold-up houses only fit the full-size board.

**D35. No playing time is printed anywhere.** Nobody has timed a real game yet. The rulebook says so.

**D36. The finished PDFs are kept with the project,** so that the web site can offer them for download without a printing step.

## Computer players, revisited

**D37. Rivals no longer see how many cards you have laid down.** While cards were being committed, the screen data gave away how many each rival had put on the board. The rules only allow that after everyone has locked, so it is hidden now. Hard bots had been making use of it without anyone meaning them to.

**D38. Hard was made stronger by thinking, not by peeking.** Without that leak, Hard won no more often than Normal. Eight honest ideas were measured over thousands of games. One helped: thinking of the next action before taking this one, and saving up grain for it. One that sounded good, expecting the river to come back to its old bed as often as it really does, made Hard play worse, so it was dropped. Normal bots are unchanged, so the balance figures still hold.

## Online rooms

**D39. Friends must be on the same Wi-Fi, for now. Review.** The game runs on your computer, so only devices on the same network can reach it. Friends elsewhere can join once it is hosted. The README says how that could be done. I was asked not to do it.

**D40. An offer must be answered before you can say you are done talking.** Otherwise an offer made in the last second is lost before anyone has read it. The rules say nothing about this. The button explains itself: "Answer Asha's offer first."

**D41. Everyone watches the river at their own speed.** The server works out what happens at once and sends each player what they may see. Each screen then shows it at the speed that player chose. A shared clock starts when everyone has caught up, or after 40 seconds.

**D42. A lost seat is kept for 10 minutes, then the computer plays it until the player returns.** If nobody at all is left in the room, the game stands still instead, and the 10 minutes start again when someone is back.

**D43. Leaving on purpose is final, and so is being removed.** The computer plays that seat to the end. Nobody can join a game that has already begun.

**D44. The next player becomes host** at once when the host leaves, and after 30 seconds when the host's connection is lost.

**D45. When a turn runs out of time,** cards already laid down are locked as they are. Anything else is decided by the computer. The limit is off unless the host sets one.

**D46. Private messages work only in Parley. Messages to everyone work at any time.** Messages are kept in the room only, are never written to a file, and are gone when the room is.

**D47. Rooms are kept in the server's memory.** If you stop the server, its online games end. Games against the computer on one device are saved in the browser and are not affected.

## Learning the game

**D48. The lessons are one real game with a fixed seed.** The four players, the cards drawn and the wind are the same every time, and the three rivals follow a script, so the river always does what a lesson is about. The rules engine, the board and the buttons are the ones every game uses.

**D49. The first two lessons are a practice flood that is put back.** You asked for "beside is good" and "under is bad" before anything else. Showing both on the learner's own houses costs them one, so the board is reset before the real game begins.

**D50. A lesson only takes the move it is about.** Anything else is turned down with a reason, such as "Keep that one. For this lesson, take your 4." The last lesson lets the learner plan the river freely, except in one tier.

**D51. "About 8 minutes" is worked out, not timed. Review.** The show takes about a minute and a half, and the rest is reading some 640 words and making the moves. A test works it out again from the words, so the claim cannot drift. Nobody has been timed yet: please time your first few visitors.

**D52. Opening a rule pauses the show.** The game waits while someone reads. In an online game only their own screen waits, not the shared clock.

## The public site

**D53. On the front page the visitor only pushes the river.** Between floods the computer builds for everyone, the visitor included. It is a real First Flood game under the real rules, but pushing is the part nobody has to read about first.

**D54. Deleting details needs only the email address. Review.** Asking for proof would mean sending an email, which you ruled out. So anyone who knows an address could delete its sign-up, though nobody can read it that way. The answer is the same whether or not the address was known, so the page cannot be used to find out who signed up.

**D55. Two sign-ups with one address are both kept.** The second may be a correction, and the page cannot say "you are already on the list" without telling a stranger the same. Deleting takes both.

**D56. Group size is a choice from 1 to 3, 4, 5, 6, 7, and 8 or more.** The game needs four, so the smallest choice tells you who still has to find players. Nothing is chosen in advance.

**D57. The exact words someone agreed to are kept with their details,** so it stays clear what they said yes to, even if you change the words later.

## The founder studio

**D58. The numbers that go into the finance plan are worked back from its results. Review.**
`financial_model.py` was missing, so I had its answers but not its inputs. I built a month-by-month plan and searched for inputs that give exactly the answers in your brief: revenue, EBITDA, peak cash need and value, with a balance sheet that ties. The inputs are 0, 5,984, 10,142, 14,357 and 19,244 copies a year at ₹3,999, of which 70% reaches the company; ₹1,250 to make a copy; 18% of revenue for marketing; overheads from ₹55 lakh to ₹123.4 lakh; ₹18.5 lakh for tools; money worth 30% a year. Other inputs would give the same answers. So the base case matches, but do not trust what a slider does until your real inputs are in `BASE_PLAN` in `packages/records/src/finance.ts`. The page says this too.

**D59. Only games at a real table count towards Gate 1.** The gate is about a printed game that strangers play and would buy. Games on screens have their own results.

**D60. How each condition of the gate is counted. Review.**

- Asking to play again: one answer for each outside group, not for each player.
- 110 minutes: the middle one of the full games at exactly six players. First Flood games do not count.
- Would buy: players who name ₹3,999 or more when asked what they would pay.
- 25 hours a week: the last four whole weeks, each with 25 hours or more. You write the hours down yourself.

**D61. The gate says "too early to tell" until there is enough evidence.** My minimums are 10 outside groups, 5 timed games, 30 players naming a price and 500 cards turned over. They are in one place: `FEWEST` in `packages/records/src/gate.ts`.

**D62. Results are kept in four piles that are never added together:** games at a table, games on screens between people only, games on screens in which the computer had a seat, and simulated games. In the third pile, people and computer players are counted apart. A seat that the computer finished for someone counts as the computer's.

**D63. Finished games on screens are written down without names. Review.** When a game ends, its scores, Houses, length and what each player chose to answer are sent to your studio. No name, no chat and no place is sent. The final screen says so, with a tick box to refuse, and refusing also takes back a game already sent. The box is ticked at first, because these records are what this build is for. If you put the game on the internet, check whether the law where you live wants it unticked.

**D64. A game played in one browser cannot be proved.** The server writes down online games itself. A game played on one device is reported by that device, and someone determined could invent one. It can never replace a game that you or an online room wrote down, and no visitor can send many.

**D65. Time is only counted while someone is there.** A page left out of sight for more than five minutes stops the clock. If a player came back halfway through a flood, that flood has no time rather than a wrong one.

**D66. The studio has one key.** It is made on the first start, kept in `.env`, and printed once. A browser that has used it stays open for half a year. To lock every browser out, delete the line in `.env` and start again: a new key is made. Eight wrong tries, and then one every 20 seconds.

**D67. The form for a playtest works without a connection, within limits.** While the page is open it always works: every answer is saved on the phone at once, and sent when the server is back. *Opening* the page without a connection only works on the computer itself, or once the game is hosted on a proper `https` address. Phones on your Wi-Fi use a plain address, and browsers do not allow it there. So on a phone, open the form before you leave the house and keep the tab open.

**D68. The demo is a separate program with its own records.** `npm run demo-data` starts the site on another port with invented games, marked as invented on every page. It cannot touch your real records.

## How it is built

**D25. This folder is the repository.** The brief shows a folder called `six-floods`. The folder you gave me plays that part, so there is one folder fewer to open.

**D26. Saved history carries a neutral name.** Commits are signed "Six Floods", not with your email address, so nothing personal is in the history if you ever share it.

**D27. Small tools.** Biome checks the code instead of ESLint and Prettier: one tool, no plugins. The server is plain Node `http` and `ws` on one port. Storage is Node's built-in SQLite, with a JSON file behind the same interface for Node versions that lack it.

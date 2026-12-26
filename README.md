# Six Floods

A strategy board game for 4 to 8 players. Everyone secretly pushes one river west or east at the same moment. Land beside the river pays. Land under it is lost, unless you built on stilts.

This folder holds the game on screens, the game on paper, and a studio for writing down what happens when people play it. It all runs on your own computer. Nothing is on the internet yet.

- [Start it](#start-it)
- [Play it](#play-it)
- [Invite friends](#invite-friends)
- [Print the kit](#print-the-kit)
- [Log a test](#log-a-test)
- [Change a rule](#change-a-rule)
- [When something goes wrong](#when-something-goes-wrong)
- [Every command](#every-command)
- [Putting it on the internet later](#putting-it-on-the-internet-later)

Three other files are worth knowing. `DECISIONS.md` lists every choice that was made for you; the ones marked **Review** need your eye. `BUILD_STATUS.md` says what works and what does not. `CLAUDE.md` is for whoever changes the code.

## Start it

1. Open this folder in File Explorer. Click the address bar at the top, type `cmd` and press Enter. A black window opens.
2. Only the first time on a computer, type `npm install` and press Enter. It needs the internet and takes a few minutes. It has already been done on the laptop where the game was built.
3. Type `npm run dev` and press Enter.
4. Open the address it shows, <http://localhost:4600>, in a browser.

Leave the black window open while you play. To stop, click on it and press Ctrl+C. If it asks whether to terminate the batch job, type `y` and press Enter.

The very first start also shows **the key to your studio**, once. It is kept in the file `.env` in this folder too, so you can always look it up in Notepad.

If the computer does not know the word `npm`, install Node.js from <https://nodejs.org> first. Take the version marked LTS.

## Play it

| Add this to the address | What it is |
|---|---|
| nothing | The public page. Push the river yourself on the first screen |
| `/learn` | Nine short lessons on the real board. Start here |
| `/play` | Against the computer, or several people round one screen |
| `/online` | With friends, each on their own phone or laptop |
| `/rules` | The rulebook, with a search |
| `/studio` | Yours alone: playtests, results, Gate 1, finance |

A new game begins as **First Flood**, the short learning game. Choose **Full game** for all six floods with House powers, guild cards, prophecies and pledges.

A game on one screen saves itself after every step. Close the page, and it is still there tomorrow.

## Invite friends

For now, friends must be on **the same Wi-Fi** as your computer.

1. Start the game. If Windows asks whether Node.js may use the network, allow it on private networks.
2. Choose **Play online**, type your name and open a new room.
3. Friends point their phone at the square code on your screen, or open the link shown there.
4. Choose the settings, then **Begin the game**. The computer plays any empty seat.

Someone who loses their connection has 10 minutes to come back to their seat. After that the computer plays for them until they return. If you stop the game on your computer, all online games end.

Sit in one room, or call each other as well. Making deals is far better out loud.

## Print the kit

The finished PDFs are in the folder `output/print`. You do not have to run anything.

In the print window, choose **A4** and **Actual size** or **100%**. Never "Fit to page". Then measure the bar on the first page: it must be exactly 50 mm long.

| File | How to print it |
|---|---|
| `01-first-table-kit.pdf` | **Print this first.** One side, black and white is fine. Sheets 1 to 8 once, then the two sheets of one House for each player |
| `02-board.pdf` | The big board: pages 2 to 10, to join as page 1 shows. Page 11 is a smaller board on one sheet of A3 |
| `03-cards.pdf` | Both sides, flipped on the long edge. Print pages 1 and 2 first, as a test: page 1 says what to check |
| `04-house-boards.pdf` | One page for each House |
| `05-tokens-and-pieces.pdf` | One side, in colour, on thick paper if you have it. Skip the Houses you do not use |
| `06-rulebook.pdf` | 17 pages |
| `07-host-script.pdf` | One page: teach the game in 12 minutes |
| `08-session-sheet.pdf` | One page: write down a test by hand |

The first file is enough for a first evening. The full game needs files 02 to 06.

## Log a test

On paper, use `08-session-sheet.pdf` and copy it into the studio later. On a phone:

1. Start the game on your computer. On the phone, on the same Wi-Fi, open the address shown under "On the same Wi-Fi", with `/studio` at the end. Type the studio key. The phone remembers it.
2. Press **Log a playtest** and fill in **Before**.
3. **At the table**, start the timer when the first steading is placed, and press one button at the end of each step. Press **+** whenever a card is turned the wrong way.
4. **After**, write down the scores, then hand the phone to each player for three questions.
5. Press **Save the playtest**.

**Playing somewhere else?** Open the form before you leave your Wi-Fi, and keep that tab open. Every answer is kept on the phone, and sent when the phone is back home and the game is running.

Finished games on screens are written down by themselves, without names. **Results** and **Gate 1** then fill up as you go. They say "too few games to tell" until there is enough.

To see the studio full before you have played, run `npm run demo-data`. It opens a separate copy with invented games, marked as invented on every page.

## Change a rule

Every number in the rules is in one file, `packages/data/src/rules.ts`. The game, the rulebook, the cards and the printed kit all read it from there.

**1. Try it on the computer players.** This plays thousands of games with a Raise that costs 4 grain, beside the usual rules:

```
npm run sim -- --players 6 --set raiseCost=4
```

The report is `output/balance-1.0-changed.html`. Open it in a browser. For the names of all the numbers: `npm run sim -- --list`

**2. Try it on people.** Find `packages/data/src/rules.ts` in File Explorer, right-click it and open it with Notepad. Search for `'1.1-candidate': {`. Copy that whole block, from that line down to its last `},` and put the copy right below it. Then change the copy into your own version:

```
  '1.2-test': {
    label: 'Version 1.2 test',
    note: 'Raise costs 4 grain, not 3.',
    rules: {
      ...RULES_1_0,
      version: '1.2-test',
      raiseCost: 4,
    },
  },
```

Save the file, stop the game with Ctrl+C and start it again. Your version is now under **More options** when you set up a game. Every record says which version was played, and the studio keeps them apart.

If it does not appear there, a number's name is probably misspelled. `npm run typecheck` shows where.

**3. Keep it.** When a change has proved itself, find `USUAL_VERSION` a few lines further down and put your version's name there. From then on the rulebook, the lessons and every new game follow it. Then:

```
npm run print
npm run verify
```

The first makes the PDFs again. The second checks everything. The lessons were written around the numbers of version 1.0, so a large change can make their check fail. Then their script needs rewriting too.

Please leave the numbers of version 1.0 as they are. Old results would lose their meaning, and a check will complain.

**To rename the game**, change one line in `packages/data/src/product.ts` and run `npm run print`. This file and the other notes have to be changed by hand.

## When something goes wrong

| What you see | What to do |
|---|---|
| A phone cannot open the address | Is it on the same Wi-Fi, and not a guest network? Switch off any VPN. In the Windows settings for your Wi-Fi, choose **Private network** |
| On an old phone the page stays empty or looks broken | Its browser is too old. The game needs one from 2023 or later, or iOS 15.4 on an iPhone. Update it, or use another phone |
| The address shows a different number at the end | Port 4600 was busy, so the game took the next free one. Use the address in the black window |
| "There is no build yet" | You ran `npm start`. Run `npm run build` first, or use `npm run dev` |
| You lost the studio key | Open `.env` in Notepad. It is the part after `ADMIN_TOKEN=` |
| Someone else has the key | Delete that line in `.env`, stop the game and start it again. It makes a new key, and every phone and browser has to type it |
| Printing or the browser tests ask for a browser | Run `npx playwright install chromium --only-shell` while connected to the internet |

**Your records** are in the folder `storage`. Stop the game and copy that folder somewhere safe now and then, or use **Export** in the studio. The records and the key are never saved into the project's history.

## Every command

| Command | What it does |
|---|---|
| `npm install` | First-time setup |
| `npm run dev` | Starts everything and prints the addresses |
| `npm run sim` | Balance report, into `output` |
| `npm run print` | All PDFs, into `output/print` |
| `npm run verify` | Every check. It takes several minutes, so close what you do not need |
| `npm run build` | Prepares the finished version |
| `npm start` | Runs the finished version, as it would run on the internet |
| `npm run demo-data` | A separate copy of the site with invented games |
| `npm run reference` | Takes the three files out of `Six_Floods_Blueprint.pdf`, once you have put it in this folder |

## Putting it on the internet later

None of this has been done, and nothing has been signed up for. It is what the person who does it needs to know.

**What it needs.** One small server with Node.js 20.19 or newer, a disk that keeps its files, and an `https` address. No separate database and no other services. Run `npm install`, `npm run build`, then `npm start`.

**Settings**, given as environment variables:

| Name | What it is for |
|---|---|
| `PORT` | The port to listen on. 4600 if not set |
| `ADMIN_TOKEN` | The studio key. At least 12 letters and digits. Do not reuse the one from your laptop |
| `STORAGE_DIR` | The folder for sign-ups and playtests. It must survive an update |
| `TRUST_PROXY` | Set it to `1` behind a hosting service or proxy that passes on visitors' addresses. Otherwise all visitors count as one, and limits meant for one person hit everyone |

**What the service in front must pass on.** WebSocket connections on `/ws`, the site's own `Host` name, and `X-Forwarded-Proto`. Without the first two, online rooms cannot connect.

**One copy only.** Online rooms live in the server's memory. A second copy would not know them, and every restart ends the games being played.

**Backups.** `STORAGE_DIR` holds people's names and email addresses. Copy it every day, to somewhere private.

**Before strangers use it:**

- The name has not been cleared. Settle that first.
- The site has no privacy page and no way to contact you. Someone who knows the law where your players live should say what is needed, and read the words beside the tick box on the sign-up form.
- Finished games on screens are recorded without names, and the box that allows it is ticked at first. Check whether that is allowed (D63 in `DECISIONS.md`).

With an `https` address, friends can join from anywhere, and the playtest form opens on a phone even without a connection.

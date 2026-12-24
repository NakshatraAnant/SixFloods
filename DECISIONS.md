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
See the Finance section below, and `reference/README.md`.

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
Results are in `BUILD_STATUS.md` under C, with the explanation in `output/balance-1.0-two-actions.html`. The main finding is that Varrun's free levee is too strong when players use it well. The brief says levees come from no limited supply, so none is applied. If the blueprint gives Varrun a limited number of levees, tell me: that would change this result.

**D15. A default report uses 10,000 games.** At six players that takes about half a minute and gives win rates to within about one point.

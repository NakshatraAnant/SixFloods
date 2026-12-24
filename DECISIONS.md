# Decisions

Each entry says what was unclear, what I chose and why. Entries marked **Review** are worth the founder's attention.

## Missing sources

**D1. The blueprint PDF was not in the folder. Review.**
`Six_Floods_Blueprint.pdf` was missing when the build ran, so `six_floods_simulator.c`, `financial_model.py` and `simulation_results.json` could not be extracted. As instructed, the build continued from the written brief. What that affects is listed in `reference/README.md`.

**D2. This laptop has no Python and no C compiler.**
Even with the PDF, the two commands in the brief would not run here. `npm run reference` does the extraction with Node instead: put the PDF in this folder and run it.

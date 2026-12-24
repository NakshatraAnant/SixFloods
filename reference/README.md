# Reference files

This folder is for the three files attached inside `Six_Floods_Blueprint.pdf`:

- `six_floods_simulator.c`
- `financial_model.py`
- `simulation_results.json`

They are **not here**, because the PDF was not in the project folder when the build ran.

## How to add them

1. Copy `Six_Floods_Blueprint.pdf` into the project folder (next to `package.json`).
2. Run `npm run reference`. It needs neither Python nor a C compiler.

## What their absence means

| Missing file | What was built without it | What still needs it |
|---|---|---|
| `six_floods_simulator.c` | Bots written from the description in the brief, and a comparison against the brief's table of target win rates. | A line-by-line port of the C bots, and a live side-by-side run. |
| `financial_model.py` | A five-year model whose base case reproduces the revenue, EBITDA, peak cash and NPV figures printed in the brief. | The real base-case inputs (volumes, prices, costs). The ones in the studio are reconstructed and are labelled so on screen. |
| `simulation_results.json` | Nothing depends on it. | Extra reference statistics beyond the brief's table. |

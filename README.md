# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sevengacha451/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sevengacha451/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks every protocol in DefiLlama's sealed snapshot that records no token — and is not a wrapped, staked or bridged product of a token that already trades — by the implied value its token would carry, and hands each one a costed farm plan.

## The model — fitted, not hardcoded

The value is a **Huber size curve** fitted on the live-token protocols that carry a market cap: `log(market cap) ~ intercept + slope × log(TVL)`, fitted by Huber-IRLS (k = 1.345, scale = 1.4826 × MAD) on 128 pricing peers. Terms are kept only when they earn their place: each candidate set is tried by 5-fold held-out miss and the simplest set within 2% of the best wins. On this snapshot age and seven-day growth did **not** earn their place — log-TVL alone misses by ×3.54 held out, adding age makes it ×3.55 and adding growth ×3.49, so the curve keeps log-TVL only (intercept 6.47, slope 0.55, bootstrap slope range [0.43, 0.65] over 200 resamples). The old peer-median starter the curve is measured against misses by ×5.28 on the same folds.

Token odds are a **fitted logistic regression** (IRLS) on whether a protocol records a token, with the same keep-only-what-helps rule: each driver set is tried by 5-fold out-of-fold AUC and the simplest within 0.01 of the best wins. On this snapshot the kept drivers are category share, scale and age (AUC 0.671, Brier 0.230) against the hand-weighted v2 odds (AUC 0.634, Brier 0.235); growth and chain count were tried and dropped. A label-shuffle placebo scores 0.485 — near the 0.5 of pure chance — so the signal is in the features, not the fit. A walk-forward test (fit on protocols listed before 2025-01-01, 64 train, test on the 31 listed after) misses by ×3.05 against the starter's ×5.29. A placebo curve fit on shuffled market caps misses by ×3.75 — barely worse than the fitted ×3.54, because the median error is dominated by how widely market caps spread; the curve's clear edge is over the starter (×5.28) and forward in time. Category dummies were also tested and do not help held out (×3.59 vs ×3.61), so the curve stays global.

Farm verdicts (Farm / Watch / Low priority) weigh the odds signal against what farming actually costs: capital by TVL tier plus gas over the hold window. On this snapshot: 26 Farm, 109 Watch, 63 Low priority.

## Coverage — every protocol accounted for

The board covers **198 rows**: all 40 watchlist protocols, 138 launch candidates below the $50M floor, and 60 above the floor that the watchlist leaves out — ranked as standalone candidates when they pass every test the snapshot carries, never as a parent's sub-product by guesswork. The dashboard's integrity strip accounts for all 758 protocols in the snapshot: 198 ranked, 144 pre-token excluded with reasons (128 by category — Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX — 11 versioned pool names, 5 with a whole word wrapped, staked or staking), and 416 already trading and set aside as the peer set.

The dashboard is a static page (no network): a sortable, filterable board, a detail view for every protocol (the curve formula recomputed live in the page, so the page's arithmetic and the board's data visibly agree), the validation panel with every number above including the terms that were dropped, the integrity strip, and the live-token set the board is priced against. Implied values run $103.8M at rank 1 down to $3.2M at rank 198, each with a bootstrap p10–p90 range.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to>/snapshot.json
```

Then open `out/dashboard/index.html` — it reads `out/data.js`, written from the same board as `out/board.json`. Node 22.18 or later, standard library only; nothing is installed. The run prints the validation summary (held-out miss, walk-forward, AUC, Brier, placebo) and the ledger. Same input gives byte-identical output: fixed-seed bootstrap and placebo, no clock, no network, no randomness at runtime.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

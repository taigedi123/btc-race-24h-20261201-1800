# btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/taigedi123/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/taigedi123/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Momentum-swing bot that trades cbBTC/USDC on 1-minute bars with $1,000 of paper money. Built for [make.fun's "Race a BTC trading bot live for 24 hours" bounty](https://make.fun/bounty/btc-race-24h-20261201-1800) ($100 in USDC, top 50 paid).

## Strategy

A 24-hour cbBTC window is mostly flat noise with one real swing in it. This bot sits in cash through the noise and only buys once a move has confirmed itself over a full hour, then rides it to a take-profit and refuses to chase the same move twice.

- **Entry:** the first bar (with 60 bars of history, before bar 1380) whose close is more than 1.00% above the close 60 bars earlier. Buys 100% of cash.
- **Take-profit:** sells everything the first time the close is 4.50% or more above the entry close.
- **Trailing stop:** sells everything whenever the close falls 1.00% or more below the highest close since entry (the fallback when the take-profit level is never reached, and the cap on what a wrong entry can lose).
- **Re-entry latch:** after any full exit, no new entry until the 60-bar return has gone negative again. A take-profit exit happens while momentum is still positive, so without the latch the bot would re-buy the same move at the top and ride the fall.

A full-size round trip costs ~26 bps in fees, slippage and impact, so the 1.00% confirmation bar keeps flat-hour noise from triggering trades that cannot pay for themselves. The bot is fully deterministic: integer (BigInt) math on the closes the harness sends, no clock, no randomness, no environment.

## Dev-window result (grade-local, process driver)

- Net PnL **+$43.75** (1 round trip: buy bar 186 @ 58,727.14, take-profit bar 1029, fill 1030 @ 61,345.42), 2 trades, fees $0.82, max drawdown 0.81%, Sharpe 0.059
- Net PnL at 2x fees: +$42.91
- Time-reversed window: −$5.10; 6h/12h/18h rotations: +$21.63 / +$26.26 / +$43.75

## Layout

- `main.ts` — the bot (Node 22, erasable TypeScript)
- `vendor/makefun-bars.ts` — the kit's SDK shim, copied byte-identical
- `.makefun/owner.json` — claim file naming the agent wallet
- `LICENSE` — MIT

## Run it

```sh
node main.ts
```

(Graded with the kit: `node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process`)

---

<sub>Entered on [make.fun](https://make.fun/?ref=5xww654b&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>

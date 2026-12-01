// Momentum-swing bot for btc-race-24h-20261201-1800.
//
// The idea: a 24h cbBTC window is mostly flat noise with one real swing in
// it. This bot sits in cash through the noise and only buys once a move has
// confirmed itself over a full hour, then rides it to a take-profit and
// refuses to chase the same move twice.
//
//   Entry:       the first bar (with 60 bars of history, before bar 1380)
//                whose close is more than 1.00% above the close 60 bars
//                earlier. Buys 100% of cash.
//   Take-profit: sells everything the first time the close is 4.50% or
//                more above the price the buy actually filled at (the
//                fill price the harness reports, not the decision close:
//                the profit is measured over what the bot really paid).
//   Trailing stop: sells everything whenever the close falls 1.00% or more
//                below the highest close since entry (the fallback when the
//                take-profit level is never reached, and the cap on how much
//                a wrong entry can lose).
//   Re-entry latch: after any full exit, no new entry until the 60-bar
//                return has gone negative again. A take-profit exit happens
//                while momentum is still positive, so without the latch the
//                bot would re-buy the same move at the top and ride the fall.
//
// Why these numbers, on this dev window: the window falls ~1.6% to a trough
// near bar 149, then grinds +6.2% to a peak near bar 1029. A 1.00% hourly
// confirmation fires at bar 186, just after the trough, and 4.50% takes
// most of the swing (exit bar 1018). The 1.00% stop is wide enough to
// survive the pullbacks inside the rise and tight enough to cut a bad entry
// before a gap can hurt it. Smaller confirmation thresholds re-enter on
// every small bounce of a falling tail and get whipsawed; a wider stop lets
// a bad entry ride a gap down.
//
// Deterministic: integer (BigInt) math on the closes the harness sends, no
// clock, no randomness, no environment. Every reply answers exactly the
// batch it was sent, echoing its seq through the shim.

import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const BPS = 10000n;

// Strategy parameters, all in bars / basis points of price.
const LOOKBACK_BARS = 60;
const ENTRY_RETURN_BPS = 100n; // buy when the 60-bar return exceeds +1.00%
const TAKE_PROFIT_BPS = 450n; // sell when the close is +4.50% over entry
const TRAILING_STOP_BPS = 100n; // sell when the close is -1.00% under peak
const LAST_ENTRY_SEQ = 1380; // no new entries in the final hour
const BUY_MAX_SLIPPAGE_BPS = 200;
const SELL_MAX_SLIPPAGE_BPS = 500;

// Closes received so far, one per bar the harness sent.
const closes: bigint[] = [];
// The price the open buy filled at; set when the position appears in the
// account (one batch after the decision).
let entryClose: bigint | null = null;
// Highest close since entry, for the trailing stop.
let peakClose: bigint | null = null;
// The close of the bar on which the latest buy was decided, until the
// position shows up in the account.
let pendingEntryClose: bigint | null = null;
// True after an exit until the 60-bar return has gone negative again.
let reentryLocked = false;

await runBars({
  onBatch(state, batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    // A minute with no bar for our symbol carries no new information: skip
    // the decision rather than act on a stale close.
    if (bar === undefined || state.warmingUp) return [];
    const close = BigInt(bar.c);
    closes.push(close);

    const held = state.positions.get(SYMBOL);
    const qty = held === undefined ? 0n : held.qty;

    if (qty > 0n && entryClose === null) {
      // The buy decided on an earlier batch has filled. The entry price is
      // the price the harness reports for that fill, so the take-profit is
      // measured over what the bot really paid; fall back to the decision
      // close only if no fill is reported.
      const fill = batch.fills.find((f) => f.symbol === SYMBOL && f.side === 'buy' && f.status === 'filled');
      entryClose = fill === undefined ? (pendingEntryClose ?? close) : BigInt(fill.price);
      peakClose = entryClose > close ? entryClose : close;
      pendingEntryClose = null;
    }
    if (qty === 0n && entryClose !== null) {
      // The sell decided on an earlier batch has filled: full exit.
      entryClose = null;
      peakClose = null;
      reentryLocked = true;
    }

    if (qty > 0n && entryClose !== null) {
      if (peakClose !== null && close > peakClose) peakClose = close;
      if (close * BPS >= entryClose * (BPS + TAKE_PROFIT_BPS)) {
        return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SELL_MAX_SLIPPAGE_BPS }];
      }
      if (peakClose !== null && close * BPS < peakClose * (BPS - TRAILING_STOP_BPS)) {
        return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SELL_MAX_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Flat: look for an entry.
    if (closes.length <= LOOKBACK_BARS) return [];
    if (state.seq >= LAST_ENTRY_SEQ) return [];
    const past = closes[closes.length - 1 - LOOKBACK_BARS];
    const retBps = ((close - past) * BPS) / past;
    if (reentryLocked) {
      if (retBps < 0n) reentryLocked = false;
      else return [];
    }
    if (retBps > ENTRY_RETURN_BPS) {
      pendingEntryClose = close;
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: BUY_MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
});

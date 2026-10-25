# Persistent live risk and independent recovery

This backend increment implements risk accounting and an independent recovery observer. It does **not** enable real orders, activate a run, deploy a server or establish release acceptance. The default production adapter exposes signed GET reads only. Recovery submission/cancellation paths are exercised with injected exchange fixtures; connecting a funded writer remains a separate integration task.

## Risk contract

`app/live/risk.py` validates exact Decimal strings, rejects nonfinite values, floats, unknown policy fields and boolean entry counts. All five limits are explicit: `max_order_notional`, `max_exposure`, `daily_loss_limit`, `session_loss_limit`, `max_daily_entries`. Effective limits are the stricter of the pinned run policy and operator caps. There are no enabled monetary defaults.

Account UTC-day and run opening equity are persisted independently of worker memory. Baselines are immutable, and a run opening must precede its first intent. Daily opening evidence must correspond to UTC midnight; a midday balance is not a substitute. The trusted reconciler records independently established baselines through an internal service; there is no user endpoint for inventing or resetting them.

Daily/session loss is `max(0, opening equity + net external transfers since opening - current equity)`. The equity observation must include unrealized P&L, fees and funding. Withdrawals are not trading losses, and deposits cannot hide losses. Transfers must be unique, bounded to a completely reconciled interval and cover each relevant baseline. Missing baselines, incomplete transfer evidence, stale/future snapshots or absent caps block entries. Exposure limits use fresh position exposure independently of transfer completeness. Notional capacity is rounded upward to the database's twelve-decimal precision.

Confirmed loss/exposure breaches latch on the account. Restart, a new UTC day or a new run cannot clear them. There is intentionally no public reset/bypass endpoint. Secure reactivation with reviewed evidence is part of the later activation integration.

`reserve_entry` persists an account/day entry-attempt reservation before a future orchestrator sends. Replaying the same reservation does not consume another slot. Ambiguous/rejected sends are not refunded; the daily entry limit is conservatively an **attempt** limit. This service is not permission to send an order. The future entry orchestrator must also validate current exchange filters, price/slippage buffers, margin, pinned graph and its complete authorization/acceptance boundary immediately before submission.

## Recovery behavior

The independent loop selects running, paused, closing, stopping and needs-attention accounts, plus accounts with unresolved intents. It does not evaluate strategies or depend on an open browser. PostgreSQL advisory ownership and durable fence tokens serialize work. Every signed account/position snapshot must be fresh, match the verified account identity and supported mode, and agree with the known managed cycle before recovery can act.

- Query the original persisted client IDs; a missing order does not authorize resubmission.
- Track a triggered stop/target's linked resulting order separately. An algo trigger is not proof that a position closed. Reject another order ID or a fill beyond the known managed entry.
- Detect external positions/orders or mismatched quantities; block entries and alert rather than adopting or liquidating them.
- Continue monitoring confirmed protection while entries are paused. Missing/mismatched protection is visible; a confirmed unprotected managed position requests a reduce-only close.
- Cancel a known pending partial entry before requesting a recovery close; then obtain fresh account evidence on the next bounded tick.
- Keep existing protection while a close is uncertain. NEW, SENDING, UNKNOWN, CANCELING and partial/triggered exit states block another close attempt.
- After a conclusive terminal close outcome, at most three distinct close attempts per cycle may use the freshly confirmed remaining quantity. Exhaustion requires attention; it never declares exposure closed. An old unsent close with a stale quantity is abandoned before another intent is prepared.
- Declare a cycle complete only after confirmed managed flatness, settled entry/exit outcomes and protective-order cleanup. A flat snapshot cannot clear an unknown entry that could fill later.
- “Pause” and “stop” persist different states. A stop request is not reported as an exchange-completed action. In observation mode, any required write remains visibly pending with `RECOVERY_WRITE_DISABLED`.

Each observation persists heartbeat, next-poll/backoff state, blocked-entry reasons and deduplicated alerts. Timeouts persist a scheduling claim and, after cancellation, reacquire a fresh fence to record failure/backoff. Slow accounts therefore move behind other due work instead of monopolizing the polling batch. Alerts are available through the owner-only API; external notification delivery is not implemented by this table.

## Read-only Binance adapter and limits

`binance_recovery.py` pins all requests to `https://fapi.binance.com`, disables redirects, rejects unsupported endpoints, checks server clock drift and redacts failures. It queries both ordinary and conditional orders, account identity/equity, position risk, symbol configuration and transfer history. A bounded time-window split avoids interpreting a full income page as complete history. Missing/unsupported collateral, ambiguous income types or exhausted bounds fail closed.

**REST income history provides no publication-completeness watermark.** This adapter deliberately emits `flows_complete=False` even when it successfully reads the bounded historical window. Authenticated stream/REST reconciliation and trustworthy opening-equity capture are still required before production risk can permit entries. The current adapter can observe exposure/protection and report pending recovery actions; it cannot perform them. Do not use this observer as a funded trading service or claim its polling interval guarantees timely protection.

Recovery read weights and provider backoff are shared through PostgreSQL, so a Redis outage cannot multiply the budget or erase financial state. Default budget is 600 request-weight units per UTC minute, configurable between 100 and 1200. This budget covers recovery traffic only; public market-data clients, verification and other consumers must be included in the final deployment-wide exchange/IP budget. API 418/429 responses defer readers through shared cooldown. No automatic retry of an exchange write exists in this adapter.

## Opt-in operation

After reviewing configuration and applying additive migration `0014_live_risk_recovery` to the selected environment, a trusted operator can explicitly start signed read-only polling from `backend/`:

```sh
python -m app.live.worker --observe --once
python -m app.live.worker --observe
```

Neither command was run against user credentials during development. Imports, login and API startup never start this worker. It is not added to automatic Compose startup. `LIVE_OPERATOR_CAPS` is a JSON object with the five policy fields above; leave it unset until limits are deliberately selected. `LIVE_RECOVERY_READ_BUDGET` controls the conservative shared read budget. Setting `ENABLE_LIVE_TRADING=true` still cannot activate production execution.

Owner-only endpoints:

- `GET /api/live/accounts/{account_id}/risk`: current monitor freshness, reasons, unresolved alerts, policy/baseline availability and attempt count. `entries_enabled` remains false.
- `POST /api/live/runs/{run_id}/control` with `{"action":"pause"}` or `{"action":"stop"}`: requires verified email, MFA and recent browser step-up plus CSRF/Origin proof. It records a request; it cannot claim orders were closed.

## Verification boundaries

Tests use fixture accounts and exchange transports only. Isolated PostgreSQL tests apply actual migrations and exercise concurrent reservations, durable loss latches across day/session boundaries and shared request budgets. No funded/demo order, user database migration or public deployment is part of these checks. Existing execution acceptance, authenticated user stream, entry orchestration, actual fill/fee/P&L reporting, durable notification delivery, MFA recovery, hosting and jurisdiction checks remain release blockers.

Primary contracts checked: [Binance account/transfer APIs](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/account) and [ordinary/conditional order APIs](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/trade).

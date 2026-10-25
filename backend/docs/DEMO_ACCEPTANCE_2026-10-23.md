# Binance futures demo acceptance — 2026-10-23

The user explicitly authorized testing the Binance demo key already saved in their account. Only the demo transport pinned to `https://demo-fapi.binance.com` was used. No production credentials, endpoints or real funds were used.

## Confirmed against the actual demo exchange

- Authenticated account/mode verification succeeded. Starting virtual equity: 5,000 USDT; no pre-existing positions or pending orders.
- Controlled one-shot ETHUSDT BUY: 0.010 ETH, approximately 24.07 virtual USDT notional, isolated margin and 1x leverage.
- Entry was confirmed FILLED. Separate stop-loss and take-profit conditional orders were queried and confirmed NEW, closePosition=true and mark-price based.
- Reopening the database session reconciled the same persisted client IDs without resubmitting the entry.
- Stop-and-close submitted a reduce-only market order, confirmed FILLED, and verified flatness and no remaining regular/conditional orders.
- A separate tiny demo entry tested automatic protection-failure recovery. A process-local injected conditional-order rejection caused the existing demo engine to submit a real reduce-only demo close. The exchange confirmed FILLED and zero remaining exposure. This was an injected failure, not an exchange-origin rejection or strategy-generated exit signal.
- Every acceptance session ended stopped. Final exchange check: zero positions, zero ordinary pending orders, zero conditional pending orders. The saved MACD graph/version was not modified.

## Bug found and fixed

The first stop attempt exposed a cleanup race: Binance had automatically expired closePosition protective orders after the position closed, so cancel returned -2011. The earlier code treated that as a failed stop. Cleanup now queries state first, handles expiry during cancellation by querying again, and records the actual terminal state. Not-found alone never proves successful cleanup. Both expiry-timing variants and the negative not-found/query-still-NEW case have regression tests. The exchange lifecycle was repeated successfully after the fix.

## Evidence boundaries

- This is controlled transport/demo-engine lifecycle acceptance, not proof that MACD generated a trade signal, strategy profitability, or a completed production orchestrator.
- No protective trigger was forced to execute, no real partial fill was forced, no actual worker process was killed and no network-loss event was induced. Those fault/lifecycle cases remain outstanding. Reopened-session reconciliation is not a full process-failure test.
- The new production risk/recovery reader remains read-only. Its funded execution integration and full release acceptance are not established by these tests.
- Existing database schema remained at 0013; no user-database migration was applied. Three dedicated demo test sessions were added to the user's existing order history (initial discovery, successful rerun and automatic-close recovery). No saved strategy was rewritten.
- Local API/database had been stopped and both workers were crash-looping at discovery. Workers were stopped before database recovery to avoid automatically resuming unrelated sessions. They were not re-enabled. The database was stopped again after testing, restoring its initial offline state.

## Reproducibility record

- Base Git revision: `c9f2e6ba7d802e8b517520649a0c59049124dbed`; the working tree contains uncommitted changes, so revision alone does not identify the tested code.
- Tested `app/futures/service.py` SHA-256: `3e162b255fc03c0c1f97530fc14290d3fabc72f5ea1a570bc58983f353116f05`.
- Pinned saved graph SHA-256: `3b076e4c8dd08703933e392c5ee58051be83868c11efd7f93c24399e70a0a034`.
- Sanitized local exchange evidence lives in ignored `work/demo-lifecycle-before-fix.json`, `work/demo-lifecycle-result.json` and `work/demo-auto-close-result.json`. These contain order states/identifiers, never keys or signatures.
- Automated verification after the fix: **330 backend tests passed**; **23 focused demo/diagnostic tests passed**. Independent review found no further actionable issue in this cleanup patch.

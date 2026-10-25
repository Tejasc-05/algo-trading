# Persistent live risk and recovery implementation

Scope approved by the user's “do”: steps 1–2 of the next-work proposal. Follow the existing Binance release design; keep real order execution disabled. Preserve existing UI and data. No exchange-mutating calls, user-database migration, commits or deployment in this task.

## Implementation slices

1. Persistent risk models and strict Decimal policy/equity contracts. Explicit limits have no enabled defaults. Store immutable account UTC-day opening equity and run opening equity/transfer baselines. Equity includes unrealized P&L; changes therefore include fills, fees and funding. Transfer reconciliation must be complete for the baseline-to-observation interval. Missing/stale baselines block entries. Loss breaches latch across restart; midnight cannot erase a previous breach. Persist daily order reservations before sending, including ambiguous attempts.
2. Independent bounded recovery loop with account fencing. Observe every non-stopped run and every unresolved order, including paused/needs-attention runs. Query persisted client IDs; never resend ambiguous orders. Validate a complete, fresh account snapshot and managed position ownership before action. Missing protection/confirmed risk breach requests a deterministic reduce-only close; an unknown close blocks retries and retains protection. External exposure pauses and alerts without liquidating it. Flatness alone cannot clear an ambiguous entry. A stop completes only when all intents are settled/abandoned and all protective orders are confirmed absent.
3. Read-only Binance recovery adapter and opt-in worker command. Fixed hosts, bounded requests/pagination, no network retries of writes. Production transport remains read-only in this slice; proposed recovery actions are durably visible but not falsely reported executed. CLI processes accounts independently, persists heartbeat/backoff/alerts and never starts on import or API startup.
4. Authenticated owner-only monitoring/risk-status API, tests, PostgreSQL migration/concurrency evidence, documentation and independent review. Use injected exchange fixtures for recovery writes; no actual exchange credentials or orders during verification.

## Decisions

- Reuse the existing account advisory lock and fenced ledger; add tables with additive migration 0014.
- Internal recovery observations are typed and strict, never accepted as proof from an unauthenticated/public request.
- UTC midnight baseline must be independently evidenced; first midday setup cannot invent a start-of-day equity value. Until captured, entries stay blocked while recovery continues.
- No arbitrary user/operator monetary limits will be selected. Complete policy/caps must be provided before entry eligibility; test values are fixtures only.
- The worker remains useful in observation mode: refresh statuses, detect unsafe exposure and persist actionable alerts. Production recovery writes require the dedicated transport/orchestrator in the next integration step. There is no new entry path in this task.

## Verification

Unit/API tests: fees/funding via equity loss, deposits/withdrawals, midnight, stale/missing data, malformed values, restart latches, trade limits, paused recovery, partial fills, missing stops, unknown close/no retry, external positions, failed reads and multi-user isolation.

Real PostgreSQL: migration through head, serialized daily reservations/latches and account coordination. Full existing suite and frontend build remain green. Record limitations and results in the release document.


## Verified progress — 2026-10-23

- [x] Persistent risk models, migration 0014, strict financial/evidence contracts, immutable opening baselines, transfer-adjusted loss calculations, independent exposure checks and restart-safe latches/reservations.
- [x] Independent fenced recovery, linked conditional child fills, conservative ownership checks, paused monitoring, unknown-outcome blocking, bounded confirmed-failure close attempts and flat/protection cleanup rules.
- [x] Fixed-host read-only Binance reader, opt-in worker, shared DB request budget/backoff, heartbeat/timeout scheduling and durable alerts. CLI does not start without explicit observation authorization.
- [x] Owner-only status and step-up-protected pause/stop request endpoints; no new activation endpoint or production writer.
- [x] Independent review and regressions; 327 backend tests, 14 PostgreSQL tests, frontend build/lint and API image/CLI startup passed. Temporary test infrastructure stopped after verification.

Ruling: Preserve the concurrent frontend edit in `src/pages/LiveTradingPage.tsx` unchanged; this task adds backend contracts and documentation only.

Ruling: Reserve at most three distinct recovery close attempts per cycle after conclusive terminal outcomes; an ambiguous or open exit blocks further attempts. This bounds failure escalation without permanently stranding a conclusively rejected close behind a single reused intent.

Ruling: A REST income-history response does not prove publication completeness. Production snapshots explicitly set `flows_complete=False`; actual entry eligibility awaits authenticated reconciliation and independent baseline evidence. Missing evidence never turns into a successful financial check.

Remaining release/integration work is recorded in `backend/docs/LIVE_RISK_RECOVERY.md` and `MULTI_USER_RELEASE.md`. This backend increment does not authorize funded execution or claim a deployed recovery service.

# Actual Docker backend verification — 24 October 2026

## SMTP follow-up — 25 October 2026

Brevo SMTP is now configured in the ignored backend `.env` and loaded into the recreated API container. Certificate-verified TLS on port 465 and SMTP authentication succeeded (235). No test email was sent, so sender acceptance and inbox delivery remain unverified. Reset/verification links currently use `http://localhost:5173` for local development. This supersedes the earlier SMTP-unconfigured status below. No credentials are recorded in this report.

## Outcome

The application stack is running: API, PostgreSQL, Redis, paper worker and futures demo worker. PostgreSQL and Redis are healthy. `/health` confirms database and Redis connectivity; `/health/ready` passes with database revision `0014_live_risk_recovery`, matching the source migration head. The Vite `/health` proxy also passes. Production execution remains disabled.

Docker was initially running while API/PostgreSQL/Redis were stopped; the workers were restarting because they could not resolve the database service. Started the missing services, rebuilt the workers with current source, and restarted the API. Follow-up logs showed no tracebacks or SQL result-row logging.

## Verification

- **331 backend tests passed** in the Docker Python 3.12.15 environment. Installed versions include NumPy 1.26.4, pandas 2.2.3, VectorBT 1.0.0, Backtrader 1.9.78.123 and FastAPI 0.142.2. `pip check` passed.
- **14 PostgreSQL integration tests passed**, covering security/concurrency, ledger and risk/recovery on separate disposable PostgreSQL/Redis containers. Those test containers were removed afterwards.
- **Nine real browser/backend flows passed**, with no API mocks: registration and cookie authentication; actual ticker and 100 candles; strategy validation/save/reopen/execution; saved-strategy/pair search; paper account creation; evaluation/pause/resume and private WebSocket events; protected page reads; production gates; logout/login persistence. Zero browser exceptions. Expected signed-out session requests returned 401.
- Actual BTC ticker/candles returned 200. RSS sentiment, source health and sentiment configuration returned 200. The sentiment screen rendered publisher articles, model classifications and the limited-fresh-coverage warning. The local FinBERT model is installed and ready.
- A fresh `worker_checked_at` on the temporary paper account confirmed automatic worker evaluation, not just manual tick requests.
- The exact temporary user and all owned strategies/paper accounts were removed after verification; existing user records were not changed. No exchange credentials were entered and no exchange orders were submitted.
- `git diff --check` passed.

## Fixes

SQLAlchemy DEBUG logging could expose database result rows despite hidden SQL parameters. Engine logs now remain at WARNING even in debug mode. A regression test failed before the fix and passes afterwards. Historical logs were not deleted.

Unit tests inherited Docker's live RSS configuration and failed their mocked-news assumptions. Test setup now explicitly selects the intended NewsAPI fixture provider and clears news/model credentials within the test process. The running app retains RSS/local FinBERT. Docker test execution mounts frontend templates read-only; those templates are needed by the backend strategy tests.

## Remaining boundaries

SMTP is not configured, so password-reset and email-verification delivery cannot work until an email service is configured. Authenticated exchange/demo fills and production deployment were not exercised. Production orders remain disabled by design. Limited fresh-news coverage is shown by the app and is not a service failure.

The application containers remain running. Use http://localhost:5173 for the frontend; this is the configured cookie/CSRF browser origin. Starting Docker Desktop alone does not necessarily start the stopped application services; from `backend/`, use `docker compose up -d`.

## Evidence

[Browser/API report](report.json), [unit tests](unit-tests.txt), [PostgreSQL tests](postgres-tests.txt), [temporary-record cleanup and worker timestamp](cleanup.json), [actual sentiment screen](sentiment.png), [actual paper-account screen](paper-real-api.png).

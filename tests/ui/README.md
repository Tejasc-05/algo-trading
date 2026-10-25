# Redesign browser verification

The suite uses an isolated headless Chrome context. Every `/api` request and WebSocket is intercepted with deterministic fixtures. Sample account figures appear only in this browser context. No exchange order, email, account mutation or credential is sent to a real service.

Run the app with `npm run dev -- --host 127.0.0.1`, then run:

```sh
npm install --prefix /tmp/algoflow-ui-tools playwright @axe-core/playwright --no-audit --no-fund
NODE_PATH=/tmp/algoflow-ui-tools/node_modules node tests/ui/redesign.cjs
```

Requires installed Google Chrome. Test tools are kept outside the app; package.json and the lockfile are unchanged.

Environment variables: `UI_BASE_URL` selects the local server; `UI_OUTPUT` selects the screenshot/report folder; `UI_INTERACTIONS_ONLY=1` skips the all-route viewport sweep for focused debugging.

Coverage: 13 routes × 1440/768/390px, axe WCAG A/AA checks, document overflow, browser exceptions, chart rendering, sidebar, search, settings tabs, dialog focus/escape/restore, strategy templates, insertion/edit/delete, save success/error, test output, spot/futures assumptions, paper pause/resume, sentiment controls, execution gates, authentication error/recovery states, empty/error account states, mobile and landscape menu navigation, reduced motion, and a 120-frame sidebar/chart sample.

Fixture HTTP 400/503 failures and Framer Motion's development-only reduced-motion notice are recorded as expected diagnostics. Unexpected console warnings/errors fail the suite. The frame sample is local evidence, not a device-wide performance guarantee. Browser fixtures do not prove backend integration or exchange execution.

## Real API integration

The additional suites check actual backend contracts and full browser-to-API flows:

```sh
NODE_PATH=/tmp/algoflow-ui-tools/node_modules node tests/ui/portfolio-contract.cjs
# Separate terminal, from backend/ with its requirements and requirements-quant installed:
.venv/bin/python ../tests/ui/backend_server.py
# Repository root, with Vite on 127.0.0.1:5173:
NODE_PATH=/tmp/algoflow-ui-tools/node_modules node tests/ui/connections.cjs
```

`backend_server.py` binds port 8000; run it only when that port is free and stop it after testing. It runs the real FastAPI routes with a disposable SQLite database, fake Redis and injected market candles. It explicitly disables live trading, news credentials and SMTP. It does not use your normal database or create a real exchange connection. `connections.cjs` uses no browser API mocks: registration/login/logout, cookie/CSRF authentication, saved strategy retrieval/update/evaluation, search navigation, paper creation/tick/pause/resume and authenticated WebSocket events pass through Vite's proxy to the real app. The temporary account/database is deleted when the server stops. Reports/screenshots default to `/tmp/algoflow-connections`.

`portfolio-contract.cjs` reproduces the previously missing dashboard risk panel using the backend's actual field names. It also checks null opening-trade P&L, compact ISO date labels, unavailable performance, paper-account retry and exchange-count failure states. The main suite additionally checks graph handle connections/deletion and reachable 44px mobile zoom controls.


## Actual local Docker stack

From `backend/`, start the app with `docker compose up -d`. With Vite on port 5173, use the configured browser origin (`http://localhost:5173` by default). To test the actual local stack, set `UI_STACK=docker`, `UI_BASE_URL=http://localhost:5173` and a separate `UI_OUTPUT` directory when running `connections.cjs`. This mode uses real PostgreSQL/Redis/public market/news services and creates a temporary user, strategy and virtual paper account. It does not submit exchange orders. A `test-account.json` receipt identifies the exact created user for cleanup; remove only that user and its owned test records after the run. This mode is for a local development stack, not production.

The backend unit suite inside Docker also needs the frontend template files mounted. From `backend/`:

```sh
docker compose run --rm --no-deps -v "$PWD/../src:/src:ro" --entrypoint python api -m pytest -q
```

PostgreSQL concurrency/security tests use the separate `docker-compose.test.yml` infrastructure and guarded test-only database, never the application's database. See `backend/integration/conftest.py` for the fixed allowlist.

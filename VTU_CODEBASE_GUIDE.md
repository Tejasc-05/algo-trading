# AlgoFlow — VTU codebase preparation guide

## 1. What to say first

AlgoFlow is a visual algorithmic-trading platform. Users build a graph of indicators, conditions and actions, save it, evaluate it on historical candles, and explore simulated trading and portfolio results. The frontend is React and TypeScript. The backend is Python with FastAPI. PostgreSQL persists application records and Redis supports transient data and events.

The README describes an older frontend-only scope. The repository now contains backend implementations. Do not claim guaranteed profits, production trading, or personal ownership of code you did not write. News sentiment is shown separately and should not be presented as a validated trading signal.

## 2. Architecture to draw

    Browser (React / TypeScript)
         |
    Pages and shared components
         |
    Zustand state / API client
         |
    FastAPI routes (Python)
         |
    Strategy engine / market data / simulation
         |
    PostgreSQL records       Redis transient events
         |
    Results returned to UI

Market candles feed the strategy engine. A graph is validated, parsed and evaluated in dependency order. Indicators produce values, conditions compare them, and actions can produce signals. Backtesting uses historical candles. Paper trading uses simulated fills and virtual balances.

## 3. Technology cheat sheet

| Technology | Role in this project |
|---|---|
| React | Reusable page and UI components |
| TypeScript | Typed component props, graph data and API responses |
| Vite | Development server and production build |
| Tailwind CSS | Utility classes and styling |
| React Router | URL-to-page mapping |
| Zustand | Shared application and strategy state |
| React Flow (@xyflow/react) | Draggable nodes, connections and canvas |
| Recharts / Lightweight Charts | Chart rendering |
| Framer Motion | UI animation and reduced-motion support |
| Lucide React | Icons |
| FastAPI | HTTP endpoints and application composition |
| Pydantic | Request and data model validation |
| SQLAlchemy | Database model and query layer |
| PostgreSQL / Alembic | Persistent storage / schema migrations |
| Redis | Caching and event infrastructure |
| pandas / NumPy | Candle series and numerical calculations |
| CCXT | Exchange market-data integration |
| VectorBT / Backtrader | Optional backtesting engine integrations; see quant requirements |
| FinBERT | Financial headline classification when model is available |
| pytest | Backend automated tests |

## 4. Frontend file map

All paths below are relative to the repository root.

| File | What is inside / what to explain |
|---|---|
| index.html | Browser entry document and root element |
| src/main.tsx | Mounts React into the root and imports global CSS |
| src/App.tsx | Wraps the router in motion configuration |
| src/routes/index.tsx | Maps paths to pages; protected layout checks the current session |
| src/layouts/MainLayout.tsx | Shared workspace shell |
| src/layouts/AuthLayout.tsx | Shared layout for account pages |
| src/pages/LandingPage.tsx | Public introduction and feature presentation |
| src/pages/DashboardPage.tsx | Dashboard overview and visual summaries |
| src/pages/StrategyBuilderPage.tsx | Page wrapper around StrategyCanvas |
| src/pages/PaperTradingPage.tsx | Paper account controls and simulated trading displays |
| src/pages/LiveTradingPage.tsx | Exchange-related workspace and readiness display; avoid claiming production execution |
| src/pages/SentimentPage.tsx | News sentiment visualization and review interface |
| src/pages/PortfolioPage.tsx | Portfolio summary and performance charts |
| src/pages/SettingsPage.tsx | Account settings interface |
| src/pages/auth/AuthPages.tsx | Login, registration and password recovery screens |
| src/pages/auth/VerifyEmailPage.tsx | Email verification screen |
| src/components/layout/Sidebar.tsx | Workspace navigation |
| src/components/layout/TopNavbar.tsx | Shared top navigation |
| src/components/layout/GlobalSearch.tsx | Workspace search UI |
| src/components/charts/PriceChart.tsx | Price chart wrapper |
| src/components/charts/RechartsComponents.tsx | Reusable chart components |
| src/components/common/StatCard.tsx | Reusable metric card |
| src/components/ui/ | Reusable buttons, cards, inputs, tabs and other controls |
| src/styles/globals.css | Global theme and styles |
| src/utils/formatters.ts | Display formatting helpers |
| src/utils/cn.ts | Combines CSS class names |
| src/lib/api.ts | Typed API methods and shared request handling |
| src/hooks/useApi.ts | Fetches data and exposes loading, error and refresh states |
| src/hooks/useRealtime.ts | Receives workspace events and triggers refresh |
| src/store/useAppStore.ts | Shared app state |
| src/store/useStrategyStore.ts | Strategy nodes, edges, name, dirty state and actions |
| vite.config.ts | Vite plugins, source alias and development API proxy |
| package.json | Frontend dependencies and commands |
| tsconfig.app.json | TypeScript compiler settings for application code |

### Strategy builder in detail

| File | Responsibility |
|---|---|
| src/features/strategy-builder/StrategyCanvas.tsx | Main canvas, drag/drop, connections, loading, validation and saving |
| src/features/strategy-builder/NodePalette.tsx | List of available node types |
| src/features/strategy-builder/nodes/StrategyNodes.tsx | Visual node components and React Flow node type mapping |
| src/features/strategy-builder/parameters.ts | Parameter display and client-side checks |
| src/features/strategy-builder/templates.json | Example spot strategy graphs |
| src/features/strategy-builder/futures-templates.json | Example futures strategy graphs |
| src/features/strategy-builder/SaveStrategyDialog.tsx | Save dialog |
| src/features/strategy-builder/FuturesDemoPanel.tsx | Exchange-hosted demo session interface |
| src/features/strategy-builder/DemoDiagnostics.tsx | Demo decision diagnostics display |

### Trace a drag-and-drop operation

1. NodePalette offers a node type and parameters.
2. StrategyCanvas handles the drop, converts screen coordinates to canvas coordinates, and creates a node with an ID.
3. useStrategyStore holds nodes and edges. React Flow renders them.
4. Connecting handles invokes onConnect and adds an edge.
5. Saving uses methods in lib/api.ts to send graph data to the backend.
6. The backend validates and stores strategy versions.

In StrategyCanvas, onNodesChange uses applyNodeChanges. onEdgesChange uses applyEdgeChanges. onConnect uses addEdge. These are useful lines to show an examiner.

## 5. Backend file map

| File or folder | Responsibility |
|---|---|
| backend/app/main.py | Creates FastAPI app, registers routers and manages application lifetime |
| backend/app/api/router.py | Collects feature routers under /api |
| backend/app/api/routes/strategies.py | Strategy endpoints and graph validation requests |
| backend/app/api/routes/backtest.py | Runs backtests and returns or saves results |
| backend/app/api/routes/market.py | Market data endpoints |
| backend/app/api/routes/paper_trading.py | Paper account and trading endpoints |
| backend/app/api/routes/portfolio.py | Portfolio data endpoints |
| backend/app/api/routes/sentiment.py | Sentiment endpoints |
| backend/app/api/routes/futures_demo.py | Exchange-hosted futures demo endpoints |
| backend/app/schemas/strategy.py | Strategy graph and related data models |
| backend/app/schemas/backtest.py | Backtest input and output models |
| backend/app/database/database.py | Database connection and session setup |
| backend/app/database/models/ | SQLAlchemy models for persistent records |
| backend/app/database/repositories/ | Data access helpers for strategies and users |
| backend/app/market_data/historical.py | Historical candle retrieval |
| backend/app/market_data/ccxt_client.py | Exchange data client integration |
| backend/app/market_data/indicators.py | Market-data indicator helpers |
| backend/app/strategy_engine/parser.py | Converts graph input into internal nodes and connections |
| backend/app/strategy_engine/validator.py | Checks graph validity, including cycles and reachable actions |
| backend/app/strategy_engine/executor.py | StrategyExecutor evaluates nodes in dependency order and collects Signal objects |
| backend/app/strategy_engine/indicators.py | RSI, SMA, EMA, MACD and Bollinger band calculations |
| backend/app/strategy_engine/conditions.py | Comparisons, crossovers and Boolean operations |
| backend/app/strategy_engine/nodes/registry.py | Node definitions and lookup |
| backend/app/strategy_engine/nodes/ | Definitions for data, indicators, conditions, logic, actions and risk |
| backend/app/backtesting/simulator.py | Historical simulation and execution assumptions |
| backend/app/backtesting/metrics.py | Performance metric calculations |
| backend/app/backtesting/vectorbt_engine.py | VectorBT integration |
| backend/app/backtesting/backtrader_engine.py | Backtrader integration |
| backend/app/paper_trading/engine.py | Processes paper-trading ticks |
| backend/app/paper_trading/simulator.py | Simulated fills, fees and slippage |
| backend/app/paper_trading/worker.py | Background paper-processing loop |
| backend/app/paper_trading/portfolio.py | Paper portfolio calculations |
| backend/app/paper_trading/risk.py | Paper risk-related logic |
| backend/app/sentiment/local_model.py | Local FinBERT model loading and classification |
| backend/app/sentiment/scoring.py | Converts model outputs into sentiment scores |
| backend/app/sentiment/service.py | Sentiment service coordination |
| backend/app/sentiment/rss.py | RSS headline retrieval |
| backend/app/sentiment/quality.py | Sentiment data-quality checks |
| backend/app/redis/ | Redis client, cache and pub/sub helpers |
| backend/app/websocket/manager.py | WebSocket event delivery |
| backend/app/futures/ | Exchange-hosted futures demo processing |
| backend/tests/test_strategy_engine/ | Parser, validator, registry and executor tests |
| backend/tests/ | Backend tests |
| backend/requirements.txt | Backend dependencies |
| backend/requirements-quant.txt | Optional quantitative dependencies |
| backend/alembic.ini | Migration configuration |

## 6. Explain the strategy engine with an example

Suppose a strategy compares EMA 20 with EMA 50. A bullish crossover occurs when the fast EMA was at or below the slow EMA on the preceding bar and is above it on the current bar. A buy action can then produce a signal. A crossover is an event, whereas a simple greater-than condition can remain true for many bars.

Read these functions in order:

1. parse_graph in parser.py: creates a representation of nodes and incoming connections.
2. validate_strategy_graph in validator.py: checks whether the graph is acceptable.
3. StrategyExecutor.__init__ in executor.py: validates, parses, normalizes parameters and prepares execution order.
4. StrategyExecutor.evaluate: gathers upstream outputs, evaluates each node, caches outputs by node ID and collects Signal objects.
5. ema in indicators.py and crosses_above in conditions.py: calculate the values and crossover condition.

Simple illustrative values: previous fast 99, previous slow 100; current fast 101, current slow 100.5. A bullish crossover is true. These numbers are an example, not recorded project results.

## 7. Backtest and paper flow

Backtest: select a saved strategy/version, symbol, timeframe, date range, capital and cost assumptions. The API calls the chosen engine, returns metrics, equity and trade history, and saves results. Signal timing and execution price depend on the engine. The documented simulator uses next-candle open for close-derived signals. Explain the specific engine you demonstrate.

Paper trading: a saved strategy is evaluated on newly closed candles. The paper engine processes simulated orders and updates virtual account records. The worker can run periodic checks. Fees, slippage and liquidity assumptions influence realism. Use a prepared paper account and avoid real-money operations in the demo.

## 8. Viva questions and short answers

1. **What is algorithmic trading?** Rule-based trading decisions generated from market data.
2. **What problem does AlgoFlow solve?** It makes strategy construction and experimentation accessible through visual blocks.
3. **What is the main contribution?** Combining visual strategy design with evaluation and simulated performance analysis.
4. **What is a node?** A graph element representing data, an indicator, a condition, an action or another operation.
5. **What is an edge?** A connection expressing a dependency between nodes.
6. **Why React?** Components make the interface reusable and responsive to state changes.
7. **Why TypeScript?** Types help catch mismatched data and component inputs during development.
8. **Why Vite?** It provides a fast development workflow and production builds.
9. **Why Zustand?** It lets the canvas and controls share strategy state.
10. **Why React Flow?** It provides interactive nodes, handles and edges.
11. **Why FastAPI?** It supports Python endpoints and typed request models.
12. **What is Pydantic?** It validates structured data against declared models.
13. **Why PostgreSQL?** It stores durable relational records such as strategies and results.
14. **What is SQLAlchemy?** A Python database toolkit used for models and database operations.
15. **What is Redis?** A fast in-memory data service used here for transient infrastructure.
16. **What is an API?** An interface through which the frontend requests backend operations and data.
17. **What is JSON?** A text format used to exchange structured graph and response data.
18. **What is OHLCV?** Open, high, low, close and volume for a candle interval.
19. **What is RSI?** A momentum indicator typically ranging from 0 to 100. Common reference levels are 30 and 70.
20. **SMA versus EMA?** SMA weights a window equally. EMA gives more weight to recent prices.
21. **What is MACD?** A momentum indicator based on the difference between two EMAs, often compared with a signal line.
22. **What is a crossover?** One series moves from one side of another to the other side.
23. **What is topological ordering?** Evaluating dependencies before the nodes that consume them.
24. **Why reject cycles?** A dependency cycle prevents the required ordering.
25. **What if an indicator lacks enough candles?** Some early values are unavailable during warm-up; they should not be treated as valid signals.
26. **What is backtesting?** Applying rules to historical data under specified execution assumptions.
27. **What is paper trading?** Simulating trades using virtual funds and market data.
28. **What is slippage?** The difference between expected and execution price.
29. **What is a trading fee?** A cost charged for a trade that reduces net returns.
30. **What is maximum drawdown?** The largest peak-to-trough decline in equity during the measured period.
31. **What is win rate?** Profitable closed trades divided by all closed trades.
32. **What is Sharpe ratio?** A measure of excess return relative to variability. Check the implementation's frequency convention before interpreting it.
33. **What is overfitting?** Choosing rules that fit historical noise and may fail on unseen data.
34. **What is look-ahead bias?** Using information that would not have been available at the decision time.
35. **What does FinBERT do?** Classifies financial text into positive, neutral and negative sentiment when configured.
36. **Does sentiment automatically drive trades?** The dashboard is informational; do not claim validated sentiment-based trading integration.
37. **Does the project guarantee profit?** No. Results depend on data, assumptions and market conditions.
38. **What if data is unavailable?** Explain the displayed error or unavailable state and use saved demo evidence.
39. **How did you test it?** Explain actual tests you ran, particularly graph validation, indicator behavior and simulated results.
40. **What did you personally build?** Name your real files, explain one function, a challenge and how you verified it.

## 9. Numerical practice

Illustrative only. Starting equity 10,000 and ending equity 10,500 gives (10,500 − 10,000) / 10,000 × 100 = 5% return. Six profitable closed trades out of ten gives 60% win rate. A decline from 12,000 to 10,800 is 10% drawdown.

## 10. Two-hour revision schedule

- 0–20 min: learn architecture, introduction and technology table.
- 20–45 min: read main.tsx, routes/index.tsx, StrategyCanvas.tsx, useStrategyStore.ts and api.ts.
- 45–75 min: read parser, validator, executor, indicators and conditions.
- 75–95 min: read backtest route, metrics, paper engine and sentiment files.
- 95–115 min: rehearse questions aloud and draw the architecture from memory.
- 115–120 min: check slides, charger and offline screenshots.

If you have a third hour, run the prepared demo, record actual settings and outputs, then rehearse with a teammate. Use the existing configured environment. The frontend development command is npm run dev and the build command is npm run build. Backend dependencies, database, Redis and optional model or quant packages may require the project's existing setup.

## 11. Demo order

Open dashboard, then Strategy Builder. Load a known template, explain nodes and edges, validate and save. Show an existing backtest result and explain its actual settings. Show a paper account and its virtual balance. Finish with limitations. Keep screenshots available if services or market data are unavailable. Never invent metrics.

## 12. How to answer when unsure

State the part you know, then identify the relevant file or limitation. Example: “The executor evaluates dependencies in order. I would check the selected engine before stating its exact fill assumptions.”

## 13. Show the examiner a feature end to end

### Dashboard

Open src/pages/DashboardPage.tsx. The component calls useApi with portfolio.get, strategies.list, paperTrading.getTrades and portfolio.performance. Each call returns data, loading and error values. The page can show a loading or empty state before displaying summaries. Follow portfolio.get into src/lib/api.ts, then find the matching endpoint in backend/app/api/routes/portfolio.py.

### Strategy builder

Open src/pages/StrategyBuilderPage.tsx to see the page wrapper. Then open src/features/strategy-builder/StrategyCanvas.tsx and find onDrop, onConnect, and the ReactFlow element. Open src/store/useStrategyStore.ts to show nodes, edges and isDirty. In the canvas, find validateGraph, create and update calls. Follow the API methods to backend/app/api/routes/strategies.py and then to the strategy engine.

### Paper trading

Open src/pages/PaperTradingPage.tsx. The selected account ID determines which account, position, performance and trade data are fetched. The act function handles start, pause, close, resume and tick actions. Follow the start method in src/lib/api.ts to backend/app/api/routes/paper_trading.py. Then inspect run_paper_trading_tick in backend/app/paper_trading/engine.py. The simulator handles fills and costs.

### Portfolio

Open src/pages/PortfolioPage.tsx. It requests the summary and performance data independently. The backend portfolio route supplies the data. Shared chart components render visualizations. Explain equity as cash plus the marked value of positions, subject to the account's accounting model.

### Sentiment

Open src/pages/SentimentPage.tsx. The symbol state drives the sentiment request. The page displays a gauge and headline information. Follow the backend sentiment route to the service and local_model.py. FinBERT needs a configured model and available news. Model confidence is not a probability of a profitable trade.

### Backtesting

Find backtest.run in src/lib/api.ts and the corresponding backend/app/api/routes/backtest.py. The request includes the strategy ID, symbol, timeframe, dates, starting capital, fees, slippage and engine. The route stores the result and returns metrics, equity points and trade history. Do not assume every feature has a dedicated page in the current router. Show the actual UI available in your running build.

## 14. Read one function aloud

In backend/app/strategy_engine/executor.py, explain StrategyExecutor.evaluate in five sentences.

1. It receives market context containing candle data.
2. It uses a prepared dependency order for graph nodes.
3. It gathers upstream outputs from a dictionary keyed by node ID.
4. It evaluates each node and stores the result.
5. It collects Signal objects and returns the list.

The constructor validates and prepares the graph. The evaluate method also checks validation. A signal is an instruction produced by strategy logic. The execution or simulation layer decides how it is filled.

## 15. Metrics and formulas

In backend/app/backtesting/metrics.py, compute_metrics calculates return using final value and starting capital. It uses a running maximum to calculate drawdown. It counts trade entries with a non-null P/L for trade statistics.

- Return percentage = (final equity − initial capital) / initial capital × 100.
- Drawdown percentage at a point = (peak equity − current equity) / peak equity × 100.
- Win rate = profitable closed trades / closed trades × 100.
- Profit factor = gross winning P/L / absolute gross losing P/L, when defined.
- EMA smoothing factor = 2 / (period + 1).

Check the implementation before describing Sharpe annualization. A metric can be unavailable when there are too few observations or no applicable trades.

## 16. Additional examiner follow-ups

**Why separate frontend and backend?** The browser handles interaction and presentation. The backend processes data, validates graphs and persists results.

**What is a component?** A reusable React function that returns UI elements.

**What is a hook?** A React mechanism for state and lifecycle behavior. useApi is our custom data-fetching hook.

**What is the difference between props and state?** Props are inputs passed to a component. State changes over time and can trigger rendering.

**Why use a shared store?** The canvas and its controls need a consistent view of the current graph.

**What is a REST endpoint?** A URL and HTTP method representing an API operation, such as requesting a strategy list.

**What is asynchronous processing?** A caller can await an operation such as a network request while other work proceeds.

**What is a database migration?** A versioned change to the database schema, managed here with Alembic.

**Why use pandas and NumPy?** They provide indexed series, arrays and numerical operations for candle calculations.

**What is a candle timeframe?** The interval summarized by one candle, such as one hour.

**What happens before an EMA is ready?** The indicator needs sufficient observations according to its implementation. Inspect warm-up values before accepting signals.

**Why include fees and slippage?** Ignoring costs can make simulated performance unrealistically favorable.

**Can a strategy with 90% win rate lose money?** Yes. A few large losses can exceed many small gains.

**How would you improve the project?** Evaluate on unseen periods, model execution more realistically, and measure data quality and operational reliability.

## 17. Personal contribution template

“I worked on [actual feature]. The main file was [path]. It receives [input], performs [processing], and returns or displays [output]. One difficulty was [real issue]. I verified the result using [actual test or demonstration].”

Fill this in from your own work. Each team member should prepare a separate answer.

# AlgoFlow — VTU External Evaluation Preparation

## 1. Your 60-second introduction

Good morning, respected examiner. Our project is AlgoFlow, a no-code algorithmic trading platform. The aim is to help users express trading rules visually using connected blocks, evaluate those rules on market data, and study their performance through backtesting and simulated trading. We built the interface using React and TypeScript, with FastAPI on the backend and PostgreSQL for persistent data. The strategy engine validates the graph, calculates indicators and evaluates conditions to produce trading signals. We also display portfolio metrics and news sentiment. Our paper-trading mode uses virtual funds, and our results depend on data quality and simulation assumptions. I will demonstrate the strategy builder and its outputs.

Use “I” for your own contribution. Never claim you personally implemented a module you did not write.

## 2. Booklet write-up (approximately two handwritten pages)

### Introduction

Algorithmic trading uses predefined rules to make trading decisions from market information. A conventional implementation often requires programming knowledge and makes it difficult for beginners to experiment with rules. AlgoFlow is a visual platform that lets users assemble a strategy by connecting indicator, condition and action blocks. Its objective is to make the strategy design and evaluation process easier to understand.

The platform includes a strategy builder, market-data processing, historical backtesting, paper trading and portfolio visualization. Users can inspect outputs such as simulated profit or loss, win rate and drawdown. A separate news sentiment dashboard summarizes financial headlines using FinBERT. The sentiment dashboard is informational and is not currently integrated into validated trading decisions. The project is an educational and experimental environment; results do not guarantee future returns.

### Methodology

First, the user creates a graph in the visual strategy builder. Each node has a type and parameters, such as an EMA period or an RSI threshold. Edges represent dependencies between nodes. The frontend sends the graph to the backend, where the graph structure and parameters are validated. Valid strategies can be saved as versions.

Market candles contain open, high, low, close and volume values. The indicator functions calculate values from these candles. The strategy engine evaluates nodes in dependency order. A condition can generate a buy or sell signal when its inputs satisfy the rule. For example, a fast EMA crossing above a slow EMA can generate a buy signal.

For backtesting, historical candles are processed using a selected simulation engine. The system records simulated fills and computes performance metrics. Close-derived signals are executed on the next candle open in the documented backtest flow. Fees and execution assumptions influence the outcome. In paper trading, a worker evaluates newly closed candles and maintains a virtual account. The account records positions, fills and performance. A saved strategy version is pinned to the account so later edits do not silently change its behavior.

### Block diagram

    User
      |
      v
    React visual strategy builder
      |
      v
    FastAPI backend → Graph validation and saved versions
      |                        |
      |                        v
      |                 PostgreSQL
      v
    Market candles → Indicator calculation
                           |
                           v
                    Condition evaluation
                           |
                           v
                    Trading signals
                           |
                +----------+----------+
                v                     v
            Backtesting          Paper simulation
                |                     |
                +----------+----------+
                           v
                Metrics and dashboard

### Results and outputs

The implemented interface presents a visual graph and allows strategy rules to be inspected and saved. Backtesting produces a simulated equity curve, trade history and metrics including return, win rate and maximum drawdown. Paper trading displays virtual balances and positions as simulated orders are processed. The sentiment page shows headline classifications with source information when the provider and model are available.

For the demonstration, record the actual symbol, timeframe, strategy, date range and metrics from your own run. Explain whether a trade was generated and why. If no trade occurred, describe the conditions and data window honestly. Historical performance cannot establish future profitability. Exchange data availability, fees, slippage and execution assumptions limit realism. Future work includes broader evaluation across market regimes and more realistic execution modeling.

## 3. PPT structure (8 slides)

1. Title — AlgoFlow, team names, USNs, guide and college. Fill in official details.
2. Problem — coding barrier, difficulty testing rules, risk of using real funds for experimentation.
3. Objectives — visual strategy creation, historical evaluation, virtual trading, performance visualization.
4. Architecture — draw the block diagram above. Explain frontend, backend, database and market data.
5. Methodology — graph → validation → indicators → conditions → signals → simulation → metrics.
6. Implementation — React/TypeScript, React Flow, FastAPI/Python, PostgreSQL, Redis, VectorBT/Backtrader. Mention each role.
7. Results — add screenshots of your actual builder, backtest and paper account. Include measured settings and metrics.
8. Conclusion and future scope — working prototype, limitations, improvements. End with questions.

Suggested timing for a five-minute talk is 30 seconds each for slides 1–3, 60 seconds for architecture, 60 seconds for methodology, 45 seconds for implementation and 45 seconds for results/conclusion. Adjust to the examiner's time.

## 4. Live demo sequence

1. Open the app and show the dashboard. Have a saved strategy and a completed backtest ready.
2. Open Strategy Builder and load EMA Trend Crossover. Point to EMA 20, EMA 50, crossing conditions and buy/sell actions.
3. Explain a crossover with an example. If fast EMA was below or equal to slow EMA and becomes above it, a bullish crossover can trigger.
4. Show validation and saving a strategy version.
5. Open an existing backtest result if available. Explain the equity curve, return, drawdown and closed-trade win rate.
6. Show a paper account and its virtual balance, positions and trade history. Explain that it uses simulated fills.
7. If internet or data fails, show saved screenshots and explain the limitation. Do not invent results.

Keep a local screenshot backup and test the exact workflow tonight. Backend services and market data access may be needed. Use your existing configured environment. Avoid initiating real trades during the demonstration.

## 5. Code walkthrough

- `src/features/strategy-builder/StrategyCanvas.tsx` — interactive graph UI.
- `src/features/strategy-builder/templates.json` — example graph definitions and parameters.
- `src/store/useStrategyStore.ts` — builder state.
- `backend/app/strategy_engine/parser.py` — converts graph input into an internal representation.
- `backend/app/strategy_engine/validator.py` — checks graph validity.
- `backend/app/strategy_engine/executor.py` — evaluates nodes in dependency order and collects signals.
- `backend/app/strategy_engine/indicators.py` — indicator calculations.
- `backend/app/backtesting/metrics.py` — return, drawdown, win rate and other metrics.
- `backend/app/paper_trading/simulator.py` — simulated fills, fees and slippage.
- `backend/app/paper_trading/worker.py` — background processing.
- `backend/app/sentiment/local_model.py` — local model inference support.

Open these files tonight. Pick one function you personally understand and practice explaining its inputs, processing and outputs. In executor.py, node outputs are stored by node ID, upstream outputs become inputs, and Signal objects are collected. Graph validation prevents invalid strategies from executing.

## 6. Likely viva questions

**What is algorithmic trading?** Trading decisions are generated using explicit rules and market data.

**What is novel about your project?** We combine visual rule construction, evaluation and simulated performance analysis in one interface. Avoid claiming the underlying indicators are new.

**Why React Flow?** It provides interactive nodes and edges for the visual graph.

**Why FastAPI?** It provides Python API endpoints and typed request models, which fit the numerical backend.

**Why PostgreSQL?** It stores persistent records such as strategies, versions and trading accounts.

**Why Redis?** It supports caching and transient event delivery. PostgreSQL is the source of truth.

**What is OHLCV?** Open, high, low, close and volume for a time interval.

**What is RSI?** A momentum indicator usually ranging from 0 to 100. Common thresholds are 30 and 70. A low RSI alone does not guarantee a profitable buy.

**SMA versus EMA?** SMA averages a fixed window equally. EMA gives greater weight to recent observations.

**What is MACD?** The difference between two EMAs, commonly compared with a signal line to assess momentum.

**What is backtesting?** Evaluating rules against historical data under explicit execution assumptions.

**What is paper trading?** Simulating orders with virtual funds using market data.

**What is slippage?** The difference between an expected price and the execution price. The paper simulator applies a configurable adverse adjustment.

**What is drawdown?** A decline from a previous equity peak. Maximum drawdown is the largest such decline over the period.

**What is win rate?** Winning closed trades divided by all closed trades, multiplied by 100. It does not alone measure profitability.

**What is Sharpe ratio?** A return-to-variability measure. This backtest metric implementation reports a per-bar ratio, so do not call it annualized.

**What is overfitting?** Tuning rules too closely to historical data so they may perform poorly on unseen data. Test on held-out periods and different conditions.

**What is a topological order?** An ordering in which a node's dependencies are evaluated before that node.

**What happens if a graph is invalid?** The backend rejects execution and returns validation information.

**How does FinBERT help?** It classifies financial headlines into positive, neutral and negative probabilities. The dashboard aggregates evidence. It is not currently validated as a trading signal.

**Does this execute real trades?** Production execution is disabled. Local paper trading uses simulated fills. Binance Futures Demo is a separate exchange-hosted simulation requiring demo credentials and acceptance testing.

**What if the market data is unavailable?** The system reports unavailability or blocks processing instead of inventing market prices.

**What are limitations?** Historical results depend on market regime and execution assumptions. Sentiment is not integrated into paper decisions, and simulated fills cannot fully reproduce real market liquidity.

**What did you personally contribute?** State the actual files or features you worked on, one challenge, how you resolved it and how you verified it.

## 7. Practice an example calculation

Suppose a virtual account starts at 10,000 and ends at 10,500. Return = (10,500 − 10,000) / 10,000 × 100 = 5%. If 6 of 10 closed trades are profitable, win rate = 60%. If equity falls from 12,000 to 10,800, that decline is 10%. These are illustrative numbers only, not measured project results.

## 8. Tonight and tomorrow

Tonight: rehearse your introduction aloud, fill in team contributions, run the demo, capture actual outputs, review the code paths and practice the questions. Each member should explain the entire flow and their own work. Keep slides and screenshots available offline.

Tomorrow: formal outfit with blazer, formal footwear, no jeans, hall ticket, college ID, charged laptop and charger. Carry the booklet and presentation locally. Speak politely, explain a diagram step by step and acknowledge uncertainty honestly. If asked something unfamiliar, say what you know and offer to trace the relevant part.

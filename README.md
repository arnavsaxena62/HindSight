# HindSight

A backtesting workbench for people who want to write their own trading strategies in Python, then inspect the results in a browser.

Most backtesting tools ask you to learn a proprietary rule language, work inside a closed platform, or depend on vendor firmware. Here your strategy is ordinary Python code: you decide how entries and exits are generated from price data, and the engine handles portfolio simulation, metrics, and reporting.

## Quick start

Run a backtest:

```bash
cd python
uv sync
uv run python main.py
```

Pick a strategy, adjust its parameters, and a run is written to `python/runs/`. Price data is downloaded from Yahoo Finance and cached in `python/data_cache/`.

Start the viewer:

```bash
cd app
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`). The viewer reads runs and cached prices directly from `../python/`, so no export or copy step is needed.

For a production build, use `npm run build` and `npm run preview`.

## Writing a strategy

Add a file to `python/strategies/`, subclass `BaseStrategy`, and implement `strategy(ohlcv)`:

```python
from .base import BaseStrategy


class MyStrategy(BaseStrategy):
    def __init__(self):
        super().__init__(name="My Strategy", params={"window": 20})

    def strategy(self, ohlcv):
        entries = ...
        exits = ...
        return entries.fillna(False), exits.fillna(False)
```

`ohlcv` is a DataFrame of Open/High/Low/Close/Volume with one column per symbol. Return two boolean DataFrames of the same shape: `entries` and `exits`. Strategies are discovered automatically from the `strategies` package.

## Layout

- `python/main.py` — interactive runner
- `python/strategies/` — your strategy code
- `python/datacache.py` — price download and disk cache
- `python/export_run.py` — metrics and run JSON output
- `python/runs/` — generated results
- `app/` — React + Vite viewer

## Screenshots

Drop screenshots into `docs/screenshots/` using these filenames to display them here.

| View | Preview |
| --- | --- |
| Overview | ![Overview](docs/screenshots/overview.png) |
| Returns | ![Returns](docs/screenshots/returns.png) |
| Symbols | ![Symbols](docs/screenshots/symbols.png) |
| Trades | ![Trades](docs/screenshots/trades.png) |

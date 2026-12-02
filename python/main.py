import pkgutil
import importlib
import inspect

import pandas as pd
import vectorbt as vbt
import questionary
from rich.console import Console
from rich.panel import Panel

from strategies.base import BaseStrategy
from datacache import get_prices, get_ohlcv
from export_run import export_run



console = Console()

GREEN = "#22c55e"
GREEN_DARK = "#15803d"
GREEN_LIGHT = "#86efac"
LIME = "#a3e635"
TEXT = "#f8fafc"
MUTED = "#94a3b8"

PROMPT_MARK = "›"

PROMPT_STYLE = questionary.Style([
    ("qmark", f"fg:{LIME} bold"),
    ("question", f"fg:{TEXT} bold"),
    ("answer", f"fg:{GREEN_LIGHT} bold"),
    ("pointer", f"fg:{LIME} bold"),
    ("highlighted", f"fg:{LIME} bold"),
    ("selected", f"fg:{GREEN_LIGHT} bold"),
    ("instruction", f"fg:{MUTED}"),
    ("text", f"fg:{TEXT}"),
    ("disabled", f"fg:{MUTED} italic"),
])


def section(title: str):
    console.print(
        f"\n[bold {TEXT} on {GREEN_DARK}] {title.upper()} [/]"
    )


def banner():
    console.print(
        Panel.fit(
            f"[bold {GREEN_LIGHT}]VECTORBT BACKTEST ENGINE[/]\n"
            f"[{MUTED}]Strategy discovery · data loading · portfolio analysis[/]",
            border_style=GREEN,
            padding=(1, 4),
        )
    )
# ============================================================
# SETTINGS
# ============================================================

SYMBOLS = ["AAPL", "MSFT", "AMZN","GOOG", "META", "NVDA", "JPM", "XOM"]

BENCHMARK = "SPY"

START = "2020-11-23"
END = "2026-11-23"

CAPITAL = 1_000_000
FEES = 0.001
RF = 0.0381


# ============================================================
# STRATEGY DISCOVERY
# ============================================================


def discover_strategies():

    strategies = []

    package = importlib.import_module("strategies")

    for _, module_name, _ in pkgutil.iter_modules(package.__path__):
        if module_name == "base":
            continue

        module = importlib.import_module(f"strategies.{module_name}")

        for _, cls in inspect.getmembers(module, inspect.isclass):
            if (
                issubclass(cls, BaseStrategy)
                and cls is not BaseStrategy
                and cls.__module__ == module.__name__
            ):
                strategies.append(cls())

    return strategies


# ============================================================
# STRATEGY SELECTION
# ============================================================

# def section(title: str):
#     console.rule(f"[bold cyan]{title.upper()}[/bold cyan]", style="bright_blue")
    



def prompt_parameter(param: str, default):
    """Prompt for one strategy parameter and preserve its original type."""

    # bool must be checked before int because bool subclasses int.
    if isinstance(default, bool):
        value = questionary.select(
            f"{param}:",
            choices=[
                questionary.Choice("Enabled", value=True),
                questionary.Choice("Disabled", value=False),
            ],
            default="Enabled" if default else "Disabled",
            qmark=PROMPT_MARK,
            style=PROMPT_STYLE,
        ).ask()

        if value is None:
            print("Backtest cancelled.")
            raise SystemExit(0)

        return value

    def validate(value: str):
        if not value.strip():
            return True

        try:
            if isinstance(default, int):
                int(value)
            elif isinstance(default, float):
                float(value)

            return True
        except ValueError:
            expected = "an integer" if isinstance(default, int) else "a number"
            return f"Enter {expected}."

    raw = questionary.text(
        f"{param}:",
        default=str(default),
        validate=validate,
        qmark=PROMPT_MARK,
        style=PROMPT_STYLE,
    ).ask()

    if raw is None:
        print("Backtest cancelled.")
        raise SystemExit(0)

    raw = raw.strip()

    if isinstance(default, int):
        return int(raw)

    if isinstance(default, float):
        return float(raw)

    return raw
def select_strategy(strategies: list[BaseStrategy]) -> BaseStrategy:
    if not strategies:
        raise RuntimeError("No strategies found!")

    section("AVAILABLE STRATEGIES")

    selected = questionary.select(
        "Select a strategy",
        choices=[
            questionary.Choice(title=strategy.name, value=strategy)
            for strategy in strategies
        ],
        qmark=PROMPT_MARK,
        style=PROMPT_STYLE,
        use_shortcuts=True,
        use_indicator=True,
    ).ask()

    if selected is None:
        print("Backtest cancelled.")
        raise SystemExit(0)

    print(f"Selected: {selected.name}")
    section("PARAMETERS")

    for param, default in selected.params.items():
        selected.params[param] = prompt_parameter(param, default)

    section("CONFIGURATION")
    print(f"Strategy: {selected.name}")

    for key, value in selected.params.items():
        print(f"  {key:<20} {value}")

    print()

    confirmed = questionary.confirm(
        "Run this backtest",
        default=True,
        qmark=PROMPT_MARK,
        style=PROMPT_STYLE,
    ).ask()

    if not confirmed:
        print("Backtest cancelled.")
        raise SystemExit(0)

    return selected
# ============================================================
# DATA RETRIEVAL
# ============================================================


def load_data():

    print("Loading stock data...")

    # Load OHLC data for all symbols
    ohlcv = get_ohlcv(SYMBOLS, START, END)

    # Load benchmark data
    bench = get_prices(BENCHMARK, START, END)[BENCHMARK]

    return ohlcv, bench


# ============================================================
# BACKTEST ENGINE
# ============================================================


def run_backtest(selected, ohlcv, bench):

    print("Generating trading signals...")

    entries, exits = selected.strategy(ohlcv)

    print("Building portfolio...")

    pf = vbt.Portfolio.from_signals(
        ohlcv["Close"],
        entries,
        exits,
        init_cash=CAPITAL,
        size=CAPITAL / len(SYMBOLS),
        size_type="value",
        fees=FEES,
        freq="1D",
        group_by=True,
        cash_sharing=True,
    )

    section("PERFORMANCE")

    print(
        pf.stats(
            settings=dict(
                year_freq="252 days", risk_free=RF / 252, required_return=RF / 252
            )
        )
    )

    # ========================================================
    # EXPORT
    # ========================================================

    export_run(
        pf,
        name=f"{selected.name} {' '.join(map(str, selected.params.values()))}",
        strategy=selected.name,
        benchmark_close=bench,
        benchmark_name=BENCHMARK,
        params=selected.params,
        rf=RF,
    )

    print("Backtest completed successfully!")

    return pf


# ============================================================
# MAIN
# ============================================================


def main():

    banner()

    strategies = discover_strategies()

    print(f"Discovered {len(strategies)} strategies.")

    selected = select_strategy(strategies)

    ohlcv, bench = load_data()

    pf = run_backtest(selected, ohlcv, bench)

    return pf


if __name__ == "__main__":
    main()

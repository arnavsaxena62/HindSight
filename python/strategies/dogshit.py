# strategies/dogshit.py
from .base import BaseStrategy


class Dogshit(BaseStrategy):
    def __init__(self, threshold=0.0):
        super().__init__(
            name="dogshit",
            params={"threshold": threshold},
        )

    def strategy(self, ohlcv) -> tuple:
        """
        Takes a dict of wide DataFrames with keys Open, High, Low, Close, Volume.
        Each DataFrame has dates as rows and symbols as columns.

        Returns:
            entries: Boolean DataFrame
            exits: Boolean DataFrame
        """
        t = self.params["threshold"]
        ret = ohlcv["Close"].pct_change()

        # buy after the stock already went up, sell after it already went down
        entries = ret > t
        exits = ret < -t

        return entries, exits
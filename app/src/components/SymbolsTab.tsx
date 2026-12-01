import { useEffect, useMemo, useState } from 'react'
import { Chart, type ChartData, type Shade } from './Chart'
import type { Run, Trade } from '../types/run'
import { cls, dateFromSecs, num, pct, spct, usd } from '../lib/format'
import { loadPrices, type PriceSeries } from '../lib/prices'

interface SymbolsTabProps {
  run: Run
}

interface Stat {
  label: string
  value: string
  sub?: string
  color?: string
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

const WIN_COLOR = 'rgba(46,204,113,0.08)'
const LOSS_COLOR = 'rgba(229,72,77,0.12)'
const WIN_EDGE = 'rgba(46,204,113,0.65)'
const LOSS_EDGE = 'rgba(229,72,77,0.75)'

function mergeRanges(ranges: [number, number][]): [number, number][] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [from, to] of sorted) {
    const last = merged[merged.length - 1]
    if (last && from <= last[1]) last[1] = Math.max(last[1], to)
    else merged.push([from, to])
  }
  return merged
}

function buildShades(prices: PriceSeries, trades: Trade[]): Shade[] {
  const first = prices.t[0]
  const last = prices.t[prices.t.length - 1]
  const wins: [number, number][] = []
  const losses: [number, number][] = []

  for (const t of trades) {
    const from = Date.parse(`${t.entry}T00:00:00Z`) / 1000
    const to = Date.parse(`${t.exit}T00:00:00Z`) / 1000
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue
    const a = Math.max(Math.min(from, to), first)
    const b = Math.min(Math.max(from, to), last)
    if (b <= a) continue
    ;(t.pnl >= 0 ? wins : losses).push([a, b])
  }

  return [
    ...mergeRanges(wins).map(([from, to]) => ({ from, to, color: WIN_COLOR, edge: WIN_EDGE })),
    ...mergeRanges(losses).map(([from, to]) => ({ from, to, color: LOSS_COLOR, edge: LOSS_EDGE })),
  ]
}

function statsFor(symbol: string, run: Run, dates: string[]): Stat[] {
  const trades = run.trades.filter((t) => t.symbol === symbol)
  const closed = trades.filter((t) => t.status.toLowerCase() === 'closed')
  const wins = closed.filter((t) => t.pnl > 0)
  const losses = closed.filter((t) => t.pnl < 0)
  const avgWin = mean(wins.map((t) => t.pnl))
  const avgLoss = mean(losses.map((t) => t.pnl))
  const pnl = trades.reduce((a, t) => a + t.pnl, 0)
  const totalPnl = run.trades.reduce((a, t) => a + t.pnl, 0)
  const share = totalPnl !== 0 ? pnl / totalPnl : null
  const winRate = closed.length ? wins.length / closed.length : null
  const avgHold = mean(closed.map((t) => (Date.parse(t.exit) - Date.parse(t.entry)) / 86400000))
  const avgRet = mean(closed.map((t) => t.ret))
  const best = closed.length ? Math.max(...closed.map((t) => t.pnl)) : null
  const worst = closed.length ? Math.min(...closed.map((t) => t.pnl)) : null
  const openCount = trades.filter((t) => t.status.toLowerCase() === 'open').length

  let timeInMarket: number | null = null
  if (dates.length && trades.length) {
    let covered = 0
    for (const day of dates) {
      if (trades.some((t) => day >= t.entry && day <= t.exit)) covered++
    }
    timeInMarket = covered / dates.length
  }

  return [
    {
      label: 'PnL contribution',
      value: usd(pnl),
      sub: share == null ? 'of total' : `${pct(share, 1)} of total`,
      color: cls(pnl),
    },
    { label: 'Win rate', value: pct(winRate, 1), sub: `${wins.length} / ${closed.length}` },
    { label: 'Trades', value: String(closed.length), sub: openCount ? `${openCount} open` : undefined },
    { label: 'Avg hold', value: avgHold == null ? '-' : `${num(avgHold, 1)}d` },
    { label: 'Avg return', value: spct(avgRet), color: cls(avgRet) },
    {
      label: 'Avg win / avg loss',
      value: avgWin != null && avgLoss != null && avgLoss !== 0 ? `${num(Math.abs(avgWin / avgLoss), 2)}x` : '-',
      sub: `${usd(avgWin)} / ${usd(avgLoss)}`,
    },
    { label: 'Best trade', value: usd(best), color: 'pos' },
    { label: 'Worst trade', value: usd(worst), color: 'neg' },
    { label: 'Time in market', value: pct(timeInMarket, 1) },
  ]
}

function markerSeries(prices: PriceSeries, trades: Trade[]) {
  const entries: (number | null)[] = Array(prices.t.length).fill(null)
  const exits: (number | null)[] = Array(prices.t.length).fill(null)
  const indexByDate = new Map(prices.t.map((sec, i) => [dateFromSecs(sec), i]))

  for (const t of trades) {
    const a = indexByDate.get(t.entry)
    if (a !== undefined) entries[a] = prices.close[a]
    const b = indexByDate.get(t.exit)
    if (b !== undefined) exits[b] = prices.close[b]
  }

  return { entries, exits }
}

export function SymbolsTab({ run }: SymbolsTabProps) {
  const [prices, setPrices] = useState<Record<string, PriceSeries>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setErrors({})

    Promise.all(run.symbols.map(async (symbol) => {
      try {
        return [symbol, await loadPrices(symbol, run.start, run.end)] as const
      } catch (e) {
        return [symbol, e instanceof Error ? e.message : String(e)] as const
      }
    })).then((results) => {
      if (cancelled) return
      const loaded: Record<string, PriceSeries> = {}
      const failed: Record<string, string> = {}
      for (const [symbol, value] of results) {
        if (typeof value === 'string') failed[symbol] = value
        else loaded[symbol] = value
      }
      setPrices(loaded)
      setErrors(failed)
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [run.id, run.symbols, run.start, run.end])

  const chartData = useMemo(() => {
    const out: Record<string, ChartData> = {}
    for (const symbol of run.symbols) {
      const price = prices[symbol]
      if (!price) continue
      const trades = run.trades.filter((t) => t.symbol === symbol)
      out[symbol] = { t: price.t, close: price.close, ...markerSeries(price, trades) }
    }
    return out
  }, [prices, run.trades, run.symbols])

  const chartShades = useMemo(() => {
    const out: Record<string, Shade[]> = {}
    for (const symbol of run.symbols) {
      const price = prices[symbol]
      if (!price) continue
      out[symbol] = buildShades(price, run.trades.filter((t) => t.symbol === symbol))
    }
    return out
  }, [prices, run.trades, run.symbols])

  if (loading) return <div className="err">Loading prices…</div>

  return (
    <div className="sym-grid">
      {run.symbols.map((symbol) => {
        const price = prices[symbol]
        const dates = price ? price.t.map(dateFromSecs) : []
        const stats = statsFor(symbol, run, dates)
        const data = chartData[symbol]

        return (
          <div className="sym-card" key={symbol}>
            {price && data ? (
              <Chart
                title={`${symbol} CLOSE`}
                height={200}
                data={data}
                shades={chartShades[symbol]}
                series={[
                  { n: 'Close', k: 'close', c: '#f5a623' },
                  { n: 'Entry', k: 'entries', c: '#2ecc71', points: true, legend: false },
                  { n: 'Exit', k: 'exits', c: '#e5484d', points: true, legend: false },
                ]}
                fmt={usd}
                kf={usd}
              />
            ) : (
              <div className="box">
                <h3>{symbol}</h3>
                <div className="err">{errors[symbol] ?? 'No price data'}</div>
              </div>
            )}
            <div className="box sym-stats">
              {stats.map((s) => (
                <div className="sym-stat" key={s.label}>
                  <small className="sym-label">{s.label}</small>
                  <div className="sym-value">
                    <span className={s.color ?? ''}>{s.value}</span>
                    {s.sub && <small>{s.sub}</small>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

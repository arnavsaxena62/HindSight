export interface PriceSeries {
  t: number[]
  close: number[]
}

const cache = new Map<string, PriceSeries>()

export async function loadPrices(symbol: string, start: string, end: string): Promise<PriceSeries> {
  const key = `${symbol}:${start}:${end}`
  const cached = cache.get(key)
  if (cached) return cached

  const res = await fetch(`prices/${encodeURIComponent(symbol)}.csv`, {
    headers: { Accept: 'text/csv' },
  })
  if (!res.ok) throw new Error(`${symbol}: HTTP ${res.status}`)

  const text = await res.text()
  const lines = text.trim().split(/\r?\n/)
  const t: number[] = []
  const close: number[] = []

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',')
    if (cols.length < 5) continue
    const day = cols[0]
    if (day < start || day > end) continue
    const value = Number(cols[4])
    if (!Number.isFinite(value)) continue
    const stamp = Date.parse(`${day}T00:00:00Z`)
    if (!Number.isFinite(stamp)) continue
    t.push(Math.floor(stamp / 1000))
    close.push(value)
  }

  if (t.length === 0) throw new Error(`${symbol}: no prices in range`)

  const result = { t, close }
  cache.set(key, result)
  return result
}

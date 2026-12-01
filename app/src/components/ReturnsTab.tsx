import type { NullableNumber, PeriodicReturns, Run } from '../types/run'
import { cls, spct } from '../lib/format'

interface ReturnsTabProps {
  run: Run
}

type SeriesKey = 'strategy' | 'bench' | 'excess'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

interface Row {
  year: string
  months: (NullableNumber | null)[]
  yearValue: NullableNumber | null
}

const SERIES: { key: SeriesKey; label: string }[] = [
  { key: 'strategy', label: 'STRATEGY MONTHLY RETURNS' },
  { key: 'bench', label: 'BENCHMARK MONTHLY RETURNS' },
  { key: 'excess', label: 'EXCESS MONTHLY RETURNS' },
]

function buildRows(monthly: PeriodicReturns | undefined, yearly: PeriodicReturns | undefined, key: SeriesKey): Row[] {
  const byYear = new Map<string, (NullableNumber | null)[]>()

  monthly?.period.forEach((p, i) => {
    const [year, mm] = p.split('-')
    const month = Number(mm) - 1
    if (!year || month < 0 || month > 11) return
    let cells = byYear.get(year)
    if (!cells) {
      cells = Array<NullableNumber | null>(12).fill(null)
      byYear.set(year, cells)
    }
    cells[month] = monthly[key][i] ?? null
  })

  const yearValues = new Map<string, NullableNumber | null>()
  yearly?.period.forEach((p, i) => {
    yearValues.set(p.slice(0, 4), yearly[key][i] ?? null)
  })

  const years = new Set([...byYear.keys(), ...yearValues.keys()])
  return [...years].sort().map((year) => ({
    year,
    months: byYear.get(year) ?? Array<NullableNumber | null>(12).fill(null),
    yearValue: yearValues.get(year) ?? null,
  }))
}

function toneClass(v: NullableNumber | null) {
  return v == null || Math.abs(v) < 0.00005 ? '' : cls(v)
}

function cellStyle(v: NullableNumber | null, cap: number) {
  if (v == null || !Number.isFinite(v) || Math.abs(v) < 0.00005) return { background: 'rgba(255,255,255,.02)' }
  const strength = Math.min(Math.abs(v) / cap, 1)
  const alpha = 0.1 + strength * 0.4
  return { background: v >= 0 ? `rgba(46,204,113,${alpha})` : `rgba(229,72,77,${alpha})` }
}

function Heatmap({ title, rows, cap }: { title: string; rows: Row[]; cap: number }) {
  return (
    <div className="box">
      <h3>{title}</h3>
      <div className="wrap">
        <table className="heat">
          <thead>
            <tr>
              <th>Year</th>
              {MONTHS.map((m) => <th key={m}>{m}</th>)}
              <th className="heat-gap" />
              <th>Year</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year}>
                <td className="heat-year">{row.year}</td>
                {row.months.map((v, i) => (
                  <td key={i} className={toneClass(v)} style={cellStyle(v, 0.1)}>
                    {v == null ? '' : spct(v)}
                  </td>
                ))}
                <td className="heat-gap" />
                <td className={toneClass(row.yearValue)} style={cellStyle(row.yearValue, cap)}>
                  {row.yearValue == null ? '' : spct(row.yearValue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ReturnsTab({ run }: ReturnsTabProps) {
  if (!run.monthly && !run.yearly) {
    return <div className="err">No monthly or yearly returns data in this run.</div>
  }

  return (
    <>
      {SERIES.map((s) => (
        <Heatmap
          key={s.key}
          title={s.label}
          rows={buildRows(run.monthly, run.yearly, s.key)}
          cap={0.4}
        />
      ))}
    </>
  )
}

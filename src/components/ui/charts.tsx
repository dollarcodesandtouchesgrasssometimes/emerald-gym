import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * Lightweight, dependency-free charts for dashboards. Each chart has a visible design
 * and a hidden data table, so screen-reader users get the same numbers.
 * When Analytics needs axes, tooltips or zooming, add a chart library behind these
 * same props rather than changing every screen.
 */

export interface ChartSeries {
  key: string
  label: string
  /** A Tailwind background class from the chart tokens, e.g. 'bg-chart-1'. */
  colorClass: string
}

export interface BarChartDatum {
  label: string
  values: Record<string, number>
}

interface BarChartProps {
  data: BarChartDatum[]
  series: ChartSeries[]
  formatValue: (value: number) => string
  /** One-sentence summary for screen readers. */
  summary: string
  className?: string
  /** Tighter spacing for many bars (e.g. 14 days or 24 hours). Labels show every few bars. */
  dense?: boolean
}

export function BarChart({ data, series, formatValue, summary, className, dense = false }: BarChartProps) {
  const labelEvery = dense ? Math.ceil(data.length / 7) : 1
  const max = Math.max(1, ...data.flatMap((datum) => series.map((item) => datum.values[item.key] ?? 0)))

  return (
    <figure className={className}>
      <div role="img" aria-label={summary} className={cn('flex h-48 items-end', dense ? 'gap-1 sm:gap-1.5' : 'gap-3 sm:gap-5')}>
        {data.map((datum, index) => (
          <div key={datum.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-1">
              {series.map((item) => {
                const value = datum.values[item.key] ?? 0
                return (
                  <div
                    key={item.key}
                    title={`${datum.label} · ${item.label}: ${formatValue(value)}`}
                    className={cn('w-full max-w-7 rounded-t-sm transition-[height]', item.colorClass)}
                    style={{ height: `${(value / max) * 100}%`, minHeight: value > 0 ? 2 : 0 }}
                  />
                )
              })}
            </div>
            <span className={cn('mt-2 truncate text-center text-xs text-muted-foreground', index % labelEvery !== 0 && 'invisible')}>{datum.label}</span>
          </div>
        ))}
      </div>

      {series.length > 1 && (
        <figcaption className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
          {series.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-sm', item.colorClass)} aria-hidden="true" />
              {item.label}
            </span>
          ))}
        </figcaption>
      )}

      {/* A table ignores width: 1px, so the wrapper is what hides it. */}
      <div className="sr-only">
      <table>
        <caption>{summary}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((item) => (
              <th key={item.key} scope="col">{item.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((datum) => (
            <tr key={datum.label}>
              <th scope="row">{datum.label}</th>
              {series.map((item) => (
                <td key={item.key}>{formatValue(datum.values[item.key] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  )
}

interface LineChartProps {
  points: { label: string; value: number }[]
  formatValue: (value: number) => string
  summary: string
  className?: string
}

/** Single-series trend line, e.g. body weight over time. */
export function LineChart({ points, formatValue, summary, className }: LineChartProps) {
  const values = points.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? 50 : (index / (points.length - 1)) * 100,
    // Leave 10% headroom top and bottom so the line never touches the edges.
    y: 90 - ((point.value - min) / range) * 80,
  }))
  const path = coordinates.map(({ x, y }) => `${x},${y}`).join(' ')

  return (
    <figure className={className}>
      <div role="img" aria-label={summary} className="relative h-32">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible text-chart-1">
          <polyline points={`0,100 ${path} 100,100`} className="fill-current opacity-10" stroke="none" />
          <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
      {/* A table ignores width: 1px, so the wrapper is what hides it. */}
      <div className="sr-only">
      <table>
        <caption>{summary}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.label}>
              <th scope="row">{point.label}</th>
              <td>{formatValue(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  )
}

interface ProgressRingProps {
  value: number
  max: number
  /** Accessible name, e.g. "Calories". */
  label: string
  /** Text in the middle. */
  children?: ReactNode
  size?: number
  colorClass?: string
}

/** Circular progress towards a daily target (calories, water). */
export function ProgressRing({ value, max, label, children, size = 112, colorClass = 'text-primary' }: ProgressRingProps) {
  const ratio = Math.min(1, Math.max(0, value / max))
  const radius = 42
  const circumference = 2 * Math.PI * radius

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="9" className="stroke-muted" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          className={cn('transition-[stroke-dashoffset] duration-500', colorClass)}
        />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  )
}

interface ProgressBarProps {
  value: number
  max: number
  label: string
  colorClass?: string
}

export function ProgressBar({ value, max, label, colorClass = 'bg-primary' }: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, (value / max) * 100))
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)} className="h-2 overflow-hidden rounded-full bg-muted">
      <div className={cn('h-full rounded-full transition-[width] duration-500', colorClass)} style={{ width: `${percent}%` }} />
    </div>
  )
}

interface TrendChartProps {
  points: { label: string; value: number }[]
  formatValue: (value: number) => string
  summary: string
  className?: string
}

/**
 * Large area trend with a soft glow, light grid and the latest value marked. Starts at zero
 * so changes are not exaggerated. The chart wipes in once (motion-safe only).
 */
export function TrendChart({ points, formatValue, summary, className }: TrendChartProps) {
  const max = Math.max(1, ...points.map((point) => point.value)) * 1.15
  const coordinates = points.map((point, index) => ({ x: points.length === 1 ? 50 : (index / (points.length - 1)) * 100, y: 100 - (point.value / max) * 100 }))
  // Smooth curve through the points (monotone-ish cubic with horizontal tangents).
  const line = coordinates.map(({ x, y }, index) => {
    if (index === 0) return `M${x},${y}`
    const previous = coordinates[index - 1]!
    const mid = (previous.x + x) / 2
    return `C${mid},${previous.y} ${mid},${y} ${x},${y}`
  }).join(' ')
  const last = coordinates[coordinates.length - 1]
  const lastPoint = points[points.length - 1]

  return (
    <figure className={className}>
      <div role="img" aria-label={summary} className="relative h-56 sm:h-64">
        <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
          {[0, 1, 2, 3].map((line) => (
            <span key={line} className="border-t border-dashed border-border/70" />
          ))}
        </div>
        <span className="absolute top-0 left-0 -translate-y-1/2 bg-card pr-2 text-[0.68rem] text-muted-foreground tabular-nums" aria-hidden="true">
          {formatValue(max)}
        </span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible text-chart-1 motion-safe:animate-reveal" aria-hidden="true">
          <defs>
            <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.2" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {coordinates.length > 1 && <path d={`${line} L100,100 L0,100 Z`} fill="url(#trend-fill)" />}
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" className="[filter:drop-shadow(0_6px_12px_currentColor)]" />
        </svg>
        {last && lastPoint && (
          <span className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ left: `${last.x}%`, top: `${last.y}%` }} aria-hidden="true">
            <span className="absolute size-6 rounded-full bg-chart-1/20" />
            <span className="size-3 rounded-full border-2 border-card bg-chart-1" />
          </span>
        )}
      </div>
      <div className="mt-3 flex justify-between text-[0.68rem] font-medium text-muted-foreground" aria-hidden="true">
        {points.map((point, index) => (
          <span key={point.label} className={cn(index % 2 === 1 && 'hidden sm:inline')}>{point.label}</span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>{summary}</caption>
          <tbody>
            {points.map((point) => (
              <tr key={point.label}>
                <th scope="row">{point.label}</th>
                <td>{formatValue(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

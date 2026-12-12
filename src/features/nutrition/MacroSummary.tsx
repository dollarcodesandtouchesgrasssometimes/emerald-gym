import { ProgressBar, ProgressRing } from '@/components/ui'
import type { Macros } from '@/domain/nutrition'
import { formatNumber } from '@/lib/format'

interface MacroSummaryProps {
  totals: Macros
  targets: Macros
  /** e.g. "eaten" or "planned". */
  verb?: string
}

/** Calories ring plus protein, carbohydrate and fat bars against the member's targets. */
export function MacroSummary({ totals, targets, verb = 'eaten' }: MacroSummaryProps) {
  const remaining = targets.calories - totals.calories
  return (
    <div className="flex flex-wrap items-center gap-5">
      <ProgressRing value={totals.calories} max={targets.calories} label={`Calories ${verb}`} colorClass={remaining < 0 ? 'text-warning' : 'text-chart-3'} size={128}>
        <span className="block text-3xl leading-none font-display font-bold tabular-nums">{formatNumber(Math.abs(Math.round(remaining)))}</span>
        <span className="text-xs text-muted-foreground">{remaining < 0 ? 'kcal over' : 'kcal left'}</span>
      </ProgressRing>
      <div className="min-w-0 flex-1 basis-48 space-y-2.5">
        <p className="text-sm">
          <span className="text-lg font-bold tabular-nums">{formatNumber(Math.round(totals.calories))}</span>
          <span className="text-muted-foreground">
            {' '}
            of {formatNumber(targets.calories)} kcal {verb}
          </span>
        </p>
        <MacroBar label="Protein" value={totals.proteinGrams} target={targets.proteinGrams} colorClass="bg-chart-1" />
        <MacroBar label="Carbs" value={totals.carbsGrams} target={targets.carbsGrams} colorClass="bg-chart-3" />
        <MacroBar label="Fat" value={totals.fatGrams} target={targets.fatGrams} colorClass="bg-chart-2" />
      </div>
    </div>
  )
}

export function MacroBar({ label, value, target, colorClass }: { label: string; value: number; target: number; colorClass: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums">
          {formatNumber(Math.round(value))} / {formatNumber(target)} g
        </span>
      </div>
      <ProgressBar value={value} max={target} label={`${label}: ${Math.round(value)} of ${target} grams`} colorClass={colorClass} />
    </div>
  )
}

/** One-line macro text: "P 24 g · C 8 g · F 26 g". */
export function MacroLine({ macros, className }: { macros: Omit<Macros, 'calories'>; className?: string }) {
  return (
    <span className={className}>
      <abbr title="Protein" className="no-underline">P</abbr> {Math.round(macros.proteinGrams)} g · <abbr title="Carbohydrate" className="no-underline">C</abbr> {Math.round(macros.carbsGrams)} g · <abbr title="Fat" className="no-underline">F</abbr> {Math.round(macros.fatGrams)} g
    </span>
  )
}

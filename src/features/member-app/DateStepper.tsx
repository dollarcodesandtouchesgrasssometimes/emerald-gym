import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui'

interface DateStepperProps {
  label: ReactNode
  sublabel?: ReactNode
  onPrevious: () => void
  onNext: () => void
  previousLabel: string
  nextLabel: string
  canGoNext?: boolean
  /** e.g. a "Today" button when away from today. */
  extra?: ReactNode
}

/** ‹ Today › style navigation for days and weeks. */
export function DateStepper({ label, sublabel, onPrevious, onNext, previousLabel, nextLabel, canGoNext = true, extra }: DateStepperProps) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border bg-card p-1.5">
      <Button variant="ghost" size="icon" onClick={onPrevious} aria-label={previousLabel}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <div className="min-w-0 flex-1 text-center" aria-live="polite">
        <p className="truncate font-bold">{label}</p>
        {sublabel && <p className="truncate text-xs text-muted-foreground">{sublabel}</p>}
      </div>
      {extra}
      <Button variant="ghost" size="icon" onClick={onNext} aria-label={nextLabel} disabled={!canGoNext}>
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  )
}

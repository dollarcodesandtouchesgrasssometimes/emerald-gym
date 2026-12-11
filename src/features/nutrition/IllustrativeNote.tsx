import { Info } from 'lucide-react'
import { cn } from '@/lib/cn'

/** Reminder that the starter food values are typical values, not lab measurements. */
export function IllustrativeNote({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-start gap-1.5 text-xs text-muted-foreground', className)}>
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      Nutrition values are illustrative estimates for a typical serving. Recipes and brands vary.
    </p>
  )
}

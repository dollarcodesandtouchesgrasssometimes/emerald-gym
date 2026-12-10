import { Dumbbell } from 'lucide-react'
import { brand } from '@/config/brand'

interface BrandMarkProps {
  /** Show the tagline under the name. */
  showTagline?: boolean
}

/** The logo icon plus the brand name, read from the brand config. */
export function BrandMark({ showTagline = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Dumbbell className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-semibold">{brand.name}</span>
        {showTagline && <span className="truncate text-xs text-muted-foreground">{brand.tagline}</span>}
      </span>
    </div>
  )
}

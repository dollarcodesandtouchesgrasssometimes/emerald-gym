import { Dumbbell } from 'lucide-react'
import { useSettings } from '@/store/settings'

interface BrandMarkProps {
  /** Small line under the name, e.g. "Owner portal". */
  subtitle?: string
}

/**
 * The logo plus the business name. Both come from live settings, so a client's name and
 * logo (Settings → Branding) appear everywhere at once. Without a logo, a default icon.
 */
export function BrandMark({ subtitle }: BrandMarkProps) {
  const { profile, branding } = useSettings()
  return (
    <div className="flex items-center gap-2.5">
      {branding.logoDataUrl ? (
        <img src={branding.logoDataUrl} alt="" className="size-9 shrink-0 rounded-lg object-contain" />
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Dumbbell className="size-5" aria-hidden="true" />
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-semibold">{profile.displayName}</span>
        {subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
      </span>
    </div>
  )
}

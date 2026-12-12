import { useSettings } from '@/store/settings'
import { MonogramTile } from './brand/Monogram'

interface BrandMarkProps {
  /** Small line under the name, e.g. "Owner portal". */
  subtitle?: string
  /** Hide the name and show only the mark (collapsed sidebars, tight headers). */
  compact?: boolean
}

/**
 * The logo plus the business name as an uppercase wordmark. Both come from live settings,
 * so a client's name and logo (Settings → Branding) appear everywhere at once. Without an
 * uploaded logo, the FORMA monogram in the brand colour.
 */
export function BrandMark({ subtitle, compact }: BrandMarkProps) {
  const { profile, branding } = useSettings()
  return (
    <div className="flex items-center gap-2.5">
      {branding.logoDataUrl ? (
        <img src={branding.logoDataUrl} alt="" className="size-9 shrink-0 rounded-[0.7rem] object-contain" />
      ) : (
        <MonogramTile />
      )}
      {!compact && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-display text-[0.95rem] font-extrabold tracking-[0.18em] uppercase">{profile.displayName}</span>
          {subtitle && <span className="truncate text-[0.7rem] text-muted-foreground">{subtitle}</span>}
        </span>
      )}
    </div>
  )
}

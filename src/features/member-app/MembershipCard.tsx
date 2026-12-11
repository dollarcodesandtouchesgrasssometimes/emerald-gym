import { Dumbbell } from 'lucide-react'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useSettings } from '@/store/settings'
import type { IsoDate } from '@/types/common'
import type { MembershipStatus } from '@/types/gym'

const statusLabels: Record<MembershipStatus, string> = { active: 'Active', expiring: 'Expiring soon', expired: 'Expired', upcoming: 'Starts soon' }

export interface MembershipCardProps {
  name: string
  memberCode: string
  planName: string | null
  status: MembershipStatus | null
  validFrom: IsoDate | null
  validUntil: IsoDate | null
  className?: string
}

/**
 * The digital membership card. Colours come from the theme's primary token, so it
 * follows the client's accent colour in light and dark mode.
 */
export function MembershipCard({ name, memberCode, planName, status, validFrom, validUntil, className }: MembershipCardProps) {
  const { profile, branding } = useSettings()
  const isInactive = status === null || status === 'expired'
  return (
    <div
      className={cn(
        'relative isolate aspect-[1.586] w-full overflow-hidden rounded-3xl p-5 text-primary-foreground shadow-lg sm:p-6',
        isInactive ? 'bg-linear-135 from-muted-foreground to-foreground/80' : 'bg-linear-135 from-primary via-primary to-chart-2',
        className,
      )}
    >
      {/* Decorative rings */}
      <span className="absolute -top-16 -right-16 -z-10 size-56 rounded-full border-[28px] border-white/10" aria-hidden="true" />
      <span className="absolute -bottom-24 -left-10 -z-10 size-64 rounded-full bg-white/5" aria-hidden="true" />

      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {branding.logoDataUrl ? (
              <img src={branding.logoDataUrl} alt="" className="size-8 rounded-lg bg-white object-contain p-0.5" />
            ) : (
              <span className="grid size-8 place-items-center rounded-lg bg-white/20">
                <Dumbbell className="size-4" aria-hidden="true" />
              </span>
            )}
            <span className="text-sm font-semibold tracking-wide">{profile.displayName}</span>
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[0.7rem] font-semibold tracking-wide uppercase backdrop-blur">
            {status ? statusLabels[status] : 'No plan'}
          </span>
        </div>

        <div>
          <p className="text-[0.65rem] font-medium tracking-[0.2em] uppercase opacity-80">Member</p>
          <p className="truncate text-xl leading-tight font-black tracking-tight sm:text-2xl">{name}</p>
          <p className="mt-0.5 font-mono text-sm tracking-widest opacity-90">{memberCode}</p>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-[0.65rem] tracking-[0.15em] uppercase opacity-75">Plan</dt>
            <dd className="truncate font-semibold">{planName ?? '—'}</dd>
          </div>
          <div className="text-right">
            <dt className="text-[0.65rem] tracking-[0.15em] uppercase opacity-75">{validFrom ? 'Valid' : 'Valid until'}</dt>
            <dd className="font-semibold tabular-nums">
              {validFrom && validUntil ? `${formatDate(validFrom, 'short')} – ${formatDate(validUntil, 'short')}` : validUntil ? formatDate(validUntil) : '—'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

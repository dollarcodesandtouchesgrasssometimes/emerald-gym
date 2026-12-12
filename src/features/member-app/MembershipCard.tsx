import { useRef, type PointerEvent } from 'react'
import { Monogram } from '@/components/brand/Monogram'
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
 * The digital membership card: brushed deep-emerald metal with grain, an oversized
 * translucent monogram (or the client's logo) and a light reflection that follows the
 * pointer. Inactive cards lose their colour so the status is obvious at a glance; the
 * status is also written out (never colour alone). This card is not a check-in credential:
 * the secure QR code lives on the card page.
 */
export function MembershipCard({ name, memberCode, planName, status, validFrom, validUntil, className }: MembershipCardProps) {
  const { profile, branding } = useSettings()
  const ref = useRef<HTMLDivElement>(null)
  const isInactive = status === null || status === 'expired'

  // Moves the reflection with the pointer (CSS variables only; no re-render).
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    ref.current!.style.setProperty('--mx', `${((event.clientX - box.left) / box.width) * 100}%`)
    ref.current!.style.setProperty('--my', `${((event.clientY - box.top) / box.height) * 100}%`)
  }
  const onPointerLeave = () => {
    ref.current?.style.removeProperty('--mx')
    ref.current?.style.removeProperty('--my')
  }

  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn(
        'grain relative isolate aspect-[1.586] w-full overflow-hidden rounded-[1.6rem] p-5 text-deep-foreground shadow-lift select-none sm:p-6',
        'bg-[radial-gradient(130%_120%_at_0%_0%,color-mix(in_oklab,var(--deep)_55%,var(--primary))_0%,var(--deep)_45%,color-mix(in_oklab,var(--deep)_55%,black)_100%)]',
        isInactive && 'grayscale-[0.9]',
        className,
      )}
    >
      {/* Brushed-metal lines and the moving reflection. */}
      <span className="absolute inset-0 -z-10 opacity-[0.07] [background:repeating-linear-gradient(115deg,white_0_1px,transparent_1px_4px)]" aria-hidden="true" />
      <span
        className="absolute inset-0 -z-10 [background:radial-gradient(60%_80%_at_var(--mx,78%)_var(--my,8%),rgb(255_255_255/0.22),transparent_60%)]"
        aria-hidden="true"
      />
      <span className="absolute inset-0 -z-10 rounded-[inherit] ring-1 ring-white/12 ring-inset" aria-hidden="true" />
      {/* Oversized translucent mark. */}
      {branding.logoDataUrl ? (
        <img src={branding.logoDataUrl} alt="" className="absolute -right-[8%] -bottom-[18%] -z-10 h-[105%] object-contain opacity-[0.08] grayscale" aria-hidden="true" />
      ) : (
        <span className="absolute -right-[10%] -bottom-[22%] -z-10 aspect-square h-[115%] text-white/[0.07]" aria-hidden="true">
          <Monogram className="size-full" />
        </span>
      )}

      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-3">
          <span className="font-display text-sm font-extrabold tracking-[0.22em] uppercase">{profile.displayName}</span>
          <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[0.65rem] font-semibold tracking-[0.12em] uppercase backdrop-blur">
            {status ? statusLabels[status] : 'No plan'}
          </span>
        </div>

        <div>
          <p className="truncate font-display text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{name}</p>
          <p className="mt-1 font-mono text-[0.8rem] tracking-[0.28em] text-deep-foreground/75">{memberCode}</p>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="min-w-0">
            <dt className="text-[0.6rem] tracking-[0.18em] text-deep-foreground/60 uppercase">Tier</dt>
            <dd className="truncate font-semibold">{planName ?? '—'}</dd>
          </div>
          <div className="text-right">
            <dt className="text-[0.6rem] tracking-[0.18em] text-deep-foreground/60 uppercase">{validFrom ? 'Valid' : 'Valid until'}</dt>
            <dd className="font-semibold tabular-nums">
              {validFrom && validUntil ? `${formatDate(validFrom, 'short')} – ${formatDate(validUntil, 'short')}` : validUntil ? formatDate(validUntil) : '—'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

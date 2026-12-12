import { Maximize2, RefreshCw, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { AsyncView, Button, ButtonLink, Card, Notice, Skeleton } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { usesSupabase } from '@/config/data-source'
import { DemoQrCode, LiveCheckInCode, MemberPageHeader, MembershipCard } from '@/features/member-app'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { DEMO_QR_PREFIX } from '@/services/attendance'
import { getMembershipOverview } from '@/services/member-portal'

/**
 * Digital membership card plus the check-in code. In real mode the code is the secure
 * one-time server code (refreshes every minute); in the demo it is a labelled, decorative
 * pattern. "High contrast" shows the same code full-screen, black on white, for scanners.
 */
export function MembershipCardPage() {
  const memberId = useCurrentMemberId()
  const overview = useAsync(() => getMembershipOverview(memberId), [memberId])
  const [highContrast, setHighContrast] = useState(false)
  return (
    <>
      <MemberPageHeader title="Membership card" back={{ to: '/member/membership', label: 'Membership' }} description="Show your code at the front desk." />
      <AsyncView state={overview} loading={<Skeleton className="mx-auto aspect-[1.586] max-w-md rounded-3xl" />}>
        {({ member, current, upcoming }) => {
          const payload = `${DEMO_QR_PREFIX}${member.memberCode}`
          const canTrain = current !== null
          // Only one code is mounted at a time, so the server issues one live code.
          const code = (large: boolean): ReactNode =>
            usesSupabase ? (
              canTrain ? <LiveCheckInCode memberCode={member.memberCode} large={large} /> : <p className="text-sm text-muted-foreground">A check-in code appears here while your membership is active.</p>
            ) : (
              <>
                <div className={`mx-auto w-full rounded-2xl border bg-white p-3 shadow-sm ${large ? 'max-w-80' : 'max-w-56'}`}>
                  <DemoQrCode value={payload} className="w-full text-neutral-900" />
                </div>
                <p className="mt-3 inline-flex items-center rounded-full border border-dashed border-info/50 bg-info/8 px-3 py-1 text-xs font-semibold text-info">Demo QR — not scannable, not secure</p>
              </>
            )

          return (
            <div className="mx-auto grid max-w-4xl items-start gap-6 @3xl:grid-cols-[1.15fr_1fr]">
              <div className="space-y-4">
                <MembershipCard
                  className="motion-safe:animate-rise"
                  name={member.fullName}
                  memberCode={member.memberCode}
                  planName={current?.plan?.name ?? member.plan?.name ?? null}
                  status={current?.status ?? member.status}
                  validFrom={current?.membership.startDate ?? null}
                  validUntil={current?.membership.endDate ?? member.membership?.endDate ?? null}
                />
                {!canTrain && (
                  <Notice tone="danger" title="No active membership">
                    {upcoming ? `Your next plan starts on ${formatDate(upcoming.membership.startDate)}.` : 'Renew to use your card at the gym.'}{' '}
                    <ButtonLink to="/member/membership#renew" size="sm" className="mt-2">
                      <RefreshCw aria-hidden="true" /> Renew
                    </ButtonLink>
                  </Notice>
                )}
              </div>

              <Card className="p-6 text-center motion-safe:animate-rise">
                <p className="eyebrow">Check-in code</p>
                <p className="mt-1 mb-5 font-mono text-2xl font-bold tracking-[0.2em]">{member.memberCode}</p>
                {highContrast ? <p className="text-sm text-muted-foreground">Showing full screen.</p> : code(false)}
                {!highContrast && (usesSupabase ? canTrain : true) && (
                  <Button variant="secondary" size="sm" className="mt-4" onClick={() => setHighContrast(true)}>
                    <Maximize2 aria-hidden="true" /> High-contrast view
                  </Button>
                )}
                {!usesSupabase && (
                  <p className="mt-4 text-sm text-muted-foreground">
                    In this demo the front desk types your code instead:
                    <span className="mt-1 block font-mono text-foreground">{payload}</span>
                  </p>
                )}
              </Card>

              {!usesSupabase && (
                <Notice tone="simulation" title="Why the QR code is a demo" className="@3xl:col-span-2">
                  A real check-in code is issued by the gym’s server, works once and expires within a minute, so a screenshot cannot be reused. With the live backend this card shows that code.
                </Notice>
              )}

              {highContrast && (
                <HighContrastView name={member.fullName} memberCode={member.memberCode} onClose={() => setHighContrast(false)}>
                  {code(true)}
                </HighContrastView>
              )}
            </div>
          )
        }}
      </AsyncView>
    </>
  )
}

/** Full-screen black-on-white code for scanners and bright light. Escape or the button closes it. */
function HighContrastView({ name, memberCode, onClose, children }: { name: string; memberCode: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label="Check-in code, high contrast" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center text-neutral-950">
      <button type="button" onClick={onClose} autoFocus className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 grid size-12 place-items-center rounded-full border-2 border-neutral-950 focus-visible:outline-4 focus-visible:outline-neutral-950" aria-label="Close high-contrast view">
        <X className="size-6" aria-hidden="true" />
      </button>
      <p className="font-display text-xl font-bold">{name}</p>
      <p className="mt-1 mb-6 font-mono text-lg font-bold tracking-[0.2em]">{memberCode}</p>
      <div className="w-full max-w-80 [&_.text-muted-foreground]:text-neutral-700">{children}</div>
      <p className="mt-6 text-sm text-neutral-700">Turn your screen brightness up for the scanner.</p>
    </div>
  )
}

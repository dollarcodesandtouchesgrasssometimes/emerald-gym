import { RefreshCw } from 'lucide-react'
import { AsyncView, ButtonLink, Card, Notice, Skeleton } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { usesSupabase } from '@/config/data-source'
import { DemoQrCode, LiveCheckInCode, MemberPageHeader, MembershipCard } from '@/features/member-app'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { DEMO_QR_PREFIX } from '@/services/attendance'
import { getMembershipOverview } from '@/services/member-portal'

/** Digital membership card with a demo QR pattern for the front desk. */
export function MembershipCardPage() {
  const memberId = useCurrentMemberId()
  const overview = useAsync(() => getMembershipOverview(memberId), [memberId])
  return (
    <>
      <MemberPageHeader title="Membership card" back={{ to: '/member', label: 'Home' }} description="Show this at the front desk." />
      <AsyncView state={overview} loading={<Skeleton className="mx-auto aspect-[1.586] max-w-md rounded-3xl" />}>
        {({ member, current, upcoming }) => {
          const payload = `${DEMO_QR_PREFIX}${member.memberCode}`
          const canTrain = current !== null
          return (
            <div className="mx-auto grid max-w-4xl items-start gap-6 @3xl:grid-cols-2">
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

              {usesSupabase ? (
                <Card className="p-6 text-center motion-safe:animate-rise">
                  <p className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Member ID</p>
                  <p className="mt-1 mb-5 font-mono text-3xl font-black tracking-widest">{member.memberCode}</p>
                  {canTrain ? <LiveCheckInCode memberCode={member.memberCode} /> : <p className="text-sm text-muted-foreground">A check-in code appears here while your membership is active.</p>}
                </Card>
              ) : (
              <Card className="p-6 text-center motion-safe:animate-rise">
                <p className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Member ID</p>
                <p className="mt-1 font-mono text-3xl font-black tracking-widest">{member.memberCode}</p>
                <div className="mx-auto mt-5 w-full max-w-56 rounded-2xl border bg-white p-3 shadow-sm">
                  <DemoQrCode value={payload} className="w-full text-neutral-900" />
                </div>
                <p className="mt-3 inline-flex items-center rounded-full border border-dashed border-info/50 bg-info/8 px-3 py-1 text-xs font-semibold text-info">
                  Demo QR — not scannable, not secure
                </p>
                <p className="mt-3 text-sm text-muted-foreground">
                  In this demo the front desk types your code instead:
                  <span className="mt-1 block font-mono text-foreground">{payload}</span>
                </p>
              </Card>
              )}

              {!usesSupabase && (
                <Notice tone="simulation" title="Why the QR code is a demo" className="@3xl:col-span-2">
                  A real check-in code must be signed by the gym’s server and expire after a short time, so a screenshot cannot be reused. That needs the backend and authentication phase. Until then this pattern is decorative and your member ID is what counts.
                </Notice>
              )}
            </div>
          )
        }}
      </AsyncView>
    </>
  )
}

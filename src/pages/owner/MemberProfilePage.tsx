import { useSettings } from '@/store/settings'
import { isFeatureEnabled } from '@/config/features'
import { Archive, ArchiveRestore, ArrowLeft, CreditCard, LogIn, Pencil, Receipt, Ticket } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  AsyncView,
  Button,
  ButtonLink,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  DataTable,
  DescriptionList,
  EmptyState,
  Notice,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
} from '@/components/ui'
import { paymentMethodLabels } from '@/config/business'
import { AssignMembershipDialog, MembershipStatusBadge, PaymentStatusBadge, SimulationBadge } from '@/features/memberships'
import { MemberFormDrawer } from '@/features/members'
import { WhatsAppButton } from '@/features/messaging'
import { RecordPaymentDialog } from '@/features/payments'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format'
import { checkIn } from '@/services/attendance'
import { getMemberProfile, type MemberProfile } from '@/services/member-profile'
import { archiveMember, genderLabels, goalLabels, hasAppAccount, inviteMemberToApp, restoreMember } from '@/services/members'
import { usesSupabase } from '@/config/data-source'

type Section = 'overview' | 'memberships' | 'payments' | 'attendance'
type DialogName = 'edit' | 'assign' | 'payment' | 'archive' | null

/** One member: details, membership history, payments and attendance, with actions. */
export function MemberProfilePage() {
  const { memberId = '' } = useParams()
  const profile = useAsync(() => getMemberProfile(memberId), [memberId])

  return (
    <>
      <Link to="/owner/members" className="mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Members
      </Link>
      <AsyncView state={profile} loading={<Skeleton className="h-96 rounded-xl" />}>
        {(data) =>
          data ? (
            <ProfileContent profile={data} />
          ) : (
            <Card>
              <EmptyState title="Member not found" description="They may have been removed, or the link is wrong." action={<ButtonLink to="/owner/members">Back to members</ButtonLink>} />
            </Card>
          )
        }
      </AsyncView>
    </>
  )
}

function ProfileContent({ profile }: { profile: MemberProfile }) {
  const { member } = profile
  const navigate = useNavigate()
  const [section, setSection] = useState<Section>('overview')
  const [dialog, setDialog] = useState<DialogName>(null)
  const close = () => setDialog(null)
  const archive = useAction(archiveMember, { success: `${member.fullName} archived.` })
  const restore = useAction(restoreMember, { success: `${member.fullName} restored.` })
  const doCheckIn = useAction(() => checkIn(member.id, 'manual'), { success: `${member.firstName} checked in.` })
  const isArchived = member.archivedAt !== null

  return (
    <>
      <PageHeader
        title={member.fullName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {member.memberCode} · joined {formatDate(member.joinedOn)}
            {isArchived ? <StatusBadge tone="neutral">Archived</StatusBadge> : <MembershipStatusBadge status={member.status} />}
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {isArchived ? (
              <Button variant="secondary" disabled={restore.isBusy} onClick={() => restore.run(member.id)}>
                <ArchiveRestore aria-hidden="true" /> Restore
              </Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setDialog('edit')}>
                  <Pencil aria-hidden="true" /> Edit
                </Button>
                <WhatsAppButton
                  phone={member.phone}
                  template={member.balanceDue && member.balanceDue.amountMinor > 0 ? 'dues' : 'renewal'}
                  values={{
                    name: member.firstName,
                    plan: member.plan?.name ?? 'gym',
                    endDate: member.membership ? formatDate(member.membership.endDate) : '',
                    amount: member.balanceDue ? formatMoney(member.balanceDue) : '',
                  }}
                  label={`Message ${member.fullName} on WhatsApp`}
                />
                <Button variant="secondary" disabled={doCheckIn.isBusy} onClick={() => doCheckIn.run()}>
                  <LogIn aria-hidden="true" /> Check in
                </Button>
                <Button variant="secondary" onClick={() => setDialog('payment')}>
                  <CreditCard aria-hidden="true" /> Record payment
                </Button>
                <Button onClick={() => setDialog('assign')}>
                  <Ticket aria-hidden="true" /> {member.membership ? 'Renew / assign plan' : 'Assign plan'}
                </Button>
              </>
            )}
          </div>
        }
      />

      {isArchived && (
        <Notice className="mb-6" title="Archived member">
          Archived {formatDateTime(member.archivedAt!)}. History is kept, but they cannot check in or buy a plan until restored.
        </Notice>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Current plan" value={member.plan?.name ?? 'None'} hint={member.membership ? `Until ${formatDate(member.membership.endDate)}` : 'No membership yet'} />
        <StatCard label="Days remaining" value={member.status === 'expired' ? 'Expired' : formatNumber(member.daysRemaining)} hint={member.upcoming ? `Renewal starts ${formatDate(member.upcoming.startDate)}` : undefined} />
        <StatCard label="Balance due" value={member.balanceDue ? formatMoney(member.balanceDue) : '—'} className={member.balanceDue?.amountMinor ? 'border-danger/40' : undefined} />
        <StatCard label="Visits (30 days)" value={formatNumber(profile.visitsLast30Days)} hint={member.lastVisitAt ? `Last ${formatDateTime(member.lastVisitAt)}` : 'Never visited'} />
      </div>

      <Tabs
        id="member-sections"
        label="Member sections"
        value={section}
        onChange={setSection}
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'memberships', label: 'Memberships', count: profile.memberships.length },
          { value: 'payments', label: 'Payments', count: profile.payments.length },
          { value: 'attendance', label: 'Attendance', count: profile.attendance.length },
        ]}
        className="mb-4"
      />
      <div role="tabpanel" id="member-sections-panel" aria-labelledby={`member-sections-${section}`}>
        {section === 'overview' && <Overview profile={profile} />}
        {section === 'memberships' && <MembershipHistory profile={profile} onAssign={() => setDialog('assign')} canAssign={!isArchived} />}
        {section === 'payments' && <PaymentHistory profile={profile} />}
        {section === 'attendance' && <AttendanceHistory profile={profile} />}
      </div>

      {!isArchived && (
        <div className="mt-8 flex justify-end border-t pt-6">
          <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => setDialog('archive')}>
            <Archive aria-hidden="true" /> Archive member
          </Button>
        </div>
      )}

      <MemberFormDrawer open={dialog === 'edit'} onClose={close} member={member} />
      <AssignMembershipDialog open={dialog === 'assign'} onClose={close} memberId={member.id} memberName={member.fullName} />
      <RecordPaymentDialog open={dialog === 'payment'} onClose={close} memberId={member.id} />
      <ConfirmDialog
        open={dialog === 'archive'}
        onClose={close}
        tone="danger"
        title={`Archive ${member.fullName}?`}
        description="They will be hidden from the member list and blocked from checking in. Payments and attendance history are kept, and you can restore them at any time."
        confirmLabel="Archive member"
        onConfirm={async () => {
          if ((await archive.run(member.id)).ok) navigate('/owner/members')
          else throw new Error('Archive failed')
        }}
      >
        {member.balanceDue && member.balanceDue.amountMinor > 0 && <Notice tone="warning">{formatMoney(member.balanceDue)} is still owed by this member.</Notice>}
      </ConfirmDialog>
    </>
  )
}

function Overview({ profile }: { profile: MemberProfile }) {
  const { member } = profile
  const showTrainers = isFeatureEnabled(useSettings().features, 'trainers')
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Details" />
        <CardContent>
          <DescriptionList
            items={[
              { label: 'Phone', value: member.phone },
              { label: 'Email', value: member.email },
              { label: 'Gender', value: genderLabels[member.gender] },
              { label: 'Date of birth', value: member.dateOfBirth ? formatDate(member.dateOfBirth) : '' },
              { label: 'Goal', value: goalLabels[member.goal] },
              ...(showTrainers ? [{ label: 'Trainer', value: member.trainerName ?? 'None' }] : []),
              { label: 'Emergency contact', value: member.emergencyContact.name ? `${member.emergencyContact.name} · ${member.emergencyContact.phone}` : '' },
              { label: 'Notes', value: member.notes },
            ]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Programs" description="Assigned in Fitness Plans" />
        <CardContent>
          <DescriptionList
            className="sm:grid-cols-1"
            items={[
              { label: 'Workout plan', value: profile.plans.workout ?? 'Not assigned' },
              { label: 'Nutrition plan', value: profile.plans.nutrition ?? 'Not assigned' },
            ]}
          />
        </CardContent>
      </Card>
      {usesSupabase && <AppAccessCard profile={profile} />}
    </div>
  )
}

/** Real backend: invite the member to create a sign-in for the member app. */
function AppAccessCard({ profile }: { profile: MemberProfile }) {
  const { member } = profile
  const invite = useAction(inviteMemberToApp, { success: `${member.fullName} can now create an account.` })
  const linked = hasAppAccount(member.id)
  return (
    <Card>
      <CardHeader title="Member app" />
      <CardContent className="space-y-3 text-sm">
        {linked ? (
          <p>{member.firstName} has an account and can sign in.</p>
        ) : member.appInvitedAt ? (
          <p>
            Invited on {formatDate(member.appInvitedAt.slice(0, 10))}. Ask them to open the app, choose "Create your account" and sign up with{' '}
            <strong>{member.email}</strong>.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground">Let {member.firstName} sign in to the member app with the email on file.</p>
            <Button variant="secondary" disabled={invite.isBusy || Boolean(member.archivedAt)} onClick={() => void invite.run(member.id)}>
              Invite to the app
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function MembershipHistory({ profile, onAssign, canAssign }: { profile: MemberProfile; onAssign: () => void; canAssign: boolean }) {
  return (
    <Card>
      <DataTable
        caption="Membership history"
        rows={profile.memberships}
        getRowKey={(term) => term.id}
        empty={<EmptyState title="No memberships" description="Assign a plan to start their first membership." action={canAssign ? <Button onClick={onAssign}>Assign plan</Button> : undefined} />}
        mobileCard={(term) => (
          <div className="flex items-start justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium">{term.plan?.name ?? 'Plan'} · {term.kind === 'renewal' ? 'Renewal' : 'New'}</p>
              <p className="text-muted-foreground">{formatDate(term.startDate)} – {formatDate(term.endDate)}</p>
              <p className="text-muted-foreground">{formatMoney(term.price)}{term.balance.due.amountMinor > 0 && <span className="text-danger"> · {formatMoney(term.balance.due)} due</span>}</p>
            </div>
            <MembershipStatusBadge status={term.status} />
          </div>
        )}
        columns={[
          { key: 'plan', header: 'Plan', cell: (term) => <span className="font-medium">{term.plan?.name ?? '—'}</span> },
          { key: 'kind', header: 'Type', hideBelow: 'lg', cell: (term) => (term.kind === 'renewal' ? 'Renewal' : 'New') },
          { key: 'period', header: 'Period', cell: (term) => `${formatDate(term.startDate)} – ${formatDate(term.endDate)}` },
          { key: 'status', header: 'Status', cell: (term) => <MembershipStatusBadge status={term.status} /> },
          { key: 'price', header: 'Price', align: 'right', cell: (term) => formatMoney(term.price) },
          { key: 'paid', header: 'Paid', align: 'right', hideBelow: 'lg', cell: (term) => formatMoney(term.balance.paid) },
          {
            key: 'due',
            header: 'Due',
            align: 'right',
            cell: (term) => (term.balance.due.amountMinor > 0 ? <span className="font-medium text-danger">{formatMoney(term.balance.due)}</span> : <span className="text-muted-foreground">Paid</span>),
          },
        ]}
      />
    </Card>
  )
}

function PaymentHistory({ profile }: { profile: MemberProfile }) {
  return (
    <Card>
      <DataTable
        caption="Payment history"
        rows={profile.payments}
        getRowKey={(payment) => payment.id}
        empty={<EmptyState title="No payments yet" />}
        mobileCard={(payment) => (
          <div className="flex items-start justify-between gap-3 text-sm">
            <div>
              <p className="font-medium">{formatMoney(payment.amount)} · {paymentMethodLabels[payment.method]}</p>
              <p className="text-muted-foreground">{formatDateTime(payment.paidAt ?? payment.createdAt)} · {payment.planName}</p>
              {payment.receiptNumber && <Link to={`/owner/payments/${payment.id}/receipt`} className="text-primary hover:underline">Receipt {payment.receiptNumber}</Link>}
            </div>
            <PaymentStatusBadge status={payment.status} />
          </div>
        )}
        columns={[
          { key: 'date', header: 'Date', cell: (payment) => formatDateTime(payment.paidAt ?? payment.createdAt) },
          { key: 'plan', header: 'For', hideBelow: 'lg', cell: (payment) => payment.planName },
          { key: 'method', header: 'Method', cell: (payment) => <span className="flex items-center gap-2">{paymentMethodLabels[payment.method]}{payment.isSimulation && <SimulationBadge />}</span> },
          { key: 'status', header: 'Status', cell: (payment) => <PaymentStatusBadge status={payment.status} /> },
          { key: 'amount', header: 'Amount', align: 'right', cell: (payment) => formatMoney(payment.amount) },
          {
            key: 'receipt',
            header: <span className="sr-only">Receipt</span>,
            align: 'right',
            cell: (payment) =>
              payment.receiptNumber ? (
                <ButtonLink to={`/owner/payments/${payment.id}/receipt`} variant="ghost" size="sm" aria-label={`Receipt ${payment.receiptNumber}`}>
                  <Receipt aria-hidden="true" /> Receipt
                </ButtonLink>
              ) : null,
          },
        ]}
      />
    </Card>
  )
}

function AttendanceHistory({ profile }: { profile: MemberProfile }) {
  return (
    <Card>
      <DataTable
        caption="Attendance history"
        rows={profile.attendance.slice(0, 60)}
        getRowKey={(record) => record.id}
        empty={<EmptyState title="No visits yet" />}
        columns={[
          { key: 'date', header: 'Date', cell: (record) => formatDate(record.checkInAt.slice(0, 10)) },
          { key: 'in', header: 'In', cell: (record) => formatDateTime(record.checkInAt, 'time') },
          { key: 'out', header: 'Out', cell: (record) => (record.checkOutAt ? formatDateTime(record.checkOutAt, 'time') : <StatusBadge tone="success">In the gym</StatusBadge>) },
          { key: 'duration', header: 'Duration', hideBelow: 'sm', cell: (record) => (record.durationMinutes !== null ? `${record.durationMinutes} min` : '—') },
          { key: 'method', header: 'Method', hideBelow: 'sm', cell: (record) => (record.method === 'qr' ? 'QR' : 'Desk') },
        ]}
      />
      {profile.attendance.length > 60 && <p className="border-t p-3 text-sm text-muted-foreground">Showing the latest 60 of {profile.attendance.length} visits.</p>}
    </Card>
  )
}

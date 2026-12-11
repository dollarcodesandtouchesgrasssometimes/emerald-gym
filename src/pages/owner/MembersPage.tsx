import { Download, Search, Upload, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  AsyncView,
  Button,
  Card,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  paginate,
  Pagination,
  Select,
  Skeleton,
  toast,
  type Column,
} from '@/components/ui'
import { ImportMembersDialog, MemberFormDrawer } from '@/features/members'
import { MembershipStatusBadge } from '@/features/memberships'
import { useAsync } from '@/hooks/useAsync'
import { downloadText } from '@/lib/csv'
import { formatDate, formatMoney } from '@/lib/format'
import { today } from '@/lib/clock'
import { exportMembersCsv, listMembers, type MemberSummary } from '@/services/members'

const PAGE_SIZE = 15

const statusFilters = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'expiring', label: 'Expiring soon' },
  { value: 'expired', label: 'Expired' },
  { value: 'none', label: 'No membership' },
  { value: 'due', label: 'Balance due' },
  { value: 'archived', label: 'Archived' },
]

function matchesStatus(member: MemberSummary, status: string): boolean {
  if (status === 'archived') return member.archivedAt !== null
  if (member.archivedAt) return false
  if (status === 'all') return true
  if (status === 'none') return member.status === null
  if (status === 'due') return (member.balanceDue?.amountMinor ?? 0) > 0
  return member.status === status
}

const columns: Column<MemberSummary>[] = [
  {
    key: 'name',
    header: 'Member',
    cell: (member) => (
      <div className="min-w-0">
        <Link to={`/owner/members/${member.id}`} className="font-medium hover:underline">
          {member.fullName}
        </Link>
        <p className="text-xs text-muted-foreground">{member.memberCode}</p>
      </div>
    ),
  },
  { key: 'phone', header: 'Phone', hideBelow: 'lg', cell: (member) => <span className="text-muted-foreground">{member.phone}</span> },
  { key: 'plan', header: 'Plan', hideBelow: 'md', cell: (member) => member.plan?.name ?? '—' },
  { key: 'status', header: 'Status', cell: (member) => (member.archivedAt ? <span className="text-sm text-muted-foreground">Archived</span> : <MembershipStatusBadge status={member.status} />) },
  { key: 'validUntil', header: 'Valid until', hideBelow: 'md', cell: (member) => (member.membership ? formatDate(member.membership.endDate) : '—') },
  { key: 'lastVisit', header: 'Last visit', hideBelow: 'lg', cell: (member) => (member.lastVisitAt ? formatDate(member.lastVisitAt.slice(0, 10)) : 'Never') },
  {
    key: 'due',
    header: 'Balance due',
    align: 'right',
    hideBelow: 'sm',
    cell: (member) => (member.balanceDue && member.balanceDue.amountMinor > 0 ? <span className="font-medium text-danger">{formatMoney(member.balanceDue)}</span> : <span className="text-muted-foreground">—</span>),
  },
]

function MemberCard({ member }: { member: MemberSummary }) {
  return (
    <Link to={`/owner/members/${member.id}`} className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-medium">{member.fullName}</p>
        <p className="text-sm text-muted-foreground">
          {member.memberCode} · {member.plan?.name ?? 'No plan'}
          {member.membership && ` · until ${formatDate(member.membership.endDate)}`}
        </p>
        {member.balanceDue && member.balanceDue.amountMinor > 0 && <p className="text-sm font-medium text-danger">{formatMoney(member.balanceDue)} due</p>}
      </div>
      {member.archivedAt ? <span className="text-sm text-muted-foreground">Archived</span> : <MembershipStatusBadge status={member.status} />}
    </Link>
  )
}

/** Member directory: search, filters, pagination, add, import and export. */
export function MembersPage() {
  const members = useAsync(listMembers)
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<'add' | 'import' | null>(null)
  const query = params.get('q') ?? ''
  const status = params.get('status') ?? 'all'
  const planId = params.get('plan') ?? 'all'
  const page = Number(params.get('page') ?? '1') || 1

  const setParam = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (!value || value === 'all') next.delete(key)
        else next.set(key, value)
        if (key !== 'page') next.delete('page')
        return next
      },
      { replace: true },
    )

  const all = useMemo(() => (members.status === 'success' ? members.data : []), [members])
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase()
    const digits = text.replace(/\D/g, '')
    return all
      .filter((member) => matchesStatus(member, status))
      .filter((member) => planId === 'all' || member.plan?.id === planId)
      .filter(
        (member) =>
          !text ||
          member.fullName.toLowerCase().includes(text) ||
          member.memberCode.toLowerCase().includes(text) ||
          member.email.includes(text) ||
          (digits.length >= 3 && member.phone.replace(/\D/g, '').includes(digits)),
      )
  }, [all, query, status, planId])

  const planOptions = useMemo(() => {
    const plans = new Map(all.flatMap((member) => (member.plan ? [[member.plan.id, member.plan.name] as const] : [])))
    return [{ value: 'all', label: 'All plans' }, ...[...plans].map(([value, label]) => ({ value, label }))]
  }, [all])

  const exportCsv = async () => {
    const csv = await exportMembersCsv(filtered.map((member) => member.id))
    downloadText(`members-${today()}.csv`, csv)
    toast.success(`Exported ${filtered.length} ${filtered.length === 1 ? 'member' : 'members'} to CSV.`)
  }

  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)))
  const activeCount = all.filter((member) => !member.archivedAt).length

  return (
    <>
      <PageHeader
        title="Members"
        description={members.status === 'success' ? `${activeCount} members, ${all.length - activeCount} archived` : 'Your member directory'}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setDialog('import')}>
              <Upload aria-hidden="true" /> Import
            </Button>
            <Button variant="secondary" onClick={exportCsv} disabled={!filtered.length}>
              <Download aria-hidden="true" /> Export
            </Button>
            <Button onClick={() => setDialog('add')}>
              <UserPlus aria-hidden="true" /> Add member
            </Button>
          </div>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input label="Search members" hideLabel type="search" placeholder="Search name, code, phone or email" value={query} onChange={(event) => setParam('q', event.target.value)} className="pl-9" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:w-96">
            <Select label="Status" hideLabel value={status} onChange={(event) => setParam('status', event.target.value)} options={statusFilters} />
            <Select label="Plan" hideLabel value={planId} onChange={(event) => setParam('plan', event.target.value)} options={planOptions} />
          </div>
        </div>
        <AsyncView state={members} loading={<div className="space-y-2 p-4">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-12" />)}</div>}>
          {() => (
            <>
              <DataTable
                caption="Members"
                columns={columns}
                rows={paginate(filtered, currentPage, PAGE_SIZE)}
                getRowKey={(member) => member.id}
                mobileCard={(member) => <MemberCard member={member} />}
                empty={
                  all.length === 0 ? (
                    <EmptyState icon={Users} title="No members yet" description="Add your first member or import a CSV." action={<Button onClick={() => setDialog('add')}>Add member</Button>} />
                  ) : (
                    <EmptyState icon={Search} title="No members match" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
                  )
                }
              />
              {filtered.length > 0 && (
                <div className="border-t p-3">
                  <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={(next) => setParam('page', String(next))} noun="members" />
                </div>
              )}
            </>
          )}
        </AsyncView>
      </Card>

      <MemberFormDrawer open={dialog === 'add'} onClose={() => setDialog(null)} />
      <ImportMembersDialog open={dialog === 'import'} onClose={() => setDialog(null)} />
    </>
  )
}

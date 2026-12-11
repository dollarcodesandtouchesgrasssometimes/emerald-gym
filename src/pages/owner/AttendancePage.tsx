import { LogOut } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  AsyncView,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  paginate,
  Pagination,
  Select,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
} from '@/components/ui'
import { CheckInSearch, QrCheckInPanel } from '@/features/attendance'
import { MemberSelect } from '@/features/members'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import { formatDate, formatDateTime, formatNumber, formatPercent } from '@/lib/format'
import { checkOut, getAttendanceStats, listAttendance, type AttendanceRow } from '@/services/attendance'

type View = 'today' | 'records' | 'qr' | 'stats'
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Front-desk check-in, daily records, member history, QR (simulated) and statistics. */
export function AttendancePage() {
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') as View) ?? 'today'
  return (
    <>
      <PageHeader title="Attendance" description="Check members in and see who trains when." />
      <Tabs
        id="attendance-view"
        label="Attendance view"
        value={view}
        onChange={(next) => setParams(next === 'today' ? {} : { view: next }, { replace: true })}
        items={[
          { value: 'today', label: 'Today' },
          { value: 'records', label: 'Records' },
          { value: 'qr', label: 'QR check-in' },
          { value: 'stats', label: 'Statistics' },
        ]}
        className="mb-4"
      />
      <div role="tabpanel" id="attendance-view-panel" aria-labelledby={`attendance-view-${view}`}>
        {view === 'today' && <TodayView />}
        {view === 'records' && <RecordsView />}
        {view === 'qr' && (
          <Card>
            <CardHeader title="QR check-in" description="Validate a member's card code, then confirm." />
            <CardContent>
              <QrCheckInPanel />
            </CardContent>
          </Card>
        )}
        {view === 'stats' && <StatsView />}
      </div>
    </>
  )
}

function TodayView() {
  const date = today()
  const records = useAsync(() => listAttendance({ from: date, to: date }), [date])
  const doCheckOut = useAction(checkOut, { success: 'Checked out.' })
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <Card>
        <CardHeader title="Desk check-in" description="Search by name, member code or phone." />
        <CardContent>
          <CheckInSearch />
        </CardContent>
      </Card>
      <Card>
        <AsyncView state={records} loading={<Skeleton className="m-5 h-64" />}>
          {(rows) => {
            const inside = rows.filter((row) => row.checkOutAt === null)
            return (
              <>
                <CardHeader title={`In the gym now · ${inside.length}`} description={`${rows.length} check-ins today, ${formatDate(date, 'long')}`} />
                <CardContent className="pt-3">
                  {rows.length === 0 ? (
                    <EmptyState title="No check-ins yet today" className="py-6" />
                  ) : (
                    <ul className="divide-y">
                      {rows.map((row) => (
                        <li key={row.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0 text-sm">
                            <Link to={`/owner/members/${row.memberId}`} className="font-medium hover:underline">
                              {row.memberName}
                            </Link>
                            <p className="text-muted-foreground">
                              In {formatDateTime(row.checkInAt, 'time')}
                              {row.checkOutAt ? ` · out ${formatDateTime(row.checkOutAt, 'time')}` : ''} · {row.method === 'qr' ? 'QR' : 'Desk'}
                            </p>
                          </div>
                          {row.checkOutAt ? (
                            <span className="text-sm text-muted-foreground">{row.durationMinutes} min</span>
                          ) : (
                            <Button variant="secondary" size="sm" disabled={doCheckOut.isBusy} onClick={() => doCheckOut.run(row.id)} aria-label={`Check out ${row.memberName}`}>
                              <LogOut aria-hidden="true" /> Check out
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </>
            )
          }}
        </AsyncView>
      </Card>
    </div>
  )
}

const PAGE_SIZE = 25

function RecordsView() {
  const [from, setFrom] = useState(today())
  const [to, setTo] = useState(today())
  const [memberId, setMemberId] = useState('')
  const [page, setPage] = useState(1)
  const invalidRange = from > to
  const records = useAsync(() => (invalidRange ? Promise.resolve([]) : listAttendance({ from, to, memberId: memberId || undefined })), [from, to, memberId, invalidRange])
  const presets = [
    { label: 'Today', from: today(), to: today() },
    { label: 'Yesterday', from: addDays(today(), -1), to: addDays(today(), -1) },
    { label: 'Last 7 days', from: addDays(today(), -6), to: today() },
    { label: 'Last 30 days', from: addDays(today(), -29), to: today() },
  ]

  return (
    <Card>
      <div className="space-y-3 border-b p-4">
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <Button key={preset.label} size="sm" variant={preset.from === from && preset.to === to ? 'primary' : 'secondary'} onClick={() => { setFrom(preset.from); setTo(preset.to); setPage(1) }}>
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="From" type="date" max={today()} value={from} onChange={(event) => { setFrom(event.target.value); setPage(1) }} error={invalidRange ? 'Start must be before end.' : undefined} />
          <Input label="To" type="date" max={today()} value={to} onChange={(event) => { setTo(event.target.value); setPage(1) }} />
          <MemberSelect label="Member" emptyLabel="All members" value={memberId} onChange={(id) => { setMemberId(id); setPage(1) }} />
        </div>
      </div>
      <AsyncView state={records} loading={<Skeleton className="m-4 h-64" />}>
        {(rows) => (
          <>
            <p className="px-5 pt-4 text-sm text-muted-foreground" aria-live="polite">
              {formatNumber(rows.length)} check-ins · {formatNumber(new Set(rows.map((row) => row.memberId)).size)} members
            </p>
            <DataTable
              caption="Attendance records"
              rows={paginate(rows, page, PAGE_SIZE)}
              getRowKey={(row) => row.id}
              empty={<EmptyState title="No check-ins in this period" />}
              columns={[
                { key: 'member', header: 'Member', cell: (row: AttendanceRow) => <Link to={`/owner/members/${row.memberId}`} className="font-medium hover:underline">{row.memberName}</Link> },
                { key: 'date', header: 'Date', cell: (row) => formatDate(row.checkInAt.slice(0, 10)) },
                { key: 'in', header: 'In', cell: (row) => formatDateTime(row.checkInAt, 'time') },
                { key: 'out', header: 'Out', hideBelow: 'sm', cell: (row) => (row.checkOutAt ? formatDateTime(row.checkOutAt, 'time') : <StatusBadge tone="success">Inside</StatusBadge>) },
                { key: 'duration', header: 'Duration', hideBelow: 'md', cell: (row) => (row.durationMinutes !== null ? `${row.durationMinutes} min` : '—') },
                { key: 'method', header: 'Method', hideBelow: 'md', cell: (row) => (row.method === 'qr' ? 'QR' : 'Desk') },
              ]}
            />
            {rows.length > 0 && (
              <div className="border-t p-3">
                <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} noun="check-ins" />
              </div>
            )}
          </>
        )}
      </AsyncView>
    </Card>
  )
}

function StatsView() {
  const [days, setDays] = useState('30')
  const to = today()
  const from = addDays(to, -(Number(days) - 1))
  const stats = useAsync(() => getAttendanceStats(from, to), [from, to])
  const weekdayOrder = useMemo(() => [1, 2, 3, 4, 5, 6, 0], [])

  return (
    <div className="space-y-6">
      <div className="max-w-48">
        <Select label="Period" value={days} onChange={(event) => setDays(event.target.value)} options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }]} />
      </div>
      <AsyncView state={stats} loading={<Skeleton className="h-96 rounded-xl" />}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard label="Check-ins" value={formatNumber(data.totalVisits)} hint={`${formatNumber(data.averagePerDay, { maximumFractionDigits: 1 })} per day`} />
              <StatCard label="Members who visited" value={formatNumber(data.uniqueMembers)} />
              <StatCard label="Average session" value={`${Math.round(data.averageMinutes)} min`} />
              <StatCard label="QR check-ins" value={formatPercent(data.qrShare)} hint={`${data.insideNow} inside now`} />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="lg:col-span-2">
                <CardHeader title="Daily check-ins" />
                <CardContent>
                  <BarChart dense summary={`Daily check-ins, ${formatDate(from)} to ${formatDate(to)}`} data={data.daily.map((day) => ({ label: formatDate(day.date, 'short'), values: { visits: day.visits } }))} series={[{ key: 'visits', label: 'Check-ins', colorClass: 'bg-chart-2' }]} formatValue={(value) => formatNumber(value)} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader title="By weekday" description="Average check-ins" />
                <CardContent>
                  <BarChart summary="Average check-ins by weekday" data={weekdayOrder.map((day) => ({ label: WEEKDAYS[day], values: { average: data.byWeekday[day] } }))} series={[{ key: 'average', label: 'Average', colorClass: 'bg-chart-1' }]} formatValue={(value) => formatNumber(value, { maximumFractionDigits: 1 })} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader title="By hour" description="Total check-ins, 5 am – 10 pm" />
                <CardContent>
                  <BarChart dense summary="Check-ins by hour of day" data={data.byHour.slice(5, 23).map((count, index) => ({ label: `${index + 5}:00`, values: { count } }))} series={[{ key: 'count', label: 'Check-ins', colorClass: 'bg-chart-3' }]} formatValue={(value) => formatNumber(value)} />
                </CardContent>
              </Card>
            </div>
            <Card>
              <CardHeader title={`Not seen in 2 weeks · ${data.inactive.length}`} description="Active members with no check-in in the last 14 days." />
              <CardContent className="pt-3">
                {data.inactive.length === 0 ? (
                  <EmptyState title="Everyone has been in recently" className="py-6" />
                ) : (
                  <ul className="grid gap-x-6 sm:grid-cols-2">
                    {data.inactive.map((member) => (
                      <li key={member.id} className="flex justify-between gap-3 border-b py-2 text-sm">
                        <Link to={`/owner/members/${member.id}`} className="font-medium hover:underline">{member.name}</Link>
                        <span className="text-muted-foreground">{member.lastVisit ? `Last ${formatDate(member.lastVisit)}` : 'Never'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </AsyncView>
    </div>
  )
}

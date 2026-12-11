import { CalendarCheck, ChevronLeft, ChevronRight, Clock, QrCode, ScanLine, Trophy } from 'lucide-react'
import { useState } from 'react'
import { AsyncView, Button, Card, CardContent, CardHeader, ConfirmDialog, Notice, Skeleton, StatusBadge } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader, StatTile } from '@/features/member-app'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { localDateOf, today } from '@/lib/clock'
import { addMonths, dayOfWeek, monthKey } from '@/lib/dates'
import { formatDate, formatDatePart, formatDateTime, formatNumber } from '@/lib/format'
import { getMemberAttendance, selfCheckIn, type MemberAttendance } from '@/services/member-portal'
import { useSettings } from '@/store/settings'

/** The member's own visits: month calendar, stats, history and simulated QR check-in. */
export function MemberAttendancePage() {
  const memberId = useCurrentMemberId()
  const currentMonth = monthKey(today())
  const [month, setMonth] = useState(currentMonth)
  const attendance = useAsync(() => getMemberAttendance(memberId, month), [memberId, month])
  const label = new Intl.DateTimeFormat(useSettings().regional.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))

  return (
    <>
      <MemberPageHeader title="Attendance" back={{ to: '/member', label: 'Home' }} />
      <AsyncView state={attendance} loading={<Skeleton className="h-[32rem] rounded-2xl" />}>
        {(data) => (
          <div className="space-y-6">
            {month === currentMonth && <CheckInCard data={data} memberId={memberId} />}
            <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
              <StatTile icon={CalendarCheck} label="Visits" value={data.visits} hint={label} />
              <StatTile icon={CalendarCheck} label="Previous month" value={data.previousMonthVisits} hint={data.visits >= data.previousMonthVisits ? 'Keep it up' : `${data.previousMonthVisits - data.visits} to match`} />
              <StatTile icon={Clock} label="Avg session" value={data.averageMinutes === null ? '—' : `${data.averageMinutes} min`} />
              <StatTile icon={Trophy} label="Week streak" value={data.weekStreak} hint="Weeks in a row" />
            </div>

            <div className="grid items-start gap-6 @3xl:grid-cols-[1fr_20rem]">
              <Card className="p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <Button variant="ghost" size="icon" aria-label="Previous month" disabled={month <= data.firstMonth} onClick={() => setMonth(monthKey(addMonths(`${month}-01`, -1)))}>
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <h2 className="text-lg font-bold" aria-live="polite">
                    {label}
                  </h2>
                  <Button variant="ghost" size="icon" aria-label="Next month" disabled={month >= currentMonth} onClick={() => setMonth(monthKey(addMonths(`${month}-01`, 1)))}>
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
                <MonthCalendar data={data} />
              </Card>

              <Card>
                <CardHeader title="Check-ins" description={`${data.records.length} in ${label}`} />
                <CardContent className="pt-2">
                  {data.records.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No visits this month.</p>
                  ) : (
                    <ul className="max-h-[28rem] divide-y overflow-y-auto">
                      {data.records.map((record) => (
                        <li key={record.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <div>
                            <p className="font-semibold">{formatDate(localDateOf(record.checkInAt))}</p>
                            <p className="text-muted-foreground">
                              {formatDateTime(record.checkInAt, 'time')} – {record.checkOutAt ? formatDateTime(record.checkOutAt, 'time') : 'now'}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="tabular-nums">{record.minutes === null ? <StatusBadge tone="success">Inside</StatusBadge> : `${formatNumber(record.minutes)} min`}</span>
                            <span className="text-xs text-muted-foreground">{record.method === 'qr' ? 'QR (demo)' : 'Front desk'}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </AsyncView>
    </>
  )
}

function MonthCalendar({ data }: { data: MemberAttendance }) {
  const { regional } = useSettings()
  const onDate = today()
  const first = data.days[0]?.date ?? `${data.month}-01`
  const offset = (dayOfWeek(first) - regional.weekStartsOn + 7) % 7
  const weekdays = Array.from({ length: 7 }, (_, index) => data.days.find((day) => (dayOfWeek(day.date) - regional.weekStartsOn + 7) % 7 === index)?.date ?? first)
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted-foreground" aria-hidden="true">
        {weekdays.map((date) => (
          <span key={date}>{formatDatePart(date, 'weekday').slice(0, 2)}</span>
        ))}
      </div>
      <ol className="mt-2 grid grid-cols-7 gap-1.5" aria-label="Visits by day">
        {data.days.map((day, index) => {
          const isFuture = day.date > onDate
          return (
            <li key={day.date} style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}>
              <span
                className={cn(
                  'grid aspect-square place-items-center rounded-xl text-sm font-semibold tabular-nums',
                  day.visits > 0 ? 'bg-primary text-primary-foreground' : isFuture ? 'text-muted-foreground/50' : 'bg-muted/50',
                  day.date === onDate && 'ring-2 ring-ring ring-offset-2 ring-offset-card',
                )}
              >
                <span aria-hidden="true">{Number(day.date.slice(8))}</span>
                <span className="sr-only">
                  {formatDate(day.date)}: {day.visits > 0 ? `${day.visits} ${day.visits === 1 ? 'visit' : 'visits'}` : isFuture ? 'upcoming' : 'no visit'}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-primary" aria-hidden="true" /> Visited
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded ring-2 ring-ring" aria-hidden="true" /> Today
        </span>
      </p>
    </div>
  )
}

function CheckInCard({ data, memberId }: { data: MemberAttendance; memberId: string }) {
  const [confirming, setConfirming] = useState(false)
  const checkIn = useAction(selfCheckIn, { success: 'Checked in (simulated). Have a great session!' })
  if (!data.qrEnabled) {
    return <Notice title="Check in at the front desk">QR check-in is turned off by the gym. Show your membership card at the desk.</Notice>
  }
  return (
    <Card className="flex flex-wrap items-center gap-4 border-dashed border-info/50 p-5">
      <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl', data.isInside ? 'bg-success/15 text-success' : 'bg-primary/15 text-primary')}>
        {data.isInside ? <CalendarCheck className="size-6" aria-hidden="true" /> : <QrCode className="size-6" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-bold">{data.isInside ? 'You’re checked in' : 'QR check-in'}</p>
        <p className="text-sm text-muted-foreground">
          {data.isInside ? 'The front desk checks you out when you leave.' : data.canCheckIn.ok ? 'Simulates scanning the QR code at the gym entrance. No camera is used.' : data.canCheckIn.reason}
        </p>
      </div>
      {!data.isInside && (
        <Button size="lg" disabled={!data.canCheckIn.ok || checkIn.isBusy} onClick={() => setConfirming(true)}>
          <ScanLine aria-hidden="true" /> Check in (demo)
        </Button>
      )}
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Simulate QR check-in?"
        description="In the real app you would scan the code at the entrance. Here a visit is recorded for today, and the owner portal shows you as checked in."
        confirmLabel="Check in"
        onConfirm={async () => {
          if (!(await checkIn.run(memberId)).ok) throw new Error('Not checked in')
        }}
      />
    </Card>
  )
}

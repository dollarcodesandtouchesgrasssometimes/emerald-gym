import { Bot, CalendarCheck, ChevronRight, CreditCard, Droplet, Dumbbell, Flame, IdCard, Megaphone, Minus, Pin, Play, Plus, Scale, Trophy, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, CardContent, CardHeader, ProgressBar, ProgressRing, Skeleton } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { isFeatureEnabled } from '@/config/features'
import { MemberAlerts, MembershipCard, StatTile } from '@/features/member-app'
import { minutesLabel } from '@/features/workouts'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { currentHour, today } from '@/lib/clock'
import { addDays, dayOfWeek, monthKey, weekDates } from '@/lib/dates'
import { formatDate, formatDatePart, formatNumber } from '@/lib/format'
import { formatWeight } from '@/lib/units'
import { getBodyProgress } from '@/services/body-progress'
import { getMemberAttendance, getMemberInbox, getMembershipOverview } from '@/services/member-portal'
import { addWater, deleteWater, getNutritionDay } from '@/services/nutrition'
import { getWorkoutOverview } from '@/services/workouts'
import { useMemberPreferences } from '@/store/member-preferences'
import { getSettings, useSettings } from '@/store/settings'
import type { Id } from '@/types/common'

/** Everything the home screen needs, loaded in parallel. Every call is scoped to the member. */
async function loadMemberHome(memberId: Id) {
  const date = today()
  const week = weekDates(date, getSettings().regional.weekStartsOn)
  const months = [...new Set(week.map(monthKey))]
  const [overview, nutrition, workouts, progress, inbox, ...attendanceMonths] = await Promise.all([
    getMembershipOverview(memberId),
    getNutritionDay(memberId, date),
    getWorkoutOverview(memberId),
    getBodyProgress(memberId),
    getMemberInbox(memberId),
    ...months.map((month) => getMemberAttendance(memberId, month)),
  ])
  const attendance = attendanceMonths.find((item) => item.month === monthKey(date)) ?? attendanceMonths[attendanceMonths.length - 1]
  const visited = new Set(attendanceMonths.flatMap((item) => item.days.filter((day) => day.visits > 0).map((day) => day.date)))
  // The next scheduled routine after today, for rest days.
  const upcomingDay = Array.from({ length: 7 }, (_, index) => addDays(date, index + 1)).find((day) => workouts.routines.some((routine) => routine.scheduledDays.includes(dayOfWeek(day))))
  const nextRoutine = upcomingDay ? (workouts.routines.find((routine) => routine.scheduledDays.includes(dayOfWeek(upcomingDay))) ?? null) : null
  return {
    date,
    overview,
    nutrition,
    workouts,
    nextRoutine,
    nextRoutineDate: upcomingDay ?? null,
    weight: progress.fields.weightKg,
    goalWeightKg: progress.goals.goalWeightKg,
    attendance,
    week: week.map((day) => ({ date: day, visited: visited.has(day), isFuture: day > date })),
    announcements: inbox.items.filter((item) => item.kind === 'announcement').slice(0, 2),
  }
}

type MemberHome = Awaited<ReturnType<typeof loadMemberHome>>

function greeting(): string {
  const hour = currentHour()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

/** Member home: membership, today's training and food, visits and news from the gym. */
export function MemberHomePage() {
  const memberId = useCurrentMemberId()
  const home = useAsync(() => loadMemberHome(memberId), [memberId])
  return (
    <AsyncView state={home} loading={<HomeSkeleton />}>
      {(data) => <HomeContent data={data} memberId={memberId} />}
    </AsyncView>
  )
}

function HomeContent({ data, memberId }: { data: MemberHome; memberId: Id }) {
  const { overview } = data
  const { member, current, upcoming } = overview
  const { profile, features } = useSettings()
  const show = {
    workouts: isFeatureEnabled(features, 'workouts'),
    nutrition: isFeatureEnabled(features, 'nutrition'),
    water: isFeatureEnabled(features, 'waterTracker'),
    progress: isFeatureEnabled(features, 'bodyProgress'),
    assistant: isFeatureEnabled(features, 'aiAssistant'),
  }

  return (
    <div className="space-y-7">
      <title>{`Home · ${profile.displayName}`}</title>
      <header className="motion-safe:animate-rise">
        <p className="text-sm font-medium text-muted-foreground">{formatDate(data.date, 'long')}</p>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          {greeting()}, {member.firstName}
        </h1>
      </header>

      <MemberAlerts alerts={overview.alerts} />

      {/* Membership */}
      <section aria-labelledby="membership-heading" className="grid items-start gap-4 @2xl:grid-cols-[minmax(0,22rem)_1fr]">
        <h2 id="membership-heading" className="sr-only">
          Membership
        </h2>
        <Link to="/member/card" className="block rounded-3xl transition-transform motion-safe:animate-rise motion-safe:hover:-translate-y-0.5" aria-label="Open your digital membership card">
          <MembershipCard
            name={member.fullName}
            memberCode={member.memberCode}
            planName={current?.plan?.name ?? member.plan?.name ?? null}
            status={current?.status ?? member.status}
            validFrom={null}
            validUntil={current?.membership.endDate ?? member.membership?.endDate ?? null}
          />
        </Link>
        <Card className="p-5">
          <div className="flex items-center gap-5">
            <ProgressRing value={current?.daysRemaining ?? 0} max={current?.totalDays ?? 1} label="Days remaining on your membership" colorClass={current?.status === 'expiring' ? 'text-warning' : 'text-primary'}>
              <span className="block text-3xl leading-none font-black tabular-nums">{current?.daysRemaining ?? 0}</span>
              <span className="text-xs text-muted-foreground">days left</span>
            </ProgressRing>
            <dl className="min-w-0 flex-1 space-y-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Plan</dt>
                <dd className="font-semibold">{current?.plan?.name ?? 'No active plan'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{current ? 'Expires' : 'Ended'}</dt>
                <dd className="font-semibold">{current ? formatDate(current.membership.endDate) : member.membership ? formatDate(member.membership.endDate) : '—'}</dd>
              </div>
              {upcoming && (
                <div>
                  <dt className="text-muted-foreground">Next</dt>
                  <dd className="font-semibold">
                    {upcoming.plan?.name} from {formatDate(upcoming.membership.startDate, 'short')}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <nav aria-label="Membership shortcuts" className="mt-5 grid grid-cols-4 gap-2">
            <Shortcut to="/member/card" icon={IdCard} label="Card" />
            <Shortcut to="/member/membership" icon={Wallet} label="Plan" />
            <Shortcut to="/member/payments" icon={CreditCard} label="Payments" />
            <Shortcut to="/member/attendance" icon={CalendarCheck} label="Visits" />
          </nav>
        </Card>
      </section>

      {/* Today */}
      <section aria-labelledby="today-heading" className="space-y-3">
        <SectionTitle id="today-heading">Today</SectionTitle>
        {(show.nutrition || show.workouts || show.progress) && (
          <nav aria-label="Quick actions" className="grid grid-cols-4 gap-2">
            {show.nutrition && <Shortcut to="/member/nutrition" icon={Flame} label="Log food" />}
            {show.workouts && <Shortcut to="/member/workouts" icon={Dumbbell} label="Workout" />}
            {show.nutrition && <Shortcut to="/member/meal-plan" icon={CalendarCheck} label="Meal plan" />}
            {show.progress && <Shortcut to="/member/progress" icon={Scale} label="Progress" />}
          </nav>
        )}
        <div className="grid gap-4 @2xl:grid-cols-2">
          {show.workouts && <WorkoutCard data={data} />}
          {show.nutrition && <NutritionCard data={data} />}
          {show.water && <WaterCard data={data} memberId={memberId} />}
          {show.progress && <ProgressCard data={data} />}
          <AttendanceCard data={data} />
          {show.assistant && (
            <Link to="/member/assistant" className="flex items-center gap-3 rounded-xl border bg-card p-5 hover:bg-muted/40">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <Bot className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Fitness assistant</span>
                <span className="block text-sm text-muted-foreground">Ask about workouts, meals and your progress (demo answers)</span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>

      {/* Announcements */}
      <section aria-labelledby="news-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionTitle id="news-heading">From your gym</SectionTitle>
          <Link to="/member/notifications" className="inline-flex min-h-10 items-center gap-0.5 rounded-md text-sm font-semibold text-primary">
            All updates <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {data.announcements.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">No announcements right now.</p>
        ) : (
          <ul className="grid gap-3 @2xl:grid-cols-2">
            {data.announcements.map((announcement) => (
              <li key={announcement.id} className="flex gap-3 rounded-2xl border bg-card p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                  {announcement.isPinned ? <Pin className="size-4" aria-label="Pinned" /> : <Megaphone className="size-4" aria-hidden="true" />}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{announcement.title}</p>
                  <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">{announcement.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-bold tracking-tight">
      {children}
    </h2>
  )
}

function Shortcut({ to, icon: Icon, label }: { to: string; icon: typeof IdCard; label: string }) {
  return (
    <Link to={to} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-muted/60 text-xs font-semibold transition-colors hover:bg-accent hover:text-accent-foreground">
      <Icon className="size-5" aria-hidden="true" />
      {label}
    </Link>
  )
}

function WorkoutCard({ data }: { data: MemberHome }) {
  const { workouts } = data
  const routine = workouts.today.routines[0] ?? null
  const done = workouts.today.doneToday[0] ?? null
  const shown = routine ?? data.nextRoutine
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={workouts.active ? 'Workout in progress' : done ? 'Workout done' : routine ? "Today's workout" : 'Rest day'}
        description={
          workouts.active
            ? workouts.active.name
            : done
              ? `${done.name} · ${minutesLabel(done.minutes)} · ${done.setCount} sets`
              : routine
                ? `${routine.name}${routine.trainerName ? ` · from ${routine.trainerName}` : ''}`
                : data.nextRoutine
                  ? `Next: ${data.nextRoutine.name}${data.nextRoutineDate ? ` on ${formatDatePart(data.nextRoutineDate, 'weekday')}` : ''}`
                  : 'No routines yet. Pick a program or ask your trainer.'
        }
        action={
          <ButtonLink to="/member/workouts" variant="ghost" size="sm">
            Plan
          </ButtonLink>
        }
      />
      <CardContent className="space-y-3 pt-3">
        {workouts.active ? (
          <ButtonLink to={`/member/workouts/session/${workouts.active.id}`} className="w-full">
            <Play aria-hidden="true" /> Continue workout
          </ButtonLink>
        ) : (
          shown &&
          !done && (
            <ul className="divide-y text-sm">
              {shown.exercises.slice(0, 4).map((item, index) => (
                <li key={`${item.exerciseId}-${index}`} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <Dumbbell className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{data.workouts.exerciseNames[item.exerciseId] ?? 'Exercise'}</span>
                  </span>
                  <span className="shrink-0 font-medium text-muted-foreground tabular-nums">{item.reps ? `${item.sets} × ${item.reps}` : `${item.durationMinutes} min`}</span>
                </li>
              ))}
            </ul>
          )
        )}
        <p className="text-xs text-muted-foreground">
          {workouts.stats.thisWeek} {workouts.stats.thisWeek === 1 ? 'workout' : 'workouts'} this week · {workouts.stats.last30Days} in the last 30 days
        </p>
      </CardContent>
    </Card>
  )
}

function ProgressCard({ data }: { data: MemberHome }) {
  const { weightUnit } = useMemberPreferences()
  const { weight, goalWeightKg } = data
  const change = weight.change30Days
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-1.5 font-semibold">
          <Scale className="size-4 text-chart-1" aria-hidden="true" /> Body progress
        </p>
        <ButtonLink to="/member/progress" variant="ghost" size="sm">
          Log
        </ButtonLink>
      </div>
      {weight.current ? (
        <div className="mt-3 grid grid-cols-3 gap-3">
          <StatTile label="Now" value={formatWeight(weight.current.value, weightUnit)} className="bg-muted/40 p-3" />
          <StatTile label="30 days" value={change === null ? '—' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${formatWeight(Math.abs(change), weightUnit)}`} className="bg-muted/40 p-3" />
          <StatTile label="Goal" value={goalWeightKg ? formatWeight(goalWeightKg, weightUnit) : '—'} className="bg-muted/40 p-3" />
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">No weigh-ins yet. Log one to start tracking.</p>
      )}
      {weight.current && <p className="mt-2 text-xs text-muted-foreground">Last weigh-in {formatDate(weight.current.date, 'medium')}</p>}
    </Card>
  )
}

function NutritionCard({ data }: { data: MemberHome }) {
  const { nutrition } = data
  const targets = nutrition.targets
  const left = Math.max(0, targets.calories - nutrition.totals.calories)
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="font-semibold">Nutrition</p>
        <ButtonLink to="/member/nutrition" variant="ghost" size="sm">
          {nutrition.totals.calories > 0 ? 'Diary' : 'Log food'}
        </ButtonLink>
      </div>
      <div className="flex items-center gap-5">
        <ProgressRing value={nutrition.totals.calories} max={targets.calories} label="Calories eaten today" colorClass="text-chart-3">
          <span className="block text-2xl leading-none font-black tabular-nums">{formatNumber(Math.round(nutrition.totals.calories))}</span>
          <span className="text-xs text-muted-foreground">of {formatNumber(targets.calories)} kcal</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Flame className="size-4 text-chart-3" aria-hidden="true" />
            {formatNumber(Math.round(left))} kcal left
          </p>
          <Macro label="Protein" value={nutrition.totals.proteinGrams} target={targets.proteinGrams} colorClass="bg-chart-1" />
          <Macro label="Carbs" value={nutrition.totals.carbsGrams} target={targets.carbsGrams} colorClass="bg-chart-3" />
          <Macro label="Fat" value={nutrition.totals.fatGrams} target={targets.fatGrams} colorClass="bg-chart-2" />
        </div>
      </div>
      {targets.isDefault && <p className="mt-3 text-xs text-muted-foreground">General starting targets. Set your own on Calories & targets.</p>}
    </Card>
  )
}

function WaterCard({ data, memberId }: { data: MemberHome; memberId: Id }) {
  const { glassMillilitres } = useMemberPreferences()
  const add = useAction(addWater)
  const undo = useAction(deleteWater)
  const target = data.nutrition.targets.waterMillilitres
  const drunk = data.nutrition.water.total
  const last = data.nutrition.water.entries[data.nutrition.water.entries.length - 1]
  const glassesLeft = Math.max(0, Math.ceil((target - drunk) / glassMillilitres))
  return (
    <Card className="p-5">
      <div className="flex items-center gap-5">
        <ProgressRing value={drunk} max={target} label="Water today" colorClass="text-chart-2">
          <span className="block text-2xl leading-none font-black tabular-nums">{formatNumber(drunk / 1000, { maximumFractionDigits: 2 })}</span>
          <span className="text-xs text-muted-foreground">of {formatNumber(target / 1000, { maximumFractionDigits: 1 })} L</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Droplet className="size-4 text-chart-2" aria-hidden="true" /> Water
          </p>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {glassesLeft === 0 ? 'Goal reached. Nice work!' : `${glassesLeft} more ${glassesLeft === 1 ? 'glass' : 'glasses'} (${glassMillilitres} ml) to go`}
          </p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" className="h-10" disabled={add.isBusy} onClick={() => add.run(memberId, data.date, glassMillilitres)}>
              <Plus aria-hidden="true" /> Add glass
            </Button>
            <Button size="icon" variant="secondary" disabled={undo.isBusy || !last} onClick={() => last && undo.run(memberId, last.id)} aria-label={last ? `Undo last entry (${last.millilitres} ml)` : 'Nothing to undo'}>
              <Minus aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}

function AttendanceCard({ data }: { data: MemberHome }) {
  const { attendance } = data
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Visits this month</p>
          <p className="text-sm text-muted-foreground">{attendance.isInside ? 'You are checked in now' : `Last month: ${attendance.previousMonthVisits}`}</p>
        </div>
        <ButtonLink to="/member/attendance" variant="ghost" size="sm">
          History
        </ButtonLink>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <StatTile icon={CalendarCheck} label="Visits" value={attendance.visits} className="bg-muted/40" />
        <StatTile icon={Trophy} label="Week streak" value={attendance.weekStreak} className="bg-muted/40" />
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5 text-center" aria-label="This week">
        {data.week.map((day) => (
          <li key={day.date}>
            <span className="block text-[0.7rem] text-muted-foreground" aria-hidden="true">
              {formatDatePart(day.date, 'weekday').slice(0, 2)}
            </span>
            <span
              className={cn(
                'mx-auto mt-1 grid aspect-square w-full max-w-9 place-items-center rounded-full text-xs font-bold',
                day.visited ? 'bg-primary text-primary-foreground' : day.isFuture ? 'border border-dashed text-muted-foreground' : 'bg-muted',
                day.date === data.date && 'ring-2 ring-ring ring-offset-2 ring-offset-card',
              )}
            >
              <span aria-hidden="true">{Number(day.date.slice(8))}</span>
              <span className="sr-only">
                {formatDate(day.date)}: {day.visited ? 'visited' : day.isFuture ? 'upcoming' : 'no visit'}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Macro({ label, value, target, colorClass }: { label: string; value: number; target: number; colorClass: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums">
          {formatNumber(Math.round(value))} / {formatNumber(target)} g
        </span>
      </div>
      <ProgressBar value={value} max={target} label={`${label} today`} colorClass={colorClass} />
    </div>
  )
}

function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-16 w-2/3" />
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,22rem)_1fr]">
        <Skeleton className="aspect-[1.586] rounded-3xl" />
        <Skeleton className="h-52 rounded-xl" />
      </div>
      <div className="grid gap-4 @2xl:grid-cols-2">
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
      </div>
    </div>
  )
}

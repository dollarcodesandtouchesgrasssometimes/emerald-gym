import { Award, ChevronRight, Droplet, Flame, Lock, Megaphone, Minus, Pin, Play, Plus, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AsyncView, Button, ButtonLink, ProgressBar, ProgressRing, Skeleton } from '@/components/ui'
import { isFeatureEnabled } from '@/config/features'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberAlerts, MembershipCard } from '@/features/member-app'
import { minutesLabel, useStartWorkout } from '@/features/workouts'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { currentHour, today } from '@/lib/clock'
import { cn } from '@/lib/cn'
import { addDays, dayOfWeek, monthKey, weekDates } from '@/lib/dates'
import { formatDate, formatDatePart, formatNumber } from '@/lib/format'
import { getMemberAttendance, getMemberInbox, getMembershipOverview } from '@/services/member-portal'
import { addWater, deleteWater, getNutritionDay } from '@/services/nutrition'
import { getAchievements, getWorkoutOverview } from '@/services/workouts'
import { useMemberPreferences } from '@/store/member-preferences'
import { getSettings, useSettings } from '@/store/settings'
import type { Id } from '@/types/common'

/** Everything the home screen needs, loaded in parallel. Every call is scoped to the member. */
async function loadMemberHome(memberId: Id) {
  const date = today()
  const week = weekDates(date, getSettings().regional.weekStartsOn)
  const months = [...new Set(week.map(monthKey))]
  const [overview, nutrition, workouts, achievements, inbox, ...attendanceMonths] = await Promise.all([
    getMembershipOverview(memberId),
    getNutritionDay(memberId, date),
    getWorkoutOverview(memberId),
    getAchievements(memberId),
    getMemberInbox(memberId),
    ...months.map((month) => getMemberAttendance(memberId, month)),
  ])
  const visited = new Set(attendanceMonths.flatMap((item) => item.days.filter((day) => day.visits > 0).map((day) => day.date)))
  const trained = new Set(workouts.week.filter((day) => day.sessions.length > 0).map((day) => day.date))
  // The next scheduled routine after today, for rest days.
  const upcomingDay = Array.from({ length: 7 }, (_, index) => addDays(date, index + 1)).find((day) => workouts.routines.some((routine) => routine.scheduledDays.includes(dayOfWeek(day))))
  const nextRoutine = upcomingDay ? (workouts.routines.find((routine) => routine.scheduledDays.includes(dayOfWeek(upcomingDay))) ?? null) : null
  const plannedPerWeek = new Set(workouts.routines.flatMap((routine) => routine.scheduledDays)).size
  return {
    date,
    overview,
    nutrition,
    workouts,
    achievements,
    nextRoutine,
    nextRoutineDate: upcomingDay ?? null,
    plannedPerWeek,
    week: week.map((day) => ({ date: day, visited: visited.has(day), trained: trained.has(day), isFuture: day > date })),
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

/** Member home: today's training, fuel and water, the card, streaks and news from the gym. */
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
  const { overview, achievements } = data
  const { member } = overview
  const { profile, features } = useSettings()
  const show = {
    workouts: isFeatureEnabled(features, 'workouts'),
    nutrition: isFeatureEnabled(features, 'nutrition'),
    water: isFeatureEnabled(features, 'waterTracker'),
    card: isFeatureEnabled(features, 'digitalCard'),
  }

  return (
    <div className="space-y-6">
      <title>{`Home · ${profile.displayName}`}</title>
      <header className="flex items-end justify-between gap-4 motion-safe:animate-rise">
        <div className="min-w-0">
          <p className="eyebrow">{formatDate(data.date, 'long')}</p>
          <h1 className="mt-2 font-display text-[clamp(1.6rem,8vw,1.9rem)] leading-[1.05] font-semibold tracking-tight sm:text-[2.4rem]">
            {greeting()},
            <br className="sm:hidden" /> {member.firstName}
          </h1>
        </div>
        {achievements.visitStreak > 0 && (
          <p className="flex shrink-0 items-center gap-1.5 rounded-full border border-highlight/30 bg-highlight/10 px-3 py-1.5 text-xs font-semibold text-highlight">
            <Flame className="size-4" aria-hidden="true" />
            {achievements.visitStreak}-week streak
          </p>
        )}
      </header>

      <WeekStrip data={data} />

      <MemberAlerts alerts={overview.alerts} />

      <div className="grid gap-5 @3xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {show.workouts && <WorkoutHero data={data} memberId={memberId} />}
          <TodayRings data={data} memberId={memberId} show={show} />
        </div>
        <div className="space-y-5">
          {show.card && <CardPreview data={data} />}
          <Goals data={data} />
        </div>
      </div>

      <Badges data={data} />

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
              <li key={announcement.id} className="flex gap-3 rounded-[1.25rem] border border-border/70 bg-card p-4">
                {announcement.isPinned ? <Pin className="mt-0.5 size-4 shrink-0 text-primary" aria-label="Pinned" /> : <Megaphone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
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
    <h2 id={id} className="font-display text-lg font-semibold tracking-tight">
      {children}
    </h2>
  )
}

/** This week at a glance: gym visits and finished workouts per day. */
function WeekStrip({ data }: { data: MemberHome }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="This week">
      {data.week.map((day) => {
        const isToday = day.date === data.date
        return (
          <li key={day.date}>
            <span className={cn('flex flex-col items-center gap-1 rounded-2xl py-2.5 transition-colors', isToday ? 'bg-highlight text-background' : 'bg-card/60')}>
              <span className={cn('text-[0.65rem] font-semibold tracking-wider uppercase', isToday ? 'opacity-80' : 'text-muted-foreground')} aria-hidden="true">
                {formatDatePart(day.date, 'weekday').slice(0, 2)}
              </span>
              <span className={cn('font-display text-base font-bold tabular-nums', day.isFuture && !isToday && 'text-muted-foreground')} aria-hidden="true">
                {Number(day.date.slice(8))}
              </span>
              <span className="flex h-1.5 gap-1" aria-hidden="true">
                {day.visited && <span className={cn('size-1.5 rounded-full', isToday ? 'bg-background' : 'bg-primary')} />}
                {day.trained && <span className={cn('size-1.5 rounded-full', isToday ? 'bg-background/60' : 'bg-highlight')} />}
              </span>
              <span className="sr-only">
                {formatDate(day.date)}: {day.isFuture ? 'upcoming' : [day.visited ? 'gym visit' : 'no visit', day.trained ? 'workout logged' : null].filter(Boolean).join(', ')}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Cinematic photo card for today's (or the next) workout. */
function WorkoutHero({ data, memberId }: { data: MemberHome; memberId: Id }) {
  const start = useStartWorkout(memberId)
  const { workouts } = data
  const routine = workouts.today.routines[0] ?? null
  const done = workouts.today.doneToday[0] ?? null
  const shown = routine ?? data.nextRoutine
  const eyebrow = workouts.active ? 'In progress' : done ? 'Done today' : routine ? "Today's workout" : data.nextRoutine && data.nextRoutineDate ? `Next · ${formatDatePart(data.nextRoutineDate, 'weekday')}` : 'Rest day'
  const title = workouts.active?.name ?? done?.name ?? shown?.name ?? 'Plan your week'
  const meta = done
    ? `${minutesLabel(done.minutes)} · ${done.setCount} sets`
    : shown
      ? `${shown.exercises.length} exercises · ${shown.exercises.reduce((sum, item) => sum + item.sets, 0)} sets`
      : 'Pick a program or build your own routine.'

  return (
    <section aria-label="Workout" className="relative isolate flex min-h-[22rem] flex-col justify-end overflow-hidden rounded-[1.75rem] p-5 shadow-lift motion-safe:animate-rise sm:min-h-[24rem] sm:p-7">
      <img src="/images/hero-strength.webp" alt="" className="absolute inset-0 -z-20 size-full scale-110 object-cover object-[50%_25%]" loading="lazy" decoding="async" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(9_13_12/0.1)_0%,rgb(9_13_12/0.45)_45%,rgb(9_13_12/0.94)_100%)]" aria-hidden="true" />
      <div className="dark text-foreground">
        <p className="eyebrow text-highlight">{eyebrow}</p>
        <h2 className="mt-2 font-athletic text-[2.6rem] leading-[0.95] tracking-tight uppercase sm:text-[3.2rem]">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{meta}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {workouts.active ? (
            <ButtonLink to={`/member/workouts/session/${workouts.active.id}`} size="lg" variant="highlight">
              <Play aria-hidden="true" /> Continue
            </ButtonLink>
          ) : routine && !done ? (
            <Button size="lg" variant="highlight" disabled={start.isBusy} onClick={() => start.run({ routineId: routine.id })}>
              <Play aria-hidden="true" /> Start workout
            </Button>
          ) : (
            <ButtonLink to="/member/workouts" size="lg" variant="highlight">
              {shown ? 'Open planner' : 'Choose a program'}
            </ButtonLink>
          )}
          <span className="text-xs text-muted-foreground">
            {workouts.stats.thisWeek} this week · {workouts.stats.last30Days} in 30 days
          </span>
        </div>
      </div>
    </section>
  )
}

/** Training, fuel and water for today as three rings, with a one-tap glass of water. */
function TodayRings({ data, memberId, show }: { data: MemberHome; memberId: Id; show: { workouts: boolean; nutrition: boolean; water: boolean } }) {
  const { glassMillilitres } = useMemberPreferences()
  const add = useAction(addWater)
  const undo = useAction(deleteWater)
  const { nutrition, workouts } = data
  const weeklyTarget = Math.max(1, data.plannedPerWeek || 3)
  const water = nutrition.water
  const last = water.entries[water.entries.length - 1]
  if (!show.workouts && !show.nutrition && !show.water) return null

  return (
    <section aria-labelledby="today-heading" className="rounded-[1.75rem] border border-border/70 bg-card p-5 shadow-soft sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <SectionTitle id="today-heading">Today</SectionTitle>
        {show.nutrition && (
          <Link to="/member/nutrition" className="inline-flex min-h-10 items-center gap-0.5 text-sm font-semibold text-primary">
            Log food <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-4">
        {show.workouts && (
          <Ring label="Training" sub={`of ${weeklyTarget} this week`} value={workouts.stats.thisWeek} max={weeklyTarget} colorClass="text-highlight">
            {workouts.stats.thisWeek}
          </Ring>
        )}
        {show.nutrition && (
          <Ring label="Fuel" sub={`of ${formatNumber(nutrition.targets.calories)} kcal`} value={nutrition.totals.calories} max={nutrition.targets.calories} colorClass="text-primary">
            {formatNumber(Math.round(nutrition.totals.calories))}
          </Ring>
        )}
        {show.water && (
          <Ring label="Water" sub={`of ${formatNumber(nutrition.targets.waterMillilitres / 1000, { maximumFractionDigits: 1 })} L`} value={water.total} max={nutrition.targets.waterMillilitres} colorClass="text-info">
            {formatNumber(water.total / 1000, { maximumFractionDigits: 1 })}
          </Ring>
        )}
      </div>
      {show.water && (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-muted/50 p-2 pl-4">
          <p className="flex min-w-0 items-center gap-2 text-sm" aria-live="polite">
            <Droplet className="size-4 shrink-0 text-info" aria-hidden="true" />
            <span className="truncate">{water.total >= nutrition.targets.waterMillilitres ? 'Water goal reached' : `${glassMillilitres} ml per glass`}</span>
          </p>
          <span className="flex shrink-0 gap-1.5">
            <Button size="icon" variant="ghost" disabled={undo.isBusy || !last} onClick={() => last && undo.run(memberId, last.id)} aria-label={last ? `Undo last entry (${last.millilitres} ml)` : 'Nothing to undo'}>
              <Minus aria-hidden="true" />
            </Button>
            <Button size="sm" className="h-10" disabled={add.isBusy} onClick={() => add.run(memberId, data.date, glassMillilitres)}>
              <Plus aria-hidden="true" /> Glass
            </Button>
          </span>
        </div>
      )}
      {show.nutrition && nutrition.targets.isDefault && <p className="mt-3 text-xs text-muted-foreground">Fuel uses a general 2,000 kcal starting point.</p>}
    </section>
  )
}

function Ring({ label, sub, value, max, colorClass, children }: { label: string; sub: string; value: number; max: number; colorClass: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center">
      <ProgressRing value={value} max={max} label={`${label}: ${Math.round(value)} ${sub}`} size={96} colorClass={colorClass}>
        <span className="stat-number block text-xl leading-none">{children}</span>
      </ProgressRing>
      <p className="mt-2 text-[0.68rem] font-bold tracking-[0.16em] uppercase">{label}</p>
      <p className="text-[0.7rem] text-muted-foreground">{sub}</p>
    </div>
  )
}

/** The card with its status, days left and a renew prompt when it matters. */
function CardPreview({ data }: { data: MemberHome }) {
  const { member, current, upcoming } = data.overview
  const needsRenewal = !current || current.status === 'expiring'
  return (
    <section aria-label="Membership" className="space-y-3">
      <Link to="/member/card" className="block rounded-[1.6rem] transition-transform duration-200 motion-safe:hover:-translate-y-0.5" aria-label="Open your membership card and check-in code">
        <MembershipCard
          name={member.fullName}
          memberCode={member.memberCode}
          planName={current?.plan?.name ?? member.plan?.name ?? null}
          status={current?.status ?? member.status}
          validFrom={null}
          validUntil={current?.membership.endDate ?? member.membership?.endDate ?? null}
        />
      </Link>
      <div className="flex items-center justify-between gap-3 rounded-[1.25rem] border border-border/70 bg-card px-4 py-3">
        <p className="min-w-0 text-sm">
          {current ? (
            <>
              <span className="stat-number text-lg">{current.daysRemaining}</span> <span className="text-muted-foreground">days left</span>
              {upcoming && <span className="block truncate text-xs text-muted-foreground">Next: {upcoming.plan?.name} from {formatDate(upcoming.membership.startDate, 'short')}</span>}
            </>
          ) : (
            <span className="text-muted-foreground">{upcoming ? `Next plan starts ${formatDate(upcoming.membership.startDate, 'short')}` : 'No active membership'}</span>
          )}
        </p>
        {needsRenewal && !upcoming ? (
          <ButtonLink to="/member/membership#renew" size="sm">
            <RefreshCw aria-hidden="true" /> Renew
          </ButtonLink>
        ) : (
          <ButtonLink to="/member/membership" variant="ghost" size="sm">
            Details <ChevronRight aria-hidden="true" />
          </ButtonLink>
        )}
      </div>
    </section>
  )
}

/** This month's goals and the two weekly streaks. */
function Goals({ data }: { data: MemberHome }) {
  const { achievements } = data
  return (
    <section aria-labelledby="goals-heading" className="rounded-[1.75rem] border border-border/70 bg-card p-5 shadow-soft sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <SectionTitle id="goals-heading">{formatDatePart(data.date, 'month')} goals</SectionTitle>
        <span className="text-xs text-muted-foreground">Resets monthly</span>
      </div>
      <div className="mt-4 space-y-4">
        {achievements.goals.map((goal) => (
          <div key={goal.id}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span>{goal.label}</span>
              <span className="stat-number">
                {goal.value}
                <span className="text-muted-foreground"> / {goal.target}</span>
              </span>
            </div>
            <ProgressBar value={goal.value} max={goal.target} label={`${goal.label} this month`} colorClass={goal.value >= goal.target ? 'bg-highlight' : 'bg-primary'} />
          </div>
        ))}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border/60 pt-4">
        <div>
          <dt className="eyebrow">Visit streak</dt>
          <dd className="stat-number mt-1 text-2xl">
            {achievements.visitStreak} <span className="text-sm font-medium text-muted-foreground">{achievements.visitStreak === 1 ? 'week' : 'weeks'}</span>
          </dd>
        </div>
        <div>
          <dt className="eyebrow">Workout streak</dt>
          <dd className="stat-number mt-1 text-2xl">
            {achievements.workoutStreak} <span className="text-sm font-medium text-muted-foreground">{achievements.workoutStreak === 1 ? 'week' : 'weeks'}</span>
          </dd>
        </div>
      </dl>
    </section>
  )
}

/** Earned badges first, then the next ones with progress. */
function Badges({ data }: { data: MemberHome }) {
  const badges = [...data.achievements.badges].sort((a, b) => Number(b.earned) - Number(a.earned))
  const earned = badges.filter((badge) => badge.earned).length
  return (
    <section aria-labelledby="badges-heading" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <SectionTitle id="badges-heading">Achievements</SectionTitle>
        <span className="text-sm text-muted-foreground">
          {earned} of {badges.length} earned
        </span>
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-5 md:px-0">
        {badges.map((badge) => (
          <li key={badge.id} className={cn('flex w-36 shrink-0 snap-start flex-col rounded-[1.25rem] border p-4 md:w-auto', badge.earned ? 'border-highlight/30 bg-highlight/8' : 'border-border/70 bg-card')}>
            <span className={cn('grid size-10 place-items-center rounded-full', badge.earned ? 'bg-highlight text-background' : 'bg-muted text-muted-foreground')}>
              {badge.earned ? <Award className="size-5" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
            </span>
            <p className="mt-3 text-sm leading-tight font-semibold">{badge.label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{badge.description}</p>
            <p className="mt-auto pt-3 text-[0.7rem] font-semibold">
              {badge.earned ? <span className="text-highlight">Earned</span> : <span className="text-muted-foreground tabular-nums">{Math.min(badge.value, badge.target)} / {badge.target}</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-20" />
      <div className="grid gap-5 @3xl:grid-cols-[1.35fr_1fr]">
        <Skeleton className="h-96 rounded-[1.75rem]" />
        <Skeleton className="aspect-[1.586] rounded-[1.6rem]" />
      </div>
    </div>
  )
}

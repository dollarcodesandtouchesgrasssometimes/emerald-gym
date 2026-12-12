import { CalendarDays, Copy, Dumbbell, History, LibraryBig, Pencil, Play, Plus, Trash2, Trophy, UserRoundCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, CardContent, CardHeader, ConfirmDialog, EmptyState, Skeleton, StatusBadge, Tabs } from '@/components/ui'
import { difficultyLabels, muscleLabels } from '@/domain/workouts'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader, PhotoBanner, StatTile } from '@/features/member-app'
import { minutesLabel, useStartWorkout, weekdayShort, workoutCover } from '@/features/workouts'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { formatDate, formatDatePart, formatNumber } from '@/lib/format'
import { formatWeight } from '@/lib/units'
import { addProgramToRoutines, deleteRoutine, deleteSession, duplicateRoutine, getPersonalRecords, getWorkoutOverview, listSessionHistory, type RoutineView, type WorkoutOverview } from '@/services/workouts'
import { useMemberPreferences } from '@/store/member-preferences'

type View = 'week' | 'routines' | 'history' | 'records'
const views: View[] = ['week', 'routines', 'history', 'records']

/** Workout hub: this week, routines and programs, history and personal records. */
export function WorkoutsPage() {
  const memberId = useCurrentMemberId()
  const [params, setParams] = useSearchParams()
  const view = (views.includes(params.get('view') as View) ? params.get('view') : 'week') as View
  const overview = useAsync(() => getWorkoutOverview(memberId), [memberId])

  return (
    <>
      <MemberPageHeader
        title="Workouts"
        actions={
          <ButtonLink to="/member/exercises" variant="secondary" size="sm">
            <LibraryBig aria-hidden="true" /> Exercises
          </ButtonLink>
        }
      />
      <div className="space-y-5">
        <PhotoBanner image="/images/athlete.webp" eyebrow="Training" title="Show up. Log it." position="50% 30%">
          Your week, routines, history and personal records.
        </PhotoBanner>
        <Tabs
          id="workouts"
          label="Workout sections"
          value={view}
          onChange={(next) => setParams(next === 'week' ? {} : { view: next }, { replace: true })}
          items={[
            { value: 'week', label: 'This week' },
            { value: 'routines', label: 'Routines' },
            { value: 'history', label: 'History' },
            { value: 'records', label: 'Records' },
          ]}
        />
        <div role="tabpanel" id="workouts-panel" aria-labelledby={`workouts-${view}`}>
          {view === 'week' && (
            <AsyncView state={overview} loading={<Skeleton className="h-96 rounded-2xl" />}>
              {(data) => <WeekView data={data} memberId={memberId} />}
            </AsyncView>
          )}
          {view === 'routines' && (
            <AsyncView state={overview} loading={<Skeleton className="h-96 rounded-2xl" />}>
              {(data) => <RoutinesView data={data} memberId={memberId} />}
            </AsyncView>
          )}
          {view === 'history' && <HistoryView memberId={memberId} />}
          {view === 'records' && <RecordsView memberId={memberId} />}
        </div>
      </div>
    </>
  )
}

const useStart = useStartWorkout

function WeekView({ data, memberId }: { data: WorkoutOverview; memberId: string }) {
  const start = useStart(memberId)
  return (
    <div className="space-y-5">
      {data.active && (
        <Card className="border-primary bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-primary">Workout in progress</p>
              <p className="text-lg font-bold">{data.active.name}</p>
              <p className="text-sm text-muted-foreground">{data.active.setCount} sets done so far</p>
            </div>
            <ButtonLink to={`/member/workouts/session/${data.active.id}`}>
              <Play aria-hidden="true" /> Continue
            </ButtonLink>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="Today" description={data.today.routines.length ? 'Scheduled for today' : 'Nothing scheduled today'} />
        <CardContent className="space-y-3 pt-3">
          {data.today.doneToday.map((session) => (
            <Link key={session.id} to={`/member/workouts/session/${session.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-success/10 p-3">
              <span>
                <span className="block font-semibold">{session.name}</span>
                <span className="text-sm text-muted-foreground">
                  Done · {minutesLabel(session.minutes)} · {session.setCount} sets
                </span>
              </span>
              <StatusBadge tone="success">Completed</StatusBadge>
            </Link>
          ))}
          {data.today.routines.map((routine) => (
            <div key={routine.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-2.5">
              <img src={workoutCover(routine.name)} alt="" className="size-14 shrink-0 rounded-xl object-cover" loading="lazy" decoding="async" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{routine.name}</p>
                <p className="text-sm text-muted-foreground">
                  {routine.exercises.length} exercises{routine.trainerName ? ` · from ${routine.trainerName}` : ''}
                </p>
              </div>
              <Button disabled={start.isBusy || !!data.active} onClick={() => start.run({ routineId: routine.id })}>
                <Play aria-hidden="true" /> Start
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={start.isBusy || !!data.active} onClick={() => start.run({ empty: true })}>
              <Plus aria-hidden="true" /> Quick workout
            </Button>
            {!data.routines.length && (
              <ButtonLink to="/member/workouts?view=routines" variant="ghost">
                Choose a program
              </ButtonLink>
            )}
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="week-heading" className="space-y-2">
        <h2 id="week-heading" className="font-bold">
          This week
        </h2>
        <ol className="grid grid-cols-7 gap-1.5">
          {data.week.map((day) => {
            const done = day.sessions.length > 0
            const planned = day.routines.length > 0
            return (
              <li key={day.date} className={cn('flex min-h-20 flex-col items-center gap-1 rounded-xl border p-1.5 text-center', day.isToday && 'border-primary', done ? 'bg-success/10' : 'bg-card')}>
                <span className="text-xs font-medium">{formatDatePart(day.date, 'weekday')}</span>
                <span className="text-sm font-bold">{Number(day.date.slice(8))}</span>
                <span className="sr-only">
                  {done ? `Done: ${day.sessions.map((session) => session.name).join(', ')}` : planned ? `Planned: ${day.routines.map((routine) => routine.name).join(', ')}` : 'Rest day'}
                  {planned && !done && day.isPast ? ', missed' : ''}
                </span>
                <span aria-hidden="true" className={cn('mt-auto text-[10px] leading-tight', done ? 'font-semibold text-success' : planned ? (day.isPast ? 'text-warning' : 'text-primary') : 'text-muted-foreground')}>
                  {done ? '✓ Done' : planned ? (day.isPast ? 'Missed' : day.routines[0].name.split(/[·(]/)[0].trim().slice(0, 10)) : 'Rest'}
                </span>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="grid grid-cols-3 gap-3">
        <StatTile icon={CalendarDays} label="This week" value={String(data.stats.thisWeek)} />
        <StatTile icon={Dumbbell} label="Last 30 days" value={String(data.stats.last30Days)} />
        <StatTile icon={History} label="All time" value={String(data.stats.totalSessions)} />
      </div>

      {data.recent.length > 0 && (
        <Card>
          <CardHeader title="Recent workouts" action={<ButtonLink to="/member/workouts?view=history" variant="ghost" size="sm">All</ButtonLink>} />
          <ul className="divide-y px-2 pb-2">
            {data.recent.slice(0, 3).map((session) => (
              <li key={session.id}>
                <Link to={`/member/workouts/session/${session.id}`} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/50">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{session.name}</span>
                    <span className="text-sm text-muted-foreground">{formatDate(session.date, 'medium')}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">{minutesLabel(session.minutes)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function RoutinesView({ data, memberId }: { data: WorkoutOverview; memberId: string }) {
  const start = useStart(memberId)
  const [deleting, setDeleting] = useState<RoutineView | null>(null)
  const duplicate = useAction(duplicateRoutine, { success: (routine) => `Created “${routine.name}”. Edit it to make it yours.` })
  const remove = useAction(deleteRoutine, { success: 'Routine deleted.' })
  const addProgram = useAction(addProgramToRoutines, { success: (count) => `Added ${count} ${count === 1 ? 'routine' : 'routines'} to your week.` })

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">My routines</h2>
        <ButtonLink to="/member/workouts/routines/new" size="sm">
          <Plus aria-hidden="true" /> New routine
        </ButtonLink>
      </div>
      {data.routines.length === 0 ? (
        <EmptyState icon={Dumbbell} title="No routines yet" description="Start from a program below or build your own." />
      ) : (
        <ul className="grid gap-3 @2xl:grid-cols-2">
          {data.routines.map((routine) => (
            <li key={routine.id}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold">{routine.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {routine.exercises.length} exercises · {routine.scheduledDays.length ? routine.scheduledDays.map((day) => weekdayShort[day]).join(', ') : 'Not scheduled'}
                    </p>
                  </div>
                  {routine.source === 'trainer' && (
                    <StatusBadge tone="info">
                      <UserRoundCheck className="size-3" aria-hidden="true" /> Trainer
                    </StatusBadge>
                  )}
                </div>
                {routine.trainerName && <p className="text-xs text-muted-foreground">Assigned by {routine.trainerName}</p>}
                {routine.lastDoneOn && <p className="text-xs text-muted-foreground">Last done {formatDate(routine.lastDoneOn, 'medium')}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5">
                  <Button size="sm" disabled={start.isBusy || !!data.active} onClick={() => start.run({ routineId: routine.id })}>
                    <Play aria-hidden="true" /> Start
                  </Button>
                  <ButtonLink to={`/member/workouts/routines/${routine.id}`} size="sm" variant="secondary">
                    <Pencil aria-hidden="true" /> {routine.source === 'trainer' ? 'View' : 'Edit'}
                  </ButtonLink>
                  <Button size="sm" variant="ghost" aria-label={`Duplicate ${routine.name}`} disabled={duplicate.isBusy} onClick={() => duplicate.run(memberId, routine.id)}>
                    <Copy aria-hidden="true" />
                  </Button>
                  {routine.source !== 'trainer' && (
                    <Button size="sm" variant="ghost" aria-label={`Delete ${routine.name}`} onClick={() => setDeleting(routine)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {data.active && <p className="text-sm text-muted-foreground">Finish your workout in progress before starting another.</p>}

      <section aria-labelledby="programs-heading" className="space-y-3">
        <div>
          <h2 id="programs-heading" className="font-bold">
            Gym programs
          </h2>
          <p className="text-sm text-muted-foreground">Demonstration templates from your gym, not personalised training advice. Adding one creates a routine for each day, which you can reschedule. Ask a trainer to adjust it for you.</p>
        </div>
        <ul className="grid gap-3 @2xl:grid-cols-2">
          {data.programs.map((program) => (
            <li key={program.id}>
              <Card className={cn('flex h-full flex-col gap-2 overflow-hidden p-4 pt-0', program.isAssigned && 'border-primary')}>
                <img src={workoutCover(program.name)} alt="" className="-mx-4 mb-2 h-32 w-[calc(100%+2rem)] max-w-none object-cover" loading="lazy" decoding="async" />
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display font-semibold">{program.name}</p>
                  {program.isAssigned && <StatusBadge tone="info">Assigned to you</StatusBadge>}
                </div>
                <p className="text-sm text-muted-foreground">{program.description}</p>
                <p className="text-xs text-muted-foreground">
                  {program.days.length} {program.days.length === 1 ? 'day' : 'days'} · {difficultyLabels[program.level]}
                  {program.assignedBy ? ` · by ${program.assignedBy}` : ''}
                </p>
                <div className="mt-auto pt-1">
                  {program.isAdded ? (
                    <StatusBadge tone="success">In your routines</StatusBadge>
                  ) : (
                    <Button size="sm" variant="secondary" disabled={addProgram.isBusy} onClick={() => addProgram.run(memberId, program.id)}>
                      <Plus aria-hidden="true" /> Add to my routines
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="Your logged workouts stay in your history."
        confirmLabel="Delete routine"
        onConfirm={async () => {
          if (deleting && !(await remove.run(memberId, deleting.id)).ok) throw new Error('Not deleted')
        }}
      />
    </div>
  )
}

function HistoryView({ memberId }: { memberId: string }) {
  const history = useAsync(() => listSessionHistory(memberId), [memberId])
  const [deleting, setDeleting] = useState<string | null>(null)
  const remove = useAction(deleteSession, { success: 'Workout deleted from your history.' })
  return (
    <AsyncView state={history} loading={<Skeleton className="h-96 rounded-2xl" />}>
      {(list) => list.length === 0 ? <EmptyState icon={History} title="No workouts logged yet" description="Finished workouts appear here." /> : (
        <>
          <ul className="divide-y rounded-2xl border bg-card">
            {list.map((session) => (
              <li key={session.id} className="flex items-center gap-2 pr-2">
                <Link to={`/member/workouts/session/${session.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{session.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {formatDate(session.date, 'medium')} · {minutesLabel(session.minutes)} · {session.setCount} sets
                    </span>
                  </span>
                  {session.volumeKg > 0 && <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{formatNumber(session.volumeKg)} kg vol.</span>}
                </Link>
                <Button variant="ghost" size="icon" aria-label={`Delete ${session.name} on ${formatDate(session.date, 'medium')}`} onClick={() => setDeleting(session.id)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <ConfirmDialog
            open={deleting !== null}
            onClose={() => setDeleting(null)}
            tone="danger"
            title="Delete this workout?"
            description="It is removed from your history and records. This can’t be undone."
            confirmLabel="Delete"
            onConfirm={async () => {
              if (deleting && !(await remove.run(memberId, deleting)).ok) throw new Error('Not deleted')
            }}
          />
        </>
      )}
    </AsyncView>
  )
}

function RecordsView({ memberId }: { memberId: string }) {
  const records = useAsync(() => getPersonalRecords(memberId), [memberId])
  const { weightUnit } = useMemberPreferences()
  return (
    <AsyncView state={records} loading={<Skeleton className="h-96 rounded-2xl" />}>
      {(list) => list.length === 0 ? <EmptyState icon={Trophy} title="No records yet" description="Finish a workout and your best sets show up here." /> : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Calculated from your logged workouts. Estimated 1-rep max uses the Epley formula on sets of 10 reps or fewer, and is only an estimate.</p>
          <ul className="grid gap-3 @2xl:grid-cols-2">
            {list.map((record) => (
              <li key={record.exerciseId}>
                <Card className="p-4">
                  <p className="font-bold">{record.exercise.name}</p>
                  <p className="text-xs text-muted-foreground">{muscleLabels[record.exercise.primaryMuscle]}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    {record.heaviest && <Pr label="Heaviest" value={`${formatWeight(record.heaviest.weightKg, weightUnit)} × ${record.heaviest.reps}`} date={record.heaviest.date} />}
                    {record.bestOneRepMax && <Pr label="Est. 1-rep max" value={formatWeight(record.bestOneRepMax.value, weightUnit)} date={record.bestOneRepMax.date} />}
                    {record.mostReps && !record.heaviest && <Pr label="Most reps" value={`${record.mostReps.reps} reps`} date={record.mostReps.date} />}
                    {record.longest && <Pr label="Longest" value={`${record.longest.minutes} min`} date={record.longest.date} />}
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}
    </AsyncView>
  )
}

function Pr({ label, value, date }: { label: string; value: string; date: string }) {
  return (
    <div className="rounded-xl bg-muted/50 p-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">{formatDate(date, 'medium')}</dd>
    </div>
  )
}

import { ArrowDown, ArrowUp, Check, Flag, Pause, Play, Plus, Timer, Trash2, Trophy, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AsyncView, Button, Card, ConfirmDialog, EmptyState, Skeleton, StatusBadge, Textarea, toast } from '@/components/ui'
import { estimatedOneRepMax, muscleLabels } from '@/domain/workouts'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { ExercisePickerDrawer, ExerciseThumb, minutesLabel, RestTimerBar, setLabel, useRestTimer, type RestTimerState } from '@/features/workouts'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { now } from '@/lib/clock'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime } from '@/lib/format'
import { formatWeight, fromDisplayWeight, round1, toDisplayWeight } from '@/lib/units'
import {
  addSessionExercise,
  addSessionSet,
  discardSession,
  finishSession,
  getSession,
  moveSessionExercise,
  removeSessionExercise,
  removeSessionSet,
  sessionElapsedMs,
  setSessionPaused,
  updateSessionNotes,
  updateSessionSet,
  type SessionDetail,
} from '@/services/workouts'
import { useMemberPreferences } from '@/store/member-preferences'
import type { SessionSet } from '@/types/fitness'

const back = { to: '/member/workouts', label: 'Workouts' }

/** Logs a workout set by set (or shows a finished one). */
export function WorkoutSessionPage() {
  const memberId = useCurrentMemberId()
  const { sessionId = '' } = useParams()
  const detail = useAsync(() => getSession(memberId, sessionId), [memberId, sessionId])
  return (
    <AsyncView state={detail} loading={<Skeleton className="h-[30rem] rounded-2xl" />}>
      {(data) =>
        !data ? (
          <>
            <MemberPageHeader title="Workout not found" back={back} />
            <EmptyState title="This workout no longer exists" description="It may have been discarded." />
          </>
        ) : data.session.completedAt ? (
          <FinishedSession detail={data} />
        ) : (
          <ActiveSession detail={data} memberId={memberId} />
        )
      }
    </AsyncView>
  )
}

function ActiveSession({ detail, memberId }: { detail: SessionDetail; memberId: string }) {
  const navigate = useNavigate()
  const timer = useRestTimer()
  const { session } = detail
  const [picking, setPicking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [notes, setNotes] = useState(session.notes)
  const addExercise = useAction(addSessionExercise)
  const finish = useAction(finishSession)
  const discard = useAction(discardSession, { success: 'Workout discarded.' })
  const done = detail.exercises.reduce((sum, item) => sum + item.sets.filter((set) => set.completed).length, 0)
  const total = detail.exercises.reduce((sum, item) => sum + item.sets.length, 0)

  return (
    <>
      <MemberPageHeader title={session.name} back={back} description={`Started ${formatDateTime(session.startedAt)} · ${done} of ${total} sets done`} />
      <WorkoutClock session={session} memberId={memberId} />
      <div className="space-y-4">
        {detail.exercises.length === 0 && <EmptyState title="No exercises yet" description="Add the exercises you are doing today." className="py-8" />}
        {detail.exercises.map((item, index) => (
          <ExerciseLogger key={`${item.exerciseId}-${index}`} item={item} index={index} count={detail.exercises.length} sessionId={session.id} memberId={memberId} timer={timer} />
        ))}
        <Button variant="secondary" className="w-full" onClick={() => setPicking(true)}>
          <Plus aria-hidden="true" /> Add exercise
        </Button>
        <Card className="space-y-3 p-4">
          <Textarea label="Notes" rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => notes !== session.notes && updateSessionNotes(memberId, session.id, notes).catch(() => toast.error('Notes were not saved.'))} placeholder="How did it feel?" />
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={finish.isBusy} onClick={() => setFinishing(true)}>
              <Flag aria-hidden="true" /> Finish workout
            </Button>
            <Button variant="ghost" className="text-danger" onClick={() => setDiscarding(true)}>
              Discard
            </Button>
          </div>
        </Card>
        <RestTimerBar timer={timer} />
      </div>
      <ExercisePickerDrawer
        open={picking}
        onClose={() => setPicking(false)}
        onPick={async (exercise) => {
          setPicking(false)
          await addExercise.run(memberId, session.id, exercise.id)
        }}
      />
      <ConfirmDialog
        open={finishing}
        onClose={() => setFinishing(false)}
        title="Finish this workout?"
        description={done < total ? `${total - done} unticked ${total - done === 1 ? 'set is' : 'sets are'} left out of your history.` : 'Every set is ticked. Nice work.'}
        confirmLabel="Finish"
        onConfirm={async () => {
          const result = await finish.run(memberId, session.id, notes)
          if (!result.ok) throw new Error('Not finished')
          timer.close()
          toast.success(result.value.newRecords.length ? `Workout saved. New record: ${result.value.newRecords.join(', ')}!` : 'Workout saved to your history.')
        }}
      />
      <ConfirmDialog
        open={discarding}
        onClose={() => setDiscarding(false)}
        tone="danger"
        title="Discard this workout?"
        description="Nothing from it will be saved."
        confirmLabel="Discard"
        onConfirm={async () => {
          if (!(await discard.run(memberId, session.id)).ok) throw new Error('Not discarded')
          navigate(back.to)
        }}
      />
    </>
  )
}

function formatElapsed(ms: number) {
  const total = Math.floor(ms / 1000)
  const hours = Math.floor(total / 3600)
  const mm = String(Math.floor((total % 3600) / 60)).padStart(hours ? 2 : 1, '0')
  return `${hours ? `${hours}:` : ''}${mm}:${String(total % 60).padStart(2, '0')}`
}

/** Elapsed workout time with pause and resume. Paused time is left out of the duration. */
function WorkoutClock({ session, memberId }: { session: SessionDetail['session']; memberId: string }) {
  const [, setTick] = useState(0)
  const paused = Boolean(session.pausedAt)
  const toggle = useAction(setSessionPaused)
  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => setTick((value) => value + 1), 1000)
    return () => window.clearInterval(id)
  }, [paused])
  return (
    <Card className="mb-4 flex items-center gap-3 p-3">
      <Timer className="size-5 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{paused ? 'Paused' : 'Workout time'}</p>
        <p className="text-xl leading-tight font-black tabular-nums" role="timer" aria-live="off">{formatElapsed(sessionElapsedMs(session, now().getTime()))}</p>
      </div>
      <Button variant="secondary" size="sm" disabled={toggle.isBusy} onClick={() => toggle.run(memberId, session.id, !paused)}>
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />} {paused ? 'Resume' : 'Pause'}
      </Button>
    </Card>
  )
}

function ExerciseLogger({ item, index, count, sessionId, memberId, timer }: { item: SessionDetail['exercises'][number]; index: number; count: number; sessionId: string; memberId: string; timer: RestTimerState }) {
  const { weightUnit } = useMemberPreferences()
  const update = useAction(updateSessionSet)
  const addSet = useAction(addSessionSet)
  const removeSet = useAction(removeSessionSet)
  const move = useAction(moveSessionExercise)
  const remove = useAction(removeSessionExercise)
  const { exercise, previous, record } = item
  const tracking = exercise.tracking

  const toggle = async (set: SessionSet) => {
    const result = await update.run(memberId, sessionId, index, set.id, { completed: !set.completed })
    if (result.ok && !set.completed && item.restSeconds > 0) timer.start(item.restSeconds)
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b p-3">
        <ExerciseThumb muscle={exercise.primaryMuscle} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{exercise.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {muscleLabels[exercise.primaryMuscle]}
            {item.restSeconds > 0 ? ` · rest ${item.restSeconds}s` : ''}
          </p>
        </div>
        <div className="flex shrink-0">
          <Button variant="ghost" size="icon" aria-label={`Move ${exercise.name} up`} disabled={index === 0 || move.isBusy} onClick={() => move.run(memberId, sessionId, index, -1)}>
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Move ${exercise.name} down`} disabled={index === count - 1 || move.isBusy} onClick={() => move.run(memberId, sessionId, index, 1)}>
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Remove ${exercise.name}`} disabled={remove.isBusy} onClick={() => remove.run(memberId, sessionId, index)}>
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>
      {(previous || record) && (
        <p className="border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
          {previous && <>Last time ({formatDate(previous.date, 'short')}): {previous.sets.map((set) => setLabel(set, weightUnit)).join(', ')}</>}
          {previous && record?.bestOneRepMax && ' · '}
          {record?.bestOneRepMax && <>Best est. 1RM {formatWeight(record.bestOneRepMax.value, weightUnit)}</>}
        </p>
      )}
      <table className="w-full text-sm">
        <caption className="sr-only">Sets for {exercise.name}</caption>
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="w-10 py-2 font-medium">Set</th>
            {tracking === 'weight_reps' && <th scope="col" className="py-2 font-medium">{weightUnit}</th>}
            {tracking !== 'duration' ? <th scope="col" className="py-2 font-medium">Reps</th> : <th scope="col" className="py-2 font-medium">Min</th>}
            <th scope="col" className="w-14 py-2 font-medium">Done</th>
            <th scope="col" className="w-10 py-2"><span className="sr-only">Remove</span></th>
          </tr>
        </thead>
        <tbody>
          {item.sets.map((set, setIndex) => {
            const isRecord = set.completed && set.weightKg && set.reps && record?.bestOneRepMax && (estimatedOneRepMax(set.weightKg, set.reps) ?? 0) > record.bestOneRepMax.value + 0.01
            return (
              <tr key={set.id} className={cn('border-t', set.completed && 'bg-success/8')}>
                <td className="py-1.5 text-center font-semibold">
                  {setIndex + 1}
                  {isRecord && <Trophy className="mx-auto size-3.5 text-warning" aria-label="New record" />}
                </td>
                {tracking === 'weight_reps' && (
                  <td className="px-1 py-1.5">
                    <NumberCell label={`Set ${setIndex + 1} weight in ${weightUnit}`} value={set.weightKg === null ? null : round1(toDisplayWeight(set.weightKg, weightUnit))} step={weightUnit === 'kg' ? 2.5 : 5} onCommit={(value) => update.run(memberId, sessionId, index, set.id, { weightKg: value === null ? null : fromDisplayWeight(value, weightUnit) })} />
                  </td>
                )}
                <td className="px-1 py-1.5">
                  {tracking === 'duration' ? (
                    <NumberCell label={`Set ${setIndex + 1} minutes`} value={set.durationMinutes} step={1} onCommit={(value) => update.run(memberId, sessionId, index, set.id, { durationMinutes: value })} />
                  ) : (
                    <NumberCell label={`Set ${setIndex + 1} reps`} value={set.reps} step={1} onCommit={(value) => update.run(memberId, sessionId, index, set.id, { reps: value })} />
                  )}
                </td>
                <td className="py-1.5 text-center">
                  <button type="button" onClick={() => toggle(set)} aria-pressed={set.completed} aria-label={`Set ${setIndex + 1} ${set.completed ? 'done' : 'not done'}`} className={cn('mx-auto grid size-10 place-items-center rounded-xl border-2', set.completed ? 'border-success bg-success text-white' : 'border-border hover:border-success')}>
                    <Check className="size-5" aria-hidden="true" />
                  </button>
                </td>
                <td className="py-1.5 text-center">
                  <Button variant="ghost" size="icon" aria-label={`Remove set ${setIndex + 1}`} disabled={removeSet.isBusy} onClick={() => removeSet.run(memberId, sessionId, index, set.id)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="flex gap-2 border-t p-2">
        <Button variant="ghost" size="sm" disabled={addSet.isBusy} onClick={() => addSet.run(memberId, sessionId, index)}>
          <Plus aria-hidden="true" /> Add set
        </Button>
        {item.restSeconds > 0 && (
          <Button variant="ghost" size="sm" onClick={() => timer.start(item.restSeconds)}>
            <Timer aria-hidden="true" /> Rest {item.restSeconds}s
          </Button>
        )}
      </div>
    </Card>
  )
}

/** Numeric cell that saves on blur or Enter, so typing does not save every keystroke. */
function NumberCell({ label, value, step, onCommit }: { label: string; value: number | null; step: number; onCommit: (value: number | null) => unknown }) {
  const [text, setText] = useState(value === null ? '' : String(value))
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setText(value === null ? '' : String(value))
  }
  const commit = () => {
    const next = text.trim() === '' ? null : Number(text)
    if (next !== null && !Number.isFinite(next)) return setText(value === null ? '' : String(value))
    if (next !== value) void onCommit(next)
  }
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      aria-label={label}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      className="h-10 w-full min-w-0 rounded-lg border bg-background px-2 text-center font-semibold tabular-nums"
    />
  )
}

function FinishedSession({ detail }: { detail: SessionDetail }) {
  const { weightUnit } = useMemberPreferences()
  const { session } = detail
  return (
    <>
      <MemberPageHeader title={session.name} back={{ to: '/member/workouts?view=history', label: 'History' }} description={`${formatDate(session.startedAt.slice(0, 10), 'long')} · ${minutesLabel(detail.minutes)}`} />
      <div className="space-y-3">
        <StatusBadge tone="success">Completed</StatusBadge>
        {detail.exercises.map((item, index) => (
          <Card key={`${item.exerciseId}-${index}`} className="flex gap-3 p-3">
            <ExerciseThumb muscle={item.exercise.primaryMuscle} size="sm" />
            <div className="min-w-0">
              <p className="font-semibold">{item.exercise.name}</p>
              <p className="text-sm text-muted-foreground">{item.sets.map((set) => setLabel(set, weightUnit)).join(' · ')}</p>
            </div>
          </Card>
        ))}
        {session.notes && (
          <Card className="p-3 text-sm">
            <p className="font-medium">Notes</p>
            <p className="text-muted-foreground">{session.notes}</p>
          </Card>
        )}
      </div>
    </>
  )
}

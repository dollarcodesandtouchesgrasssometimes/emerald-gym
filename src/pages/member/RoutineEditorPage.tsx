import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AsyncView, Button, Card, EmptyState, Input, Notice, Skeleton, Textarea } from '@/components/ui'
import { muscleLabels } from '@/domain/workouts'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { ExercisePickerDrawer, ExerciseThumb, weekdayShort } from '@/features/workouts'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { fromDisplayWeight, round1, toDisplayWeight } from '@/lib/units'
import { listExercises } from '@/services/fitness'
import { duplicateRoutine, getRoutine, saveRoutine, type RoutineView } from '@/services/workouts'
import { useMemberPreferences } from '@/store/member-preferences'
import type { Exercise, RoutineExercise } from '@/types/fitness'

const back = { to: '/member/workouts?view=routines', label: 'Routines' }
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

/** Create or edit a routine: name, weekly days and an ordered list of exercises with targets. */
export function RoutineEditorPage() {
  const memberId = useCurrentMemberId()
  const { routineId } = useParams()
  const routine = useAsync(() => (routineId ? getRoutine(memberId, routineId) : Promise.resolve(null)), [memberId, routineId])
  const exercises = useAsync(() => listExercises(), [])
  return (
    <AsyncView state={routine} loading={<Skeleton className="h-96 rounded-2xl" />}>
      {(existing) =>
        routineId && !existing ? (
          <>
            <MemberPageHeader title="Routine not found" back={back} />
            <EmptyState title="This routine no longer exists" />
          </>
        ) : (
          <AsyncView state={exercises} loading={<Skeleton className="h-96 rounded-2xl" />}>
            {(library) => <Editor key={existing?.id ?? 'new'} existing={existing} library={library} memberId={memberId} />}
          </AsyncView>
        )
      }
    </AsyncView>
  )
}

function Editor({ existing, library, memberId }: { existing: RoutineView | null; library: Exercise[]; memberId: string }) {
  const navigate = useNavigate()
  const { weightUnit } = useMemberPreferences()
  const locked = existing?.source === 'trainer'
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [days, setDays] = useState<number[]>(existing?.scheduledDays ?? [])
  const [items, setItems] = useState<RoutineExercise[]>(existing?.exercises ?? [])
  const [picking, setPicking] = useState(false)
  const byId = useMemo(() => new Map(library.map((exercise) => [exercise.id, exercise])), [library])
  const save = useAction(saveRoutine, { success: locked ? 'Schedule saved.' : existing ? 'Routine saved.' : 'Routine created.' })
  const duplicate = useAction(duplicateRoutine, { success: 'Copy created. You can edit it freely.' })
  const errors = save.fieldErrors
  const update = (index: number, patch: Partial<RoutineExercise>) => setItems((current) => current.map((item, position) => (position === index ? { ...item, ...patch } : item)))
  const move = (index: number, direction: -1 | 1) =>
    setItems((current) => {
      const next = [...current]
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  const numberOrNull = (value: string) => (value.trim() === '' ? null : Number(value))

  const onSave = async () => {
    const result = await save.run(memberId, { name, description, scheduledDays: days, exercises: items }, existing?.id)
    if (result.ok) navigate(back.to)
  }

  return (
    <>
      <MemberPageHeader title={existing ? (locked ? existing.name : 'Edit routine') : 'New routine'} back={back} />
      <div className="space-y-5 pb-4">
        {locked && (
          <Notice title={`From your trainer${existing?.trainerName ? `, ${existing.trainerName}` : ''}`}>
            You can change which days you do it. To change the exercises, make your own copy.
            <div className="mt-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={duplicate.isBusy}
                onClick={async () => {
                  const result = await duplicate.run(memberId, existing!.id)
                  if (result.ok) navigate(`/member/workouts/routines/${result.value.id}`, { replace: true })
                }}
              >
                <Copy aria-hidden="true" /> Make my own copy
              </Button>
            </div>
          </Notice>
        )}
        <Card className="space-y-4 p-4">
          <Input label="Name" value={name} disabled={locked} onChange={(event) => setName(event.target.value)} error={errors.name} placeholder="e.g. Upper body A" />
          <Textarea label="Notes" value={description} disabled={locked} onChange={(event) => setDescription(event.target.value)} rows={2} />
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Days</legend>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_ORDER.map((day) => {
                const on = days.includes(day)
                return (
                  <button key={day} type="button" aria-pressed={on} onClick={() => setDays((current) => (on ? current.filter((item) => item !== day) : [...current, day]))} className={cn('min-h-11 rounded-xl border text-sm font-semibold', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted/50')}>
                    {weekdayShort[day]}
                  </button>
                )
              })}
            </div>
          </fieldset>
        </Card>

        <section aria-labelledby="exercises-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="exercises-heading" className="font-bold">
              Exercises ({items.length})
            </h2>
            {!locked && (
              <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
                <Plus aria-hidden="true" /> Add
              </Button>
            )}
          </div>
          {errors.exercises && <p className="text-sm text-danger" role="alert">{errors.exercises}</p>}
          {items.length === 0 ? (
            <EmptyState title="No exercises yet" description="Add exercises from the library." className="py-8" />
          ) : (
            <ol className="space-y-3">
              {items.map((item, index) => {
                const exercise = byId.get(item.exerciseId)
                const duration = exercise?.tracking === 'duration'
                const error = errors[`exercises.${index}`]
                return (
                  <li key={`${item.exerciseId}-${index}`}>
                    <Card className={cn('space-y-3 p-3', error && 'border-danger')}>
                      <div className="flex items-center gap-3">
                        {exercise && <ExerciseThumb muscle={exercise.primaryMuscle} size="sm" />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">
                            {index + 1}. {exercise?.name ?? 'Unavailable exercise'}
                          </p>
                          {exercise && <p className="text-xs text-muted-foreground">{muscleLabels[exercise.primaryMuscle]}</p>}
                        </div>
                        {!locked && (
                          <div className="flex">
                            <Button variant="ghost" size="icon" aria-label={`Move ${exercise?.name} up`} disabled={index === 0} onClick={() => move(index, -1)}>
                              <ArrowUp aria-hidden="true" />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={`Move ${exercise?.name} down`} disabled={index === items.length - 1} onClick={() => move(index, 1)}>
                              <ArrowDown aria-hidden="true" />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={`Remove ${exercise?.name}`} onClick={() => setItems((current) => current.filter((_, position) => position !== index))}>
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
                        <Input label="Sets" type="number" inputMode="numeric" min={1} max={10} disabled={locked} value={String(item.sets)} onChange={(event) => update(index, { sets: Number(event.target.value) })} />
                        {duration ? (
                          <Input label="Minutes" type="number" inputMode="numeric" min={1} disabled={locked} value={item.durationMinutes ?? ''} onChange={(event) => update(index, { durationMinutes: numberOrNull(event.target.value) })} />
                        ) : (
                          <Input label="Reps" type="number" inputMode="numeric" min={1} disabled={locked} value={item.reps ?? ''} onChange={(event) => update(index, { reps: numberOrNull(event.target.value) })} />
                        )}
                        {exercise?.tracking === 'weight_reps' && (
                          <Input
                            label={`Weight (${weightUnit})`}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            disabled={locked}
                            placeholder="Optional"
                            value={item.weightKg === null ? '' : String(round1(toDisplayWeight(item.weightKg, weightUnit)))}
                            onChange={(event) => update(index, { weightKg: event.target.value.trim() === '' ? null : fromDisplayWeight(Number(event.target.value), weightUnit) })}
                          />
                        )}
                        <Input label="Rest (sec)" type="number" inputMode="numeric" min={0} max={600} step={15} disabled={locked} value={String(item.restSeconds)} onChange={(event) => update(index, { restSeconds: Number(event.target.value) })} />
                      </div>
                      {error && <p className="text-sm text-danger">{error}</p>}
                    </Card>
                  </li>
                )
              })}
            </ol>
          )}
        </section>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate(back.to)}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={save.isBusy}>
            {save.isBusy ? 'Saving…' : locked ? 'Save schedule' : 'Save routine'}
          </Button>
        </div>
      </div>
      <ExercisePickerDrawer
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(exercise) => {
          const duration = exercise.tracking === 'duration'
          setItems((current) => [...current, { exerciseId: exercise.id, sets: duration ? 1 : 3, reps: duration ? null : 10, durationMinutes: duration ? 10 : null, restSeconds: duration ? 0 : 75, weightKg: null }])
          setPicking(false)
        }}
      />
    </>
  )
}

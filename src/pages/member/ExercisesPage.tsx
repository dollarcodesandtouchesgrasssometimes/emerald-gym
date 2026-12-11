import { ImageOff, Search } from 'lucide-react'
import { useState } from 'react'
import { AsyncView, Drawer, EmptyState, LineChart, Skeleton, StatusBadge } from '@/components/ui'
import { categoryLabels, difficultyLabels, equipmentLabels, exerciseCategory, muscleLabels } from '@/domain/workouts'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { ExerciseFilters, ExerciseThumb, filterExercises, type ExerciseFilter } from '@/features/workouts'
import { useAsync } from '@/hooks/useAsync'
import { formatDate } from '@/lib/format'
import { formatWeight, round1, toDisplayWeight } from '@/lib/units'
import { listExercises } from '@/services/fitness'
import { getExerciseDetail } from '@/services/workouts'
import { useMemberPreferences } from '@/store/member-preferences'
import type { Difficulty, Exercise } from '@/types/fitness'

const difficultyTone: Record<Difficulty, 'success' | 'info' | 'warning'> = { beginner: 'success', intermediate: 'info', advanced: 'warning' }

/** Searchable exercise library with step-by-step instructions and the member's own history. */
export function ExercisesPage() {
  const exercises = useAsync(() => listExercises(), [])
  const [filter, setFilter] = useState<ExerciseFilter>({ query: '', muscle: 'all', equipment: 'all', difficulty: 'all', category: 'all' })
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <>
      <MemberPageHeader title="Exercise library" back={{ to: '/member/workouts', label: 'Workouts' }} />
      <AsyncView state={exercises} loading={<Skeleton className="h-96 rounded-2xl" />}>
        {(list) => {
          const matches = filterExercises(list, filter)
          return (
            <div className="space-y-4">
              <ExerciseFilters value={filter} onChange={setFilter} showDifficulty />
              <p className="text-sm text-muted-foreground" role="status">
                {matches.length} of {list.length} exercises
              </p>
              {matches.length === 0 ? (
                <EmptyState icon={Search} title="No exercises found" description="Try another word or clear the filters." />
              ) : (
                <ul className="grid grid-cols-1 gap-2 @2xl:grid-cols-2">
                  {matches.map((exercise) => (
                    <li key={exercise.id}>
                      <button type="button" onClick={() => setOpenId(exercise.id)} className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left hover:bg-muted/50">
                        <ExerciseThumb muscle={exercise.primaryMuscle} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{exercise.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {muscleLabels[exercise.primaryMuscle]} · {equipmentLabels[exercise.equipment]}
                          </span>
                        </span>
                        <StatusBadge tone={difficultyTone[exercise.difficulty]}>{difficultyLabels[exercise.difficulty]}</StatusBadge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <ExerciseDrawer exercise={list.find((item) => item.id === openId) ?? null} onClose={() => setOpenId(null)} />
            </div>
          )
        }}
      </AsyncView>
    </>
  )
}

function ExerciseDrawer({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  return (
    <Drawer open={exercise !== null} onClose={onClose} title={exercise?.name ?? 'Exercise'} width="lg">
      {exercise && <ExerciseDetailBody exercise={exercise} />}
    </Drawer>
  )
}

function ExerciseDetailBody({ exercise }: { exercise: Exercise }) {
  const memberId = useCurrentMemberId()
  const { weightUnit } = useMemberPreferences()
  const detail = useAsync(() => getExerciseDetail(memberId, exercise.id), [memberId, exercise.id])
  return (
    <div className="space-y-5">
      <div className="relative">
        <ExerciseThumb muscle={exercise.primaryMuscle} size="lg" />
        <p className="absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-background/80 px-2 py-0.5 text-xs text-muted-foreground">
          <ImageOff className="size-3" aria-hidden="true" /> Demo video coming later
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <StatusBadge tone={difficultyTone[exercise.difficulty]}>{difficultyLabels[exercise.difficulty]}</StatusBadge>
        <StatusBadge tone="neutral">{categoryLabels[exerciseCategory(exercise)]}</StatusBadge>
        <StatusBadge tone="neutral">{equipmentLabels[exercise.equipment]}</StatusBadge>
        <StatusBadge tone="neutral">{muscleLabels[exercise.primaryMuscle]}</StatusBadge>
        {exercise.secondaryMuscles.map((muscle) => (
          <StatusBadge key={muscle} tone="neutral">
            + {muscleLabels[muscle]}
          </StatusBadge>
        ))}
      </div>
      <p>{exercise.instructions}</p>
      <section aria-labelledby="steps-heading">
        <h3 id="steps-heading" className="mb-2 font-bold">
          How to do it
        </h3>
        <ol className="space-y-2">
          {exercise.steps.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">General guidance only. Start light, ask a trainer to check your form, and stop if you feel sharp pain.</p>
      </section>
      <AsyncView state={detail} loading={<Skeleton className="h-40" />}>
        {(data) =>
          !data || data.history.length === 0 ? (
            <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">You haven’t logged this exercise yet.</p>
          ) : (
            <section aria-labelledby="mine-heading" className="space-y-3">
              <h3 id="mine-heading" className="font-bold">
                Your history
              </h3>
              {data.record && (
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  {data.record.heaviest && (
                    <div className="rounded-xl bg-muted/50 p-2.5">
                      <dt className="text-xs text-muted-foreground">Heaviest set</dt>
                      <dd className="font-bold">{formatWeight(data.record.heaviest.weightKg, weightUnit)} × {data.record.heaviest.reps}</dd>
                    </div>
                  )}
                  {data.record.bestOneRepMax && (
                    <div className="rounded-xl bg-muted/50 p-2.5">
                      <dt className="text-xs text-muted-foreground">Est. 1-rep max</dt>
                      <dd className="font-bold">{formatWeight(data.record.bestOneRepMax.value, weightUnit)}</dd>
                    </div>
                  )}
                  {data.record.longest && (
                    <div className="rounded-xl bg-muted/50 p-2.5">
                      <dt className="text-xs text-muted-foreground">Longest</dt>
                      <dd className="font-bold">{data.record.longest.minutes} min</dd>
                    </div>
                  )}
                </dl>
              )}
              {data.history.some((point) => point.bestWeightKg) && data.history.length > 1 && (
                <LineChart
                  points={data.history.filter((point) => point.bestWeightKg).map((point) => ({ label: formatDate(point.date, 'short'), value: round1(toDisplayWeight(point.bestWeightKg!, weightUnit)) }))}
                  formatValue={(value) => `${value} ${weightUnit}`}
                  summary={`Heaviest set per workout for ${exercise.name}.`}
                />
              )}
            </section>
          )
        }
      </AsyncView>
    </div>
  )
}

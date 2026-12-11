import { Search } from 'lucide-react'
import { useState } from 'react'
import { AsyncView, Drawer, EmptyState, Skeleton } from '@/components/ui'
import { equipmentLabels, muscleLabels } from '@/domain/workouts'
import { useAsync } from '@/hooks/useAsync'
import { listExercises } from '@/services/fitness'
import type { Exercise } from '@/types/fitness'
import { ExerciseFilters } from './ExerciseFilters'
import { filterExercises, type ExerciseFilter } from './filter-exercises'
import { ExerciseThumb } from './ExerciseThumb'

/** Search the exercise library and pick one exercise. */
export function ExercisePickerDrawer({ open, onClose, onPick, title = 'Add exercise' }: { open: boolean; onClose: () => void; onPick: (exercise: Exercise) => void; title?: string }) {
  const exercises = useAsync(() => (open ? listExercises() : Promise.resolve([])), [open])
  const [filter, setFilter] = useState<ExerciseFilter>({ query: '', muscle: 'all', equipment: 'all' })
  return (
    <Drawer open={open} onClose={onClose} title={title} width="lg">
      <AsyncView state={exercises} loading={<Skeleton className="h-96" />}>
        {(list) => {
          const matches = filterExercises(list, filter)
          return (
            <div className="space-y-3">
              <ExerciseFilters value={filter} onChange={setFilter} />
              {matches.length === 0 ? (
                <EmptyState icon={Search} title="No exercises found" description="Try another word or clear the filters." className="py-8" />
              ) : (
                <ul className="divide-y rounded-xl border">
                  {matches.map((exercise) => (
                    <li key={exercise.id}>
                      <button type="button" onClick={() => onPick(exercise)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/50">
                        <ExerciseThumb muscle={exercise.primaryMuscle} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{exercise.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {muscleLabels[exercise.primaryMuscle]} · {equipmentLabels[exercise.equipment]}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        }}
      </AsyncView>
    </Drawer>
  )
}


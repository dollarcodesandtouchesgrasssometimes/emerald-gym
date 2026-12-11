import { Search } from 'lucide-react'
import { Select } from '@/components/ui'
import { categoryLabels, difficultyLabels, equipmentLabels, muscleLabels } from '@/domain/workouts'
import type { ExerciseFilter } from './filter-exercises'

/** Search box plus muscle, equipment and (optionally) difficulty filters. */
export function ExerciseFilters({ value, onChange, showDifficulty = false }: { value: ExerciseFilter; onChange: (value: ExerciseFilter) => void; showDifficulty?: boolean }) {
  return (
    <div className="space-y-2">
      <label className="relative block">
        <span className="sr-only">Search exercises</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input type="search" value={value.query} onChange={(event) => onChange({ ...value, query: event.target.value })} placeholder="Search squat, row, plank…" className="h-11 w-full rounded-xl border bg-background pr-3 pl-9 text-sm" autoComplete="off" />
      </label>
      <div className={showDifficulty ? 'grid grid-cols-2 gap-2 @lg:grid-cols-4' : 'grid grid-cols-2 gap-2'}>
        <Select label="Muscle" hideLabel value={value.muscle} onChange={(event) => onChange({ ...value, muscle: event.target.value as ExerciseFilter['muscle'] })} options={[{ value: 'all', label: 'All muscles' }, ...Object.entries(muscleLabels).map(([key, label]) => ({ value: key, label }))]} />
        <Select label="Equipment" hideLabel value={value.equipment} onChange={(event) => onChange({ ...value, equipment: event.target.value as ExerciseFilter['equipment'] })} options={[{ value: 'all', label: 'All equipment' }, ...Object.entries(equipmentLabels).map(([key, label]) => ({ value: key, label }))]} />
        {showDifficulty && (
          <Select label="Category" hideLabel value={value.category ?? 'all'} onChange={(event) => onChange({ ...value, category: event.target.value as ExerciseFilter['category'] })} options={[{ value: 'all', label: 'All categories' }, ...Object.entries(categoryLabels).map(([key, label]) => ({ value: key, label }))]} />
        )}
        {showDifficulty && (
          <Select label="Difficulty" hideLabel value={value.difficulty ?? 'all'} onChange={(event) => onChange({ ...value, difficulty: event.target.value as ExerciseFilter['difficulty'] })} options={[{ value: 'all', label: 'All levels' }, ...Object.entries(difficultyLabels).map(([key, label]) => ({ value: key, label }))]} />
        )}
      </div>
    </div>
  )
}

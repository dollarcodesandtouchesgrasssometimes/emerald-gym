import { useSettings } from '@/store/settings'
import { isFeatureEnabled } from '@/config/features'
import { Apple, Dumbbell, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  AsyncView,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  Drawer,
  EmptyState,
  FieldGroup,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui'
import { MemberChecklist } from '@/features/members'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatNumber } from '@/lib/format'
import {
  assignTemplate,
  deleteTemplate,
  getTemplateLibrary,
  listExercises,
  removeAssignment,
  saveNutritionTemplate,
  saveWorkoutTemplate,
  type AssignmentRow,
  type NutritionTemplateInput,
  type TemplateLibrary,
  type WorkoutTemplateInput,
} from '@/services/fitness'
import { listTrainers } from '@/services/staff'
import type { Difficulty, MealType, NutritionTemplate, WorkoutTemplate, WorkoutTemplateDay } from '@/types/fitness'

type Kind = 'workout' | 'nutrition'
type WorkoutItem = TemplateLibrary['workout'][number]
type NutritionItem = TemplateLibrary['nutrition'][number]

const levelLabels: Record<Difficulty, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }
const mealLabels: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' }

/** Reusable workout and nutrition templates, assigned to members by owners or trainers. */
export function FitnessPlansPage() {
  const [kind, setKind] = useState<Kind>('workout')
  const library = useAsync(getTemplateLibrary)
  const [editing, setEditing] = useState<{ kind: Kind; template: WorkoutTemplate | NutritionTemplate | null } | null>(null)
  const [assigning, setAssigning] = useState<{ kind: Kind; id: string; name: string } | null>(null)
  const [deleting, setDeleting] = useState<{ kind: Kind; id: string; name: string; count: number } | null>(null)
  const remove = useAction(deleteTemplate, { success: 'Template deleted.' })

  return (
    <>
      <PageHeader
        title="Fitness Plans"
        description="Build a plan once, assign it to many members."
        actions={
          <Button onClick={() => setEditing({ kind, template: null })}>
            <Plus aria-hidden="true" /> New {kind === 'workout' ? 'workout' : 'nutrition'} template
          </Button>
        }
      />
      <Tabs
        id="template-kind"
        label="Template type"
        value={kind}
        onChange={setKind}
        items={[
          { value: 'workout', label: 'Workout templates', count: library.status === 'success' ? library.data.workout.length : undefined },
          { value: 'nutrition', label: 'Nutrition templates', count: library.status === 'success' ? library.data.nutrition.length : undefined },
        ]}
        className="mb-4"
      />
      <div role="tabpanel" id="template-kind-panel" aria-labelledby={`template-kind-${kind}`}>
        <AsyncView state={library} loading={<Skeleton className="h-96 rounded-xl" />}>
          {(data) => {
            const items: (WorkoutItem | NutritionItem)[] = kind === 'workout' ? data.workout : data.nutrition
            if (!items.length) {
              return (
                <Card>
                  <EmptyState icon={kind === 'workout' ? Dumbbell : Apple} title="No templates yet" action={<Button onClick={() => setEditing({ kind, template: null })}>Create template</Button>} />
                </Card>
              )
            }
            return (
              <ul className="grid gap-4 lg:grid-cols-2">
                {items.map((template) => (
                  <li key={template.id}>
                    <TemplateCard
                      kind={kind}
                      template={template}
                      onEdit={() => setEditing({ kind, template })}
                      onAssign={() => setAssigning({ kind, id: template.id, name: template.name })}
                      onDelete={() => setDeleting({ kind, id: template.id, name: template.name, count: template.assignments.length })}
                    />
                  </li>
                ))}
              </ul>
            )
          }}
        </AsyncView>
      </div>

      <Drawer width="lg" open={editing !== null} onClose={() => setEditing(null)} title={editing ? `${editing.template ? 'Edit' : 'New'} ${editing.kind} template` : 'Template'}>
        {editing?.kind === 'workout' && <WorkoutTemplateForm template={editing.template as WorkoutTemplate | null} onDone={() => setEditing(null)} />}
        {editing?.kind === 'nutrition' && <NutritionTemplateForm template={editing.template as NutritionTemplate | null} onDone={() => setEditing(null)} />}
      </Drawer>
      <Dialog size="lg" open={assigning !== null} onClose={() => setAssigning(null)} title={`Assign “${assigning?.name ?? ''}”`} description="Members keep one workout and one nutrition template; assigning replaces their current one of the same type.">
        {assigning && <AssignForm {...assigning} onDone={() => setAssigning(null)} />}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title={`Delete “${deleting?.name ?? ''}”?`}
        description={deleting?.count ? `${deleting.count} members will lose this plan. This cannot be undone.` : 'This cannot be undone.'}
        confirmLabel="Delete template"
        onConfirm={async () => {
          if (!deleting || !(await remove.run(deleting.kind, deleting.id)).ok) throw new Error('Not deleted')
        }}
      />
    </>
  )
}

function TemplateCard({ kind, template, onEdit, onAssign, onDelete }: { kind: Kind; template: WorkoutItem | NutritionItem; onEdit: () => void; onAssign: () => void; onDelete: () => void }) {
  const unassign = useAction(removeAssignment, { success: 'Assignment removed.' })
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 p-5 pb-3">
        <div className="min-w-0">
          <h2 className="font-semibold">{template.name}</h2>
          <p className="text-sm text-muted-foreground">{template.description}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${template.name}`}>
            <Pencil aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`Delete ${template.name}`} className="hover:text-danger">
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="flex-1 space-y-4 px-5 pb-5 text-sm">
        {kind === 'workout' ? <WorkoutSummary template={template as WorkoutItem} /> : <NutritionSummary template={template as NutritionItem} />}
        <div>
          <h3 className="mb-2 font-medium">Assigned to {formatNumber(template.assignments.length)}</h3>
          {template.assignments.length === 0 ? (
            <p className="text-muted-foreground">Nobody yet.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {template.assignments.map((row: AssignmentRow) => (
                <li key={row.id} className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-3">
                  <Link to={`/owner/members/${row.memberId}`} className="hover:underline">{row.memberName}</Link>
                  <button type="button" className="-m-1 rounded-full p-1 text-muted-foreground hover:text-foreground disabled:opacity-50 pointer-coarse:-m-2.5 pointer-coarse:p-3" aria-label={`Remove ${row.memberName}`} disabled={unassign.isBusy} onClick={() => unassign.run(row.id)}>
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="border-t p-3">
        <Button variant="secondary" size="sm" onClick={onAssign}>
          <UserPlus aria-hidden="true" /> Assign to members
        </Button>
      </div>
    </Card>
  )
}

function WorkoutSummary({ template }: { template: WorkoutItem }) {
  const exercises = useAsync(listExercises)
  const name = (id: string) => (exercises.status === 'success' ? (exercises.data.find((exercise) => exercise.id === id)?.name ?? id) : '…')
  return (
    <>
      <StatusBadge tone="info">{levelLabels[template.level]}</StatusBadge>
      <div className="grid gap-3 sm:grid-cols-2">
        {template.days.map((day) => (
          <div key={day.name} className="rounded-lg border p-3">
            <h3 className="font-medium">{day.name}</h3>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              {day.exercises.map((exercise, index) => (
                <li key={`${exercise.exerciseId}-${index}`}>
                  {name(exercise.exerciseId)} · {exercise.sets}×{exercise.reps ?? `${exercise.durationMinutes} min`}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  )
}

function NutritionSummary({ template }: { template: NutritionItem }) {
  return (
    <>
      <dl className="grid grid-cols-4 gap-2 rounded-lg border p-3 text-center">
        {[
          ['kcal', template.calories],
          ['Protein', `${template.proteinGrams} g`],
          ['Carbs', `${template.carbsGrams} g`],
          ['Fat', `${template.fatGrams} g`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{typeof value === 'number' ? formatNumber(value) : value}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-1">
        {template.meals.map((meal, index) => (
          <li key={index}>
            <span className="font-medium">{mealLabels[meal.meal]}:</span> <span className="text-muted-foreground">{meal.description}</span>
            {meal.items?.length ? <span className="text-xs text-muted-foreground"> · {meal.items.length} {meal.items.length === 1 ? 'food' : 'foods'} for the member meal planner</span> : null}
          </li>
        ))}
      </ul>
    </>
  )
}

function AssignForm({ kind, id, onDone }: { kind: Kind; id: string; name: string; onDone: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [trainerId, setTrainerId] = useState('')
  const trainers = useAsync(listTrainers)
  const showTrainers = isFeatureEnabled(useSettings().features, 'trainers')
  const assign = useAction(assignTemplate, { success: ({ assigned, replaced }) => `Assigned to ${assigned} ${assigned === 1 ? 'member' : 'members'}${replaced ? ` (replaced ${replaced} previous)` : ''}.` })
  return (
    <div className="space-y-4">
      <MemberChecklist label="Members to assign" selected={selected} onChange={setSelected} describe={showTrainers ? (member) => (member.trainerName ? `Trainer: ${member.trainerName}` : 'No trainer') : (member) => member.plan?.name ?? 'No plan'} />
      {showTrainers && <Select label="Responsible trainer" value={trainerId} onChange={(event) => setTrainerId(event.target.value)} placeholder="None" options={trainers.status === 'success' ? trainers.data.map((trainer) => ({ value: trainer.id, label: trainer.fullName })) : []} />}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button disabled={!selected.size || assign.isBusy} onClick={async () => { if ((await assign.run(kind, id, [...selected], trainerId || null)).ok) onDone() }}>
          {assign.isBusy ? 'Assigning…' : `Assign to ${selected.size || ''} ${selected.size === 1 ? 'member' : 'members'}`}
        </Button>
      </div>
    </div>
  )
}

function WorkoutTemplateForm({ template, onDone }: { template: WorkoutTemplate | null; onDone: () => void }) {
  const exercises = useAsync(listExercises)
  const [values, setValues] = useState<WorkoutTemplateInput>({
    name: template?.name ?? '',
    description: template?.description ?? '',
    level: template?.level ?? 'beginner',
    days: template?.days ?? [{ name: 'Day A', exercises: [] }],
  })
  const save = useAction((input: WorkoutTemplateInput) => saveWorkoutTemplate(input, template?.id), { success: template ? 'Template updated.' : 'Template created.' })
  const errors = save.fieldErrors
  const exerciseOptions = exercises.status === 'success' ? exercises.data.map((exercise) => ({ value: exercise.id, label: exercise.name })) : []
  const updateDay = (index: number, change: (day: WorkoutTemplateDay) => WorkoutTemplateDay) => setValues((current) => ({ ...current, days: current.days.map((day, at) => (at === index ? change(day) : day)) }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((await save.run(values)).ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Input label="Template name" required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={errors.name} />
      <Textarea label="Description" rows={2} value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} />
      <Select label="Level" value={values.level} onChange={(event) => setValues({ ...values, level: event.target.value as Difficulty })} options={Object.entries(levelLabels).map(([value, label]) => ({ value, label }))} />
      {errors.days && <p className="text-sm text-danger">{errors.days}</p>}
      {values.days.map((day, dayIndex) => (
        <FieldGroup key={dayIndex} legend={day.name || `Day ${dayIndex + 1}`} className="rounded-lg border p-4">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input label="Day name" value={day.name} onChange={(event) => updateDay(dayIndex, (current) => ({ ...current, name: event.target.value }))} error={errors[`days.${dayIndex}.name`]} />
            </div>
            <Button variant="ghost" size="icon" aria-label={`Remove ${day.name || 'day'}`} onClick={() => setValues((current) => ({ ...current, days: current.days.filter((_, at) => at !== dayIndex) }))}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
          {errors[`days.${dayIndex}.exercises`] && <p className="text-sm text-danger">{errors[`days.${dayIndex}.exercises`]}</p>}
          <ul className="space-y-3">
            {day.exercises.map((exercise, exerciseIndex) => {
              const setExercise = (patch: Partial<typeof exercise>) => updateDay(dayIndex, (current) => ({ ...current, exercises: current.exercises.map((item, at) => (at === exerciseIndex ? { ...item, ...patch } : item)) }))
              return (
                <li key={exerciseIndex} className="grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-[1fr_4.5rem_4.5rem_5rem_auto] sm:items-end">
                  <div className="col-span-2 sm:col-span-1">
                    <Select label="Exercise" value={exercise.exerciseId} onChange={(event) => setExercise({ exerciseId: event.target.value })} options={exerciseOptions} />
                  </div>
                  <Input label="Sets" type="number" min="1" max="20" value={String(exercise.sets)} onChange={(event) => setExercise({ sets: Number(event.target.value) })} />
                  <Input label="Reps" type="number" min="1" value={exercise.reps === null ? '' : String(exercise.reps)} onChange={(event) => setExercise({ reps: event.target.value ? Number(event.target.value) : null })} />
                  <Input label="Minutes" type="number" min="1" value={exercise.durationMinutes === null ? '' : String(exercise.durationMinutes)} onChange={(event) => setExercise({ durationMinutes: event.target.value ? Number(event.target.value) : null })} />
                  <Button variant="ghost" size="icon" aria-label="Remove exercise" onClick={() => updateDay(dayIndex, (current) => ({ ...current, exercises: current.exercises.filter((_, at) => at !== exerciseIndex) }))}>
                    <X aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
          <Button variant="secondary" size="sm" disabled={!exerciseOptions.length} onClick={() => updateDay(dayIndex, (current) => ({ ...current, exercises: [...current.exercises, { exerciseId: exerciseOptions[0].value, sets: 3, reps: 10, durationMinutes: null, restSeconds: 60 }] }))}>
            <Plus aria-hidden="true" /> Add exercise
          </Button>
        </FieldGroup>
      ))}
      <Button variant="secondary" onClick={() => setValues((current) => ({ ...current, days: [...current.days, { name: `Day ${String.fromCharCode(65 + current.days.length)}`, exercises: [] }] }))}>
        <Plus aria-hidden="true" /> Add day
      </Button>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={save.isBusy}>{save.isBusy ? 'Saving…' : 'Save template'}</Button>
      </div>
    </form>
  )
}

function NutritionTemplateForm({ template, onDone }: { template: NutritionTemplate | null; onDone: () => void }) {
  const [values, setValues] = useState({
    name: template?.name ?? '',
    description: template?.description ?? '',
    calories: String(template?.calories ?? 2000),
    proteinGrams: String(template?.proteinGrams ?? 120),
    carbsGrams: String(template?.carbsGrams ?? 230),
    fatGrams: String(template?.fatGrams ?? 65),
  })
  const [meals, setMeals] = useState(template?.meals ?? [{ meal: 'breakfast' as MealType, description: '' }])
  const save = useAction((input: NutritionTemplateInput) => saveNutritionTemplate(input, template?.id), { success: template ? 'Template updated.' : 'Template created.' })
  const errors = save.fieldErrors
  const macroCalories = Number(values.proteinGrams) * 4 + Number(values.carbsGrams) * 4 + Number(values.fatGrams) * 9

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await save.run({ name: values.name, description: values.description, calories: Number(values.calories), proteinGrams: Number(values.proteinGrams), carbsGrams: Number(values.carbsGrams), fatGrams: Number(values.fatGrams), meals })
    if (result.ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Input label="Template name" required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={errors.name} />
      <Textarea label="Description" rows={2} value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} />
      <FieldGroup legend="Daily targets" description={`Macros add up to about ${formatNumber(Math.round(macroCalories))} kcal.`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Input label="Calories" type="number" min="800" max="6000" value={values.calories} onChange={(event) => setValues({ ...values, calories: event.target.value })} error={errors.calories} />
          <Input label="Protein (g)" type="number" min="0" value={values.proteinGrams} onChange={(event) => setValues({ ...values, proteinGrams: event.target.value })} error={errors.proteinGrams} />
          <Input label="Carbs (g)" type="number" min="0" value={values.carbsGrams} onChange={(event) => setValues({ ...values, carbsGrams: event.target.value })} error={errors.carbsGrams} />
          <Input label="Fat (g)" type="number" min="0" value={values.fatGrams} onChange={(event) => setValues({ ...values, fatGrams: event.target.value })} error={errors.fatGrams} />
        </div>
      </FieldGroup>
      <FieldGroup legend="Meals">
        {errors.meals && <p className="text-sm text-danger">{errors.meals}</p>}
        <ul className="space-y-3">
          {meals.map((meal, index) => (
            <li key={index} className="grid grid-cols-[8rem_1fr_auto] items-end gap-2">
              <Select label="Meal" value={meal.meal} onChange={(event) => setMeals((current) => current.map((item, at) => (at === index ? { ...item, meal: event.target.value as MealType } : item)))} options={Object.entries(mealLabels).map(([value, label]) => ({ value, label }))} />
              <Input label="What to eat" value={meal.description} onChange={(event) => setMeals((current) => current.map((item, at) => (at === index ? { ...item, description: event.target.value } : item)))} />
              <Button variant="ghost" size="icon" aria-label="Remove meal" onClick={() => setMeals((current) => current.filter((_, at) => at !== index))}>
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" size="sm" onClick={() => setMeals((current) => [...current, { meal: 'snack', description: '' }])}>
          <Plus aria-hidden="true" /> Add meal
        </Button>
      </FieldGroup>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={save.isBusy}>{save.isBusy ? 'Saving…' : 'Save template'}</Button>
      </div>
    </form>
  )
}

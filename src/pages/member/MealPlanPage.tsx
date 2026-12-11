import { CalendarCheck, Copy, Pencil, Plus, Trash2, UserRoundCheck, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AsyncView, Button, Card, Checkbox, ConfirmDialog, Dialog, EmptyState, Input, Notice, Select, Skeleton, StatusBadge } from '@/components/ui'
import { dietLabels, MEAL_TYPES, mealLabels, scaleFood } from '@/domain/nutrition'
import { useCurrentMemberId } from '@/features/demo-portal'
import { DateStepper, MemberPageHeader } from '@/features/member-app'
import { dayLabel, FoodPickerDrawer, IllustrativeNote, kcal, MacroLine } from '@/features/nutrition'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { addDays, weekDates } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { formatDate, formatDatePart, formatNumber } from '@/lib/format'
import {
  applyTrainerPlan,
  copyPlannedDay,
  copyPlannedMeal,
  deletePlannedMeal,
  getFoodPicker,
  getMealPlanWeek,
  logPlannedMeals,
  savePlannedMeal,
  updateFitnessProfile,
  type MealPlanWeek,
  type PlannedMealView,
} from '@/services/nutrition'
import { getSettings } from '@/store/settings'
import type { DietType, Food, FoodPortion, MealType } from '@/types/fitness'

/**
 * Weekly meal planner. Planned meals are separate from the food diary: they only count
 * as eaten once the member logs them ("I ate this"), and each planned food is logged once.
 */
export function MealPlanPage() {
  const memberId = useCurrentMemberId()
  const [weekStart, setWeekStart] = useState(() => weekDates(today(), getSettings().regional.weekStartsOn)[0])
  const week = useAsync(() => getMealPlanWeek(memberId, weekStart), [memberId, weekStart])
  const thisWeek = weekDates(today(), getSettings().regional.weekStartsOn)[0]

  return (
    <>
      <MemberPageHeader title="Meal planner" back={{ to: '/member/nutrition', label: 'Nutrition' }} />
      <div className="space-y-5">
        <DateStepper
          label={`${formatDate(weekStart, 'short')} – ${formatDate(addDays(weekStart, 6), 'short')}`}
          sublabel={weekStart === thisWeek ? 'This week' : weekStart === addDays(thisWeek, 7) ? 'Next week' : undefined}
          onPrevious={() => setWeekStart(addDays(weekStart, -7))}
          onNext={() => setWeekStart(addDays(weekStart, 7))}
          previousLabel="Previous week"
          nextLabel="Next week"
          extra={
            weekStart !== thisWeek ? (
              <Button variant="secondary" size="sm" onClick={() => setWeekStart(thisWeek)}>
                This week
              </Button>
            ) : undefined
          }
        />
        <AsyncView state={week} loading={<Skeleton className="h-[32rem] rounded-2xl" />}>
          {(data) => <PlanWeek data={data} memberId={memberId} />}
        </AsyncView>
      </div>
    </>
  )
}

type Editing = { mode: 'new'; date: string; meal: MealType } | { mode: 'edit'; meal: PlannedMealView }

function PlanWeek({ data, memberId }: { data: MealPlanWeek; memberId: string }) {
  const onDate = today()
  const [selected, setSelected] = useState(() => (data.dates.includes(onDate) ? onDate : data.dates[0]))
  const [editing, setEditing] = useState<Editing | null>(null)
  const [copying, setCopying] = useState<{ kind: 'meal'; meal: PlannedMealView } | { kind: 'day'; date: string } | null>(null)
  const [deleting, setDeleting] = useState<PlannedMealView | null>(null)
  const [applying, setApplying] = useState(false)
  const day = data.days.find((item) => item.date === selected) ?? data.days[0]
  const log = useAction(logPlannedMeals, { success: ({ added, skipped }) => (added ? `Logged ${added} ${added === 1 ? 'food' : 'foods'} to your diary${skipped ? `; ${skipped} were already logged` : ''}.` : 'Already in your diary. Nothing was added twice.') })
  const remove = useAction(deletePlannedMeal, { success: 'Planned meal deleted.' })
  const diet = useAction(updateFitnessProfile, { success: 'Dietary preference saved.' })
  const futureDates = data.dates.filter((date) => date >= onDate)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 @2xl:grid-cols-[1fr_auto] @2xl:items-end">
        <Select label="Dietary preference" hint="Filters food search and warns about foods outside it." value={data.diet} disabled={diet.isBusy} onChange={(event) => diet.run(memberId, { diet: event.target.value as DietType | 'any' })} options={Object.entries(dietLabels).map(([value, label]) => ({ value, label }))} />
        <Button variant="secondary" onClick={() => setApplying(true)} disabled={!data.templates.length || !futureDates.length}>
          <Wand2 aria-hidden="true" /> Fill week from a template
        </Button>
      </div>
      {data.trainerPlan && (
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <UserRoundCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Trainer plan: <span className="font-medium text-foreground">{data.trainerPlan.name}</span>
            {data.trainerPlan.trainerName ? ` from ${data.trainerPlan.trainerName}` : ''} · {kcal(data.trainerPlan.calories)} a day
            {!data.trainerPlan.totals && ' (text only, no foods to plan with yet)'}
          </span>
        </p>
      )}

      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Choose a day">
        {data.days.map((item) => {
          const over = item.totals.calories > data.targets.calories * 1.1
          return (
            <button
              key={item.date}
              type="button"
              aria-pressed={item.date === selected}
              aria-label={`${formatDate(item.date, 'long')}: ${item.meals.length} planned meals, ${Math.round(item.totals.calories)} kcal`}
              onClick={() => setSelected(item.date)}
              className={cn('flex min-h-16 flex-col items-center justify-center rounded-xl border px-1 py-2 text-center', item.date === selected ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted/50', item.date === onDate && item.date !== selected && 'border-primary')}
            >
              <span className="text-xs font-medium">{formatDatePart(item.date, 'weekday')}</span>
              <span className="text-lg leading-tight font-bold">{Number(item.date.slice(8))}</span>
              <span className={cn('text-[10px] tabular-nums', item.date === selected ? 'opacity-90' : over ? 'text-warning' : 'text-muted-foreground')}>{item.meals.length ? formatNumber(Math.round(item.totals.calories)) : '—'}</span>
            </button>
          )
        })}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">{dayLabel(day.date)}</h2>
            <p className="text-sm text-muted-foreground">
              Planned {kcal(day.totals.calories)} of {kcal(data.targets.calories)} · <MacroLine macros={day.totals} />
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={!day.meals.length} onClick={() => setCopying({ kind: 'day', date: day.date })}>
              <Copy aria-hidden="true" /> Copy day
            </Button>
            {day.date <= onDate && day.meals.some((meal) => !meal.isFullyLogged) && (
              <Button size="sm" disabled={log.isBusy} onClick={() => log.run(memberId, day.meals.filter((meal) => !meal.isFullyLogged).map((meal) => meal.id))}>
                <CalendarCheck aria-hidden="true" /> Log all as eaten
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        {MEAL_TYPES.map((mealType) => {
          const meals = day.meals.filter((meal) => meal.meal === mealType)
          return (
            <section key={mealType} aria-labelledby={`plan-${mealType}`} className="rounded-2xl border bg-card">
              <header className="flex items-center justify-between gap-2 px-4 py-3">
                <h3 id={`plan-${mealType}`} className="font-bold">
                  {mealLabels[mealType]}
                </h3>
                <Button size="sm" variant="ghost" onClick={() => setEditing({ mode: 'new', date: day.date, meal: mealType })}>
                  <Plus aria-hidden="true" /> Plan
                </Button>
              </header>
              {meals.length === 0 ? (
                <p className="border-t px-4 py-3 text-sm text-muted-foreground">Nothing planned.</p>
              ) : (
                <ul className="divide-y border-t">
                  {meals.map((meal) => (
                    <li key={meal.id} className="space-y-2 px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold">{meal.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {kcal(meal.totals.calories)} · <MacroLine macros={meal.totals} />
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {meal.source === 'trainer' && <StatusBadge tone="info">Trainer</StatusBadge>}
                          {meal.isFullyLogged ? <StatusBadge tone="success">Logged</StatusBadge> : meal.foods.some((item) => item.isLogged) ? <StatusBadge tone="warning">Partly logged</StatusBadge> : <StatusBadge tone="neutral">Planned</StatusBadge>}
                        </div>
                      </div>
                      <p className="text-sm">{meal.foods.map((item) => `${item.food?.name ?? 'Unavailable food'}${item.servings !== 1 ? ` × ${formatNumber(item.servings, { maximumFractionDigits: 2 })}` : ''}`).join(', ')}</p>
                      {meal.foods.some((item) => item.food && data.diet !== 'any' && !fitsDietSafe(item.food.diet, data.diet)) && <p className="text-xs text-warning">Includes foods outside your {dietLabels[data.diet].toLowerCase()} preference.</p>}
                      <div className="flex flex-wrap gap-1.5">
                        {meal.date <= onDate && !meal.isFullyLogged && (
                          <Button size="sm" disabled={log.isBusy} onClick={() => log.run(memberId, [meal.id])}>
                            <CalendarCheck aria-hidden="true" /> I ate this
                          </Button>
                        )}
                        <Button size="sm" variant="secondary" onClick={() => setEditing({ mode: 'edit', meal })}>
                          <Pencil aria-hidden="true" /> Edit
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setCopying({ kind: 'meal', meal })}>
                          <Copy aria-hidden="true" /> Copy
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={`Delete ${meal.name}`} onClick={() => setDeleting(meal)}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      {day.meals.length === 0 && <EmptyState icon={CalendarCheck} title="Plan this day" description="Add meals from the food database, your saved meals or a gym template. Copy a good day to the rest of the week." className="py-6" />}
      <Notice title="Plans aren’t counted as eaten">Planned calories stay here. Tap “I ate this” on the day to copy a meal into your diary. Each planned food is logged only once.</Notice>
      <IllustrativeNote />

      {editing && <PlannedMealEditor key={editing.mode === 'edit' ? editing.meal.id : `${editing.date}-${editing.meal}`} editing={editing} dates={data.dates} memberId={memberId} onClose={() => setEditing(null)} />}
      {copying && <CopyDialog copying={copying} dates={data.dates} memberId={memberId} onClose={() => setCopying(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        tone="danger"
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="Only the plan is deleted. Anything already logged in your diary stays."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleting && !(await remove.run(memberId, deleting.id)).ok) throw new Error('Not deleted')
        }}
      />
      {applying && <TemplateDialog data={data} dates={futureDates} memberId={memberId} onClose={() => setApplying(false)} />}
    </div>
  )
}

function TemplateDialog({ data, dates, memberId, onClose }: { data: MealPlanWeek; dates: string[]; memberId: string; onClose: () => void }) {
  const assignedId = data.trainerPlan?.totals ? data.trainerPlan.id : null
  const [templateId, setTemplateId] = useState(assignedId ?? data.templates[0]?.id ?? '')
  const chosen = data.templates.find((item) => item.id === templateId)
  const apply = useAction(applyTrainerPlan, { success: (count) => (count ? `Added ${count} planned ${count === 1 ? 'meal' : 'meals'}.` : 'Every meal slot already had a plan, so nothing changed.') })
  return (
    <Dialog
      open
      onClose={onClose}
      title="Fill this week from a template"
      description={`Empty meal slots from ${dayLabel(dates[0]).toLowerCase()} to ${formatDate(data.dates[6], 'short')} are filled. Meals you already planned are kept.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!chosen || apply.isBusy} onClick={async () => {
            if ((await apply.run(memberId, dates, templateId)).ok) onClose()
          }}>Fill empty slots</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Select label="Template" value={templateId} onChange={(event) => setTemplateId(event.target.value)} options={data.templates.map((item) => ({ value: item.id, label: item.id === assignedId ? `${item.name} (your trainer’s plan)` : item.name }))} />
        {chosen && (
          <p className="text-sm text-muted-foreground">
            {chosen.description} About {kcal(chosen.totals.calories)} a day as planned.
          </p>
        )}
        <Notice title="Illustrative templates">These are general examples from your gym, not personalised nutrition advice. Adjust portions to your own targets, or ask a trainer.</Notice>
      </div>
    </Dialog>
  )
}

const order: DietType[] = ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian']
function fitsDietSafe(foodDiet: DietType, preference: DietType | 'any') {
  return preference === 'any' || order.indexOf(foodDiet) <= order.indexOf(preference)
}

function PlannedMealEditor({ editing, dates, memberId, onClose }: { editing: Editing; dates: string[]; memberId: string; onClose: () => void }) {
  const initial = editing.mode === 'edit' ? editing.meal : null
  const [name, setName] = useState(initial?.name ?? '')
  const [meal, setMeal] = useState<MealType>(initial?.meal ?? (editing.mode === 'new' ? editing.meal : 'breakfast'))
  const [date, setDate] = useState(initial?.date ?? (editing.mode === 'new' ? editing.date : dates[0]))
  const [items, setItems] = useState<FoodPortion[]>(initial ? initial.items.map(({ foodId, servings }) => ({ foodId, servings })) : [])
  const [picking, setPicking] = useState(false)
  const picker = useAsync(() => getFoodPicker(memberId), [memberId])
  const pickerFoods = picker.status === 'success' ? picker.data.foods : null
  const foods = useMemo(() => new Map<string, Food>((pickerFoods ?? []).map((food) => [food.id, food])), [pickerFoods])
  const save = useAction(savePlannedMeal, { success: initial ? 'Planned meal updated.' : 'Meal planned.' })
  const totals = items.reduce((sum, item) => {
    const food = foods.get(item.foodId)
    if (!food) return sum
    const scaled = scaleFood(food, item.servings)
    return { calories: sum.calories + scaled.calories, proteinGrams: sum.proteinGrams + scaled.proteinGrams, carbsGrams: sum.carbsGrams + scaled.carbsGrams, fatGrams: sum.fatGrams + scaled.fatGrams }
  }, { calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 })
  const dateOptions = [...new Set([date, ...dates])].sort().map((value) => ({ value, label: formatDate(value, 'long') }))

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={initial ? 'Edit planned meal' : `Plan ${mealLabels[meal].toLowerCase()}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!items.length || save.isBusy}
              onClick={async () => {
                const autoName = name.trim() || items.map((item) => foods.get(item.foodId)?.name).filter(Boolean).slice(0, 2).join(' + ')
                if ((await save.run(memberId, { date, meal, name: autoName, items }, initial?.id)).ok) onClose()
              }}
            >
              {save.isBusy ? 'Saving…' : 'Save plan'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Optional, e.g. Post-workout lunch" />
            </div>
            <Select label="Meal" value={meal} onChange={(event) => setMeal(event.target.value as MealType)} options={MEAL_TYPES.map((value) => ({ value, label: mealLabels[value] }))} />
            <div className="sm:col-span-2">
              <Select label="Day" value={date} onChange={(event) => setDate(event.target.value)} options={dateOptions} />
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Foods</p>
              <p className="text-sm text-muted-foreground tabular-nums">{kcal(totals.calories)}</p>
            </div>
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">No foods yet.</p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {items.map((item, index) => {
                  const food = foods.get(item.foodId)
                  return (
                    <li key={`${item.foodId}-${index}`} className="flex items-center gap-2 px-3 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{food?.name ?? 'Loading…'}</span>
                        <span className="block truncate text-xs text-muted-foreground">{food ? `${food.servingSize} · ${kcal(food.calories * item.servings)}` : ''}</span>
                      </span>
                      <label className="sr-only" htmlFor={`plan-servings-${index}`}>Servings of {food?.name}</label>
                      <input
                        id={`plan-servings-${index}`}
                        type="number"
                        inputMode="decimal"
                        min={0.25}
                        step={0.25}
                        value={item.servings}
                        onChange={(event) => setItems((current) => current.map((other, position) => (position === index ? { ...other, servings: Number(event.target.value) } : other)))}
                        className="h-9 w-20 rounded-md border bg-background px-2 text-right text-sm tabular-nums"
                      />
                      <Button variant="ghost" size="icon" aria-label={`Remove ${food?.name ?? 'food'}`} onClick={() => setItems((current) => current.filter((_, position) => position !== index))}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            <Button variant="secondary" className="mt-2 w-full" onClick={() => setPicking(true)}>
              <Plus aria-hidden="true" /> Add food or saved meal
            </Button>
          </div>
        </div>
      </Dialog>
      <FoodPickerDrawer
        open={picking}
        onClose={() => setPicking(false)}
        memberId={memberId}
        title="Add to plan"
        meal={meal}
        confirmLabel="Add to plan"
        onPickFood={async (portion) => {
          setItems((current) => [...current, portion])
          setPicking(false)
          return true
        }}
        onPickSavedMeal={async (saved, factor) => {
          setItems((current) => [...current, ...saved.items.map((item) => ({ foodId: item.foodId, servings: Math.round(item.servings * factor * 100) / 100 }))])
          if (!name.trim()) setName(saved.name)
          setPicking(false)
          return true
        }}
      />
    </>
  )
}

function CopyDialog({ copying, dates, memberId, onClose }: { copying: { kind: 'meal'; meal: PlannedMealView } | { kind: 'day'; date: string }; dates: string[]; memberId: string; onClose: () => void }) {
  const source = copying.kind === 'meal' ? copying.meal.date : copying.date
  const [targets, setTargets] = useState<string[]>([])
  const [includeNext, setIncludeNext] = useState(false)
  const copyMeal = useAction(copyPlannedMeal, { success: (count) => `Copied to ${count} ${count === 1 ? 'day' : 'days'}.` })
  const copyDay = useAction(copyPlannedDay, { success: (count) => `Copied ${count} planned ${count === 1 ? 'meal' : 'meals'}.` })
  const nextWeek = dates.map((date) => addDays(date, 7))
  const options = [...dates, ...(includeNext ? nextWeek : [])].filter((date) => date !== source)
  const busy = copyMeal.isBusy || copyDay.isBusy
  const toggle = (date: string) => setTargets((current) => (current.includes(date) ? current.filter((item) => item !== date) : [...current, date]))

  return (
    <Dialog
      open
      onClose={onClose}
      title={copying.kind === 'meal' ? `Copy “${copying.meal.name}”` : `Copy ${dayLabel(source).toLowerCase()}’s plan`}
      description="Copies are new plans. Existing plans on those days are kept."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!targets.length || busy}
            onClick={async () => {
              const result = copying.kind === 'meal' ? await copyMeal.run(memberId, copying.meal.id, targets) : await copyDay.run(memberId, copying.date, targets)
              if (result.ok) onClose()
            }}
          >
            Copy to {targets.length || ''} {targets.length === 1 ? 'day' : 'days'}
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Copy to</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((date) => (
            <Checkbox key={date} label={formatDate(date, 'long')} checked={targets.includes(date)} onChange={() => toggle(date)} />
          ))}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setIncludeNext((value) => !value)}>
          {includeNext ? 'Hide next week' : 'Show next week too'}
        </Button>
      </fieldset>
    </Dialog>
  )
}

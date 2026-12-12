import { CalendarCheck, Copy, Droplet, MoreHorizontal, Plus, Save, Target, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AsyncView, Button, ButtonLink, Card, CardContent, CardHeader, ConfirmDialog, Dialog, Drawer, Input, Notice, ProgressBar, Select, Skeleton, toast } from '@/components/ui'
import { isIsoDate } from '@/domain/validation'
import { MEAL_TYPES, mealLabels } from '@/domain/nutrition'
import { useCurrentMemberId } from '@/features/demo-portal'
import { DateStepper, MemberPageHeader, PhotoBanner } from '@/features/member-app'
import { dayLabel, FoodPickerDrawer, IllustrativeNote, kcal, MacroLine, MacroSummary, servingsLabel, TargetsCard } from '@/features/nutrition'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import { formatDate, formatNumber } from '@/lib/format'
import { formatLitres } from '@/lib/units'
import {
  addDiaryEntry,
  addWater,
  copyMealToDate,
  deleteDiaryEntry,
  deleteWater,
  duplicateDiaryEntry,
  getNutritionDay,
  getNutritionSettings,
  logPlannedMeals,
  logSavedMeal,
  saveMealFromDiary,
  updateDiaryEntry,
  type DiaryEntry,
  type NutritionDay,
} from '@/services/nutrition'
import { useMemberPreferences } from '@/store/member-preferences'
import type { MealType } from '@/types/fitness'

/** Daily food diary: calories, macros, meals, planned meals and water, with date navigation. */
export function NutritionPage() {
  const memberId = useCurrentMemberId()
  const [params, setParams] = useSearchParams()
  const onDate = today()
  const requested = params.get('date')
  const date = requested && isIsoDate(requested) && requested <= addDays(onDate, 7) ? requested : onDate
  const setDate = (next: string) => setParams(next === onDate ? {} : { date: next }, { replace: true })
  const day = useAsync(() => getNutritionDay(memberId, date), [memberId, date])
  const [editingTargets, setEditingTargets] = useState(false)

  return (
    <>
      <MemberPageHeader
        title="Nutrition"
        actions={
          <>
            <ButtonLink to="/member/meal-plan" variant="secondary" size="sm">
              <CalendarCheck aria-hidden="true" /> Planner
            </ButtonLink>
            <Button variant="secondary" size="sm" onClick={() => setEditingTargets(true)}>
              <Target aria-hidden="true" /> Targets
            </Button>
          </>
        }
      />
      <div className="space-y-5">
        <PhotoBanner image="/images/food-bowl.webp" eyebrow="Nutrition" title="Fuel the work" position="50% 60%">
          Log meals, follow your plan and keep water on track.
        </PhotoBanner>
        <DateStepper
          label={dayLabel(date)}
          sublabel={date === onDate || date === addDays(onDate, -1) ? formatDate(date, 'long') : undefined}
          onPrevious={() => setDate(addDays(date, -1))}
          onNext={() => setDate(addDays(date, 1))}
          previousLabel="Previous day"
          nextLabel="Next day"
          canGoNext={date < onDate}
          extra={
            date !== onDate ? (
              <Button variant="secondary" size="sm" onClick={() => setDate(onDate)}>
                Today
              </Button>
            ) : undefined
          }
        />
        <AsyncView state={day} loading={<Skeleton className="h-[32rem] rounded-2xl" />}>
          {(data) => <DiaryContent data={data} memberId={memberId} onEditTargets={() => setEditingTargets(true)} />}
        </AsyncView>
      </div>
      <Drawer open={editingTargets} onClose={() => setEditingTargets(false)} title="Daily targets">
        {editingTargets && <TargetsDrawerContent memberId={memberId} />}
      </Drawer>
    </>
  )
}

function TargetsDrawerContent({ memberId }: { memberId: string }) {
  const settings = useAsync(() => getNutritionSettings(memberId), [memberId])
  return (
    <AsyncView state={settings} loading={<Skeleton className="h-96 rounded-2xl" />}>
      {(data) => <TargetsCard key={`${data.targets.calories}-${data.targets.source}-${data.targets.waterMillilitres}`} settings={data} memberId={memberId} />}
    </AsyncView>
  )
}

function DiaryContent({ data, memberId, onEditTargets }: { data: NutritionDay; memberId: string; onEditTargets: () => void }) {
  const [adding, setAdding] = useState<MealType | null>(null)
  const [pickerMeal, setPickerMeal] = useState<MealType>('breakfast')
  const [editing, setEditing] = useState<DiaryEntry | null>(null)
  const add = useAction(addDiaryEntry)
  const addMeal = useAction(logSavedMeal)
  const openPicker = (meal: MealType) => {
    setPickerMeal(meal)
    setAdding(meal)
  }

  return (
    <div className="grid items-start gap-5 @3xl:grid-cols-[1fr_20rem]">
      <div className="space-y-5">
        <Card className="p-5">
          <MacroSummary totals={data.totals} targets={data.targets} />
          {data.targets.isDefault && (
            <p className="mt-3 text-sm text-muted-foreground">
              Using a general 2,000 kcal starting point. <button type="button" onClick={onEditTargets} className="font-medium text-primary underline-offset-2 hover:underline">Set your own targets</button>
            </p>
          )}
        </Card>

        {data.isFuture ? (
          <Notice title="This day hasn’t happened yet">
            The diary is for food you have eaten. <Link to="/member/meal-plan" className="font-medium underline">Plan meals for this day</Link> instead.
          </Notice>
        ) : (
          <PlannedMeals data={data} memberId={memberId} />
        )}

        {MEAL_TYPES.map((meal) => (
          <MealSection key={meal} meal={meal} data={data} memberId={memberId} onAdd={() => openPicker(meal)} onEdit={setEditing} />
        ))}
        <IllustrativeNote />
      </div>

      <div className="space-y-5 @3xl:sticky @3xl:top-24">
        <WaterCard data={data} memberId={memberId} />
      </div>

      <FoodPickerDrawer
        open={adding !== null}
        onClose={() => setAdding(null)}
        memberId={memberId}
        title={`Add to ${mealLabels[pickerMeal].toLowerCase()} · ${dayLabel(data.date)}`}
        meal={pickerMeal}
        onMealChange={setPickerMeal}
        confirmLabel="Add to diary"
        onPickFood={async (portion, meal) => {
          const result = await add.run(memberId, { date: data.date, meal, foodId: portion.foodId, servings: portion.servings })
          if (result.ok) toastAdded(meal)
          return result.ok
        }}
        onPickSavedMeal={async (saved, factor, meal) => {
          const result = await addMeal.run(memberId, saved.id, { date: data.date, meal }, factor)
          if (result.ok) toastAdded(meal, saved.name)
          return result.ok
        }}
      />
      <EntryDialog entry={editing} date={data.date} memberId={memberId} onClose={() => setEditing(null)} />
    </div>
  )
}

function toastAdded(meal: MealType, name?: string) {
  toast.success(`${name ? `${name} added` : 'Added'} to ${mealLabels[meal].toLowerCase()}.`)
}

function PlannedMeals({ data, memberId }: { data: NutritionDay; memberId: string }) {
  const log = useAction(logPlannedMeals, { success: ({ added, skipped }) => (added ? `Logged ${added} ${added === 1 ? 'food' : 'foods'}${skipped ? ` (${skipped} already logged)` : ''}.` : 'Everything was already logged.') })
  const pending = data.planned.filter((item) => item.loggedItems < item.meal.items.length)
  if (!pending.length) return null
  return (
    <Card className="border-dashed border-primary/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Planned for {dayLabel(data.date).toLowerCase()}</p>
          <p className="text-sm text-muted-foreground">Planned meals don’t count until you log them as eaten.</p>
        </div>
        {pending.length > 1 && (
          <Button size="sm" variant="secondary" disabled={log.isBusy} onClick={() => log.run(memberId, pending.map((item) => item.meal.id))}>
            Log all
          </Button>
        )}
      </div>
      <ul className="mt-3 divide-y">
        {pending.map(({ meal, totals, loggedItems }) => (
          <li key={meal.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <p className="font-medium">
                {mealLabels[meal.meal]} · {meal.name}
              </p>
              <p className="text-sm text-muted-foreground">
                {kcal(totals.calories)}
                {loggedItems > 0 && ` · ${loggedItems} of ${meal.items.length} logged`}
              </p>
            </div>
            <Button size="sm" disabled={log.isBusy} onClick={() => log.run(memberId, [meal.id])}>
              <CalendarCheck aria-hidden="true" /> I ate this
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MealSection({ meal, data, memberId, onAdd, onEdit }: { meal: MealType; data: NutritionDay; memberId: string; onAdd: () => void; onEdit: (entry: DiaryEntry) => void }) {
  const section = data.meals[meal]
  const [menuOpen, setMenuOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const copy = useAction(copyMealToDate, { success: (count) => `Copied ${count} ${count === 1 ? 'food' : 'foods'} from yesterday.` })
  const yesterday = addDays(data.date, -1)
  return (
    <section aria-labelledby={`meal-${meal}`} className="rounded-2xl border bg-card">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 id={`meal-${meal}`} className="font-bold">
            {mealLabels[meal]}
          </h2>
          <p className="text-xs text-muted-foreground">
            {section.entries.length ? (
              <>
                {kcal(section.totals.calories)} · <MacroLine macros={section.totals} />
              </>
            ) : (
              'Nothing logged'
            )}
          </p>
        </div>
        {!data.isFuture && (
          <>
            <Button variant="ghost" size="icon" aria-label={`More options for ${mealLabels[meal].toLowerCase()}`} aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
            <Button size="sm" className="h-10" onClick={onAdd}>
              <Plus aria-hidden="true" /> Add
            </Button>
          </>
        )}
      </header>
      {menuOpen && (
        <div className="flex flex-wrap gap-2 border-b bg-muted/40 px-4 py-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={copy.isBusy}
            onClick={async () => {
              if ((await copy.run(memberId, { date: yesterday, meal }, { date: data.date, meal })).ok) setMenuOpen(false)
            }}
          >
            <Copy aria-hidden="true" /> Copy yesterday’s {mealLabels[meal].toLowerCase()}
          </Button>
          <Button variant="secondary" size="sm" disabled={!section.entries.length} onClick={() => setSaving(true)}>
            <Save aria-hidden="true" /> Save as meal
          </Button>
        </div>
      )}
      {section.entries.length > 0 && (
        <ul className="divide-y">
          {section.entries.map((entry) => (
            <li key={entry.id}>
              <button type="button" onClick={() => onEdit(entry)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50" aria-label={`${entry.food.name}, ${servingsLabel(entry.food, entry.servings)}, ${kcal(entry.macros.calories)}. Edit`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{entry.food.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {servingsLabel(entry.food, entry.servings)}
                    {entry.plannedItemId ? ' · from plan' : ''}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{formatNumber(Math.round(entry.macros.calories))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <SaveMealDialog open={saving} onClose={() => setSaving(false)} memberId={memberId} date={data.date} meal={meal} />
    </section>
  )
}

function SaveMealDialog({ open, onClose, memberId, date, meal }: { open: boolean; onClose: () => void; memberId: string; date: string; meal: MealType }) {
  const [name, setName] = useState('')
  const save = useAction(saveMealFromDiary, { success: (saved) => `Saved “${saved.name}”. Find it under Meals when adding food.` })
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Save ${mealLabels[meal].toLowerCase()} as a meal`}
      description="Reuse these foods with one tap later."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.isBusy}
            onClick={async () => {
              if ((await save.run(memberId, date, meal, name)).ok) {
                setName('')
                onClose()
              }
            }}
          >
            Save meal
          </Button>
        </>
      }
    >
      <Input label="Meal name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. My usual breakfast" error={save.fieldErrors.name} />
    </Dialog>
  )
}

function EntryDialog({ entry, date, memberId, onClose }: { entry: DiaryEntry | null; date: string; memberId: string; onClose: () => void }) {
  return entry ? <EntryEditor key={entry.id} entry={entry} date={date} memberId={memberId} onClose={onClose} /> : null
}

function EntryEditor({ entry, date, memberId, onClose }: { entry: DiaryEntry; date: string; memberId: string; onClose: () => void }) {
  const [servings, setServings] = useState(String(entry.servings))
  const [meal, setMeal] = useState<MealType>(entry.meal)
  const [copyTo, setCopyTo] = useState<'today' | 'same'>(date === today() ? 'same' : 'today')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const update = useAction(updateDiaryEntry, { success: 'Entry updated.' })
  const duplicate = useAction(duplicateDiaryEntry, { success: 'Entry duplicated.' })
  const remove = useAction(deleteDiaryEntry, { success: `${entry.food.name} removed.` })
  const value = Number(servings)
  const valid = Number.isFinite(value) && value > 0 && value <= 20
  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={entry.food.name}
        description={`1 serving = ${entry.food.servingSize}`}
        footer={
          <>
            <Button variant="ghost" className="mr-auto text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden="true" /> Delete
            </Button>
            <Button
              variant="secondary"
              disabled={duplicate.isBusy}
              onClick={async () => {
                if ((await duplicate.run(memberId, entry.id, { date: copyTo === 'today' ? today() : date, meal })).ok) onClose()
              }}
            >
              <Copy aria-hidden="true" /> Duplicate
            </Button>
            <Button
              disabled={!valid || update.isBusy}
              onClick={async () => {
                if ((await update.run(memberId, entry.id, { meal, servings: value })).ok) onClose()
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Servings" type="number" inputMode="decimal" min={0.1} step={0.25} value={servings} onChange={(event) => setServings(event.target.value)} error={valid ? undefined : 'Enter 0.1 to 20.'} />
          <Select label="Meal" value={meal} onChange={(event) => setMeal(event.target.value as MealType)} options={MEAL_TYPES.map((item) => ({ value: item, label: mealLabels[item] }))} />
          {date !== today() && (
            <Select label="Duplicate to" value={copyTo} onChange={(event) => setCopyTo(event.target.value as 'today' | 'same')} options={[{ value: 'today', label: 'Today' }, { value: 'same', label: dayLabel(date) }]} />
          )}
        </div>
        {valid && (
          <p className="mt-4 rounded-xl bg-muted/50 p-3 text-sm">
            <span className="font-semibold">{kcal(entry.food.calories * value)}</span> · <MacroLine macros={{ proteinGrams: entry.food.proteinGrams * value, carbsGrams: entry.food.carbsGrams * value, fatGrams: entry.food.fatGrams * value }} />
          </p>
        )}
      </Dialog>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        tone="danger"
        title={`Delete ${entry.food.name}?`}
        description="It will be removed from your diary for this day."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!(await remove.run(memberId, entry.id)).ok) throw new Error('Not deleted')
          onClose()
        }}
      />
    </>
  )
}

function WaterCard({ data, memberId }: { data: NutritionDay; memberId: string }) {
  const { glassMillilitres } = useMemberPreferences()
  const add = useAction(addWater)
  const remove = useAction(deleteWater)
  const goal = data.targets.waterMillilitres
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-1.5">
            <Droplet className="size-4 text-chart-2" aria-hidden="true" /> Water
          </span>
        }
        description={`${formatLitres(data.water.total)} of ${formatLitres(goal)}`}
        action={
          <ButtonLink to="/member/water" variant="ghost" size="sm">
            Details
          </ButtonLink>
        }
      />
      <CardContent className="space-y-3 pt-3">
        <ProgressBar value={data.water.total} max={goal} label="Water today" colorClass="bg-chart-2" />
        {!data.isFuture && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="h-10" disabled={add.isBusy} onClick={() => add.run(memberId, data.date, glassMillilitres)}>
              <Plus aria-hidden="true" /> {glassMillilitres} ml
            </Button>
            <Button size="sm" variant="secondary" className="h-10" disabled={add.isBusy} onClick={() => add.run(memberId, data.date, 500)}>
              <Plus aria-hidden="true" /> 500 ml
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-10"
              disabled={remove.isBusy || !data.water.entries.length}
              onClick={() => remove.run(memberId, data.water.entries[data.water.entries.length - 1].id)}
            >
              Undo last
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}


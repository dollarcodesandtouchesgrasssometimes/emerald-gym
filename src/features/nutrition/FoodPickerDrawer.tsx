import { ChevronLeft, Minus, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AsyncView, Button, Drawer, EmptyState, Select, Skeleton, Switch, Tabs } from '@/components/ui'
import { dietLabels, fitsDiet, foodCategoryLabels, MEAL_TYPES, mealLabels, scaleFood } from '@/domain/nutrition'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'
import { deleteCustomFood, deleteSavedMeal, getFoodPicker, type FoodPicker } from '@/services/nutrition'
import type { Food, FoodPortion, MealType, SavedMeal } from '@/types/fitness'
import { CustomFoodDialog } from './CustomFoodDialog'
import { IllustrativeNote } from './IllustrativeNote'
import { kcal } from './labels'
import { MacroLine } from './MacroSummary'

type View = 'all' | 'recent' | 'meals' | 'mine'

export interface FoodPickerDrawerProps {
  open: boolean
  onClose: () => void
  memberId: string
  title: string
  meal: MealType
  /** Shows a meal selector when given. */
  onMealChange?: (meal: MealType) => void
  confirmLabel: string
  /** Called for one food. Return true when it was added (the drawer stays open for more). */
  onPickFood: (portion: FoodPortion, meal: MealType) => Promise<boolean>
  /** Called for a saved meal or template. Omit to hide the saved meals tab. */
  onPickSavedMeal?: (meal: SavedMeal, servingsFactor: number, mealType: MealType) => Promise<boolean>
}

/** Search the food database, recent foods, saved meals and custom foods, then choose a quantity. */
export function FoodPickerDrawer(props: FoodPickerDrawerProps) {
  const { open, onClose, memberId, title } = props
  const picker = useAsync(() => (open ? getFoodPicker(memberId) : Promise.resolve(null)), [memberId, open])
  return (
    <Drawer open={open} onClose={onClose} title={title} width="lg">
      <AsyncView state={picker} loading={<Skeleton className="h-96" />}>
        {(data) => (data ? <PickerBody {...props} data={data} /> : null)}
      </AsyncView>
    </Drawer>
  )
}

function PickerBody({ data, memberId, meal, onMealChange, confirmLabel, onPickFood, onPickSavedMeal }: FoodPickerDrawerProps & { data: FoodPicker }) {
  const [view, setView] = useState<View>(data.recentFoodIds.length ? 'recent' : 'all')
  const [query, setQuery] = useState('')
  const [dietOnly, setDietOnly] = useState(data.diet !== 'any')
  const [category, setCategory] = useState<Food['category'] | 'all'>('all')
  const [selected, setSelected] = useState<{ kind: 'food'; food: Food } | { kind: 'meal'; meal: FoodPicker['savedMeals'][number] } | null>(null)
  const [creating, setCreating] = useState(false)
  const foodsById = useMemo(() => new Map(data.foods.map((food) => [food.id, food])), [data.foods])
  const removeFood = useAction(deleteCustomFood, { success: 'Food deleted.' })
  const removeMeal = useAction(deleteSavedMeal, { success: 'Saved meal deleted.' })

  const needle = query.trim().toLowerCase()
  const matches = (food: Food) => (!needle || food.name.toLowerCase().includes(needle)) && (!dietOnly || fitsDiet(food, data.diet)) && (category === 'all' || food.category === category)
  const foods =
    view === 'recent'
      ? data.recentFoodIds.flatMap((id) => (foodsById.get(id) ? [foodsById.get(id)!] : [])).filter(matches)
      : view === 'mine'
        ? data.foods.filter((food) => food.createdByMemberId !== null).filter(matches)
        : data.foods.filter(matches)
  const meals = data.savedMeals.filter((item) => !needle || item.name.toLowerCase().includes(needle))

  if (selected?.kind === 'food') {
    return <QuantityPanel food={selected.food} meal={meal} onMealChange={onMealChange} confirmLabel={confirmLabel} onBack={() => setSelected(null)} onConfirm={async (servings, mealType) => (await onPickFood({ foodId: selected.food.id, servings }, mealType)) && setSelected(null)} />
  }
  if (selected?.kind === 'meal' && onPickSavedMeal) {
    return <SavedMealPanel meal={selected.meal} foodsById={foodsById} mealType={meal} onMealChange={onMealChange} confirmLabel={confirmLabel} onBack={() => setSelected(null)} onConfirm={async (factor, mealType) => (await onPickSavedMeal(selected.meal, factor, mealType)) && setSelected(null)} />
  }

  return (
    <div className="space-y-4">
      <label className="relative block">
        <span className="sr-only">Search foods</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            if (event.target.value && view === 'recent') setView('all')
          }}
          placeholder="Search dal, eggs, oats…"
          className="h-11 w-full rounded-xl border bg-background pr-3 pl-9 text-sm"
          autoComplete="off"
        />
      </label>
      <Tabs
        id="food-picker"
        label="Food lists"
        value={view}
        onChange={setView}
        items={[
          { value: 'recent', label: 'Recent', count: data.recentFoodIds.length },
          { value: 'all', label: 'All foods' },
          ...(onPickSavedMeal ? [{ value: 'meals' as const, label: 'Meals', count: data.savedMeals.length }] : []),
          { value: 'mine', label: 'My foods' },
        ]}
      />
      <div role="tabpanel" id="food-picker-panel" aria-labelledby={`food-picker-${view}`} className="space-y-3">
        {view === 'all' && (
          <Select label="Category" hideLabel value={category} onChange={(event) => setCategory(event.target.value as typeof category)} options={[{ value: 'all', label: 'All categories' }, ...Object.entries(foodCategoryLabels).map(([value, label]) => ({ value, label }))]} />
        )}
        {view !== 'meals' && data.diet !== 'any' && <Switch checked={dietOnly} onChange={setDietOnly} label={`Only ${dietLabels[data.diet].toLowerCase()} foods`} />}
        {view === 'mine' && (
          <Button variant="secondary" className="w-full" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" /> Create a food
          </Button>
        )}
        {view === 'meals' ? (
          meals.length === 0 ? (
            <EmptyState icon={UtensilsCrossed} title="No saved meals" description="Save a meal from your diary to reuse it." className="py-8" />
          ) : (
            <ul className="divide-y rounded-xl border">
              {meals.map((item) => (
                <li key={item.id} className="flex items-center gap-2 pr-2">
                  <button type="button" className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/50" onClick={() => setSelected({ kind: 'meal', meal: item })}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {item.isStarter ? 'Gym template' : 'My meal'} · {item.items.length} {item.items.length === 1 ? 'food' : 'foods'}
                        {item.meal ? ` · ${mealLabels[item.meal]}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{kcal(item.totals.calories)}</span>
                  </button>
                  {!item.isStarter && (
                    <Button variant="ghost" size="icon" aria-label={`Delete ${item.name}`} disabled={removeMeal.isBusy} onClick={() => removeMeal.run(memberId, item.id)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : foods.length === 0 ? (
          <EmptyState
            icon={Search}
            title={view === 'mine' ? 'No foods of your own yet' : view === 'recent' ? 'Nothing logged yet' : 'No foods found'}
            description={view === 'all' ? 'Try another word, or create your own food under My foods.' : undefined}
            className="py-8"
          />
        ) : (
          <ul className="divide-y rounded-xl border">
            {foods.map((food) => (
              <li key={food.id} className="flex items-center gap-2 pr-2">
                <button type="button" className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/50" onClick={() => setSelected({ kind: 'food', food })}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{food.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {food.servingSize} · <MacroLine macros={food} />
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{kcal(food.calories)}</span>
                </button>
                {food.createdByMemberId && (
                  <Button variant="ghost" size="icon" aria-label={`Delete ${food.name}`} disabled={removeFood.isBusy} onClick={() => removeFood.run(memberId, food.id)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <IllustrativeNote />
      <CustomFoodDialog open={creating} onClose={() => setCreating(false)} memberId={memberId} onCreated={(food) => setSelected({ kind: 'food', food })} />
    </div>
  )
}

function MealSelect({ meal, onMealChange }: { meal: MealType; onMealChange?: (meal: MealType) => void }) {
  if (!onMealChange) return null
  return <Select label="Meal" value={meal} onChange={(event) => onMealChange(event.target.value as MealType)} options={MEAL_TYPES.map((value) => ({ value, label: mealLabels[value] }))} />
}

const STEP = 0.25

function QuantityPanel({ food, meal, onMealChange, confirmLabel, onBack, onConfirm }: { food: Food; meal: MealType; onMealChange?: (meal: MealType) => void; confirmLabel: string; onBack: () => void; onConfirm: (servings: number, meal: MealType) => Promise<unknown> }) {
  const [mode, setMode] = useState<'servings' | 'grams'>('servings')
  const [servingsText, setServingsText] = useState('1')
  const [gramsText, setGramsText] = useState(food.servingGrams ? String(food.servingGrams) : '')
  const [busy, setBusy] = useState(false)
  const servings = mode === 'grams' && food.servingGrams ? Number(gramsText) / food.servingGrams : Number(servingsText)
  const isValid = Number.isFinite(servings) && servings > 0 && servings <= 20
  const macros = scaleFood(food, isValid ? servings : 0)
  const bump = (delta: number) => setServingsText(String(Math.max(STEP, Math.round(((Number(servingsText) || 0) + delta) / STEP) * STEP)))

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ChevronLeft aria-hidden="true" /> Back to foods
      </Button>
      <div>
        <h3 className="text-xl font-bold">{food.name}</h3>
        <p className="text-sm text-muted-foreground">
          1 serving = {food.servingSize}
          {food.createdByMemberId ? ' · your food' : ''}
        </p>
      </div>
      {food.servingGrams && (
        <div className="grid grid-cols-2 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Enter quantity as">
          {(['servings', 'grams'] as const).map((value) => (
            <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)} className={cn('min-h-10 rounded-lg text-sm font-semibold', mode === value ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
              {value === 'servings' ? 'Servings' : 'Grams'}
            </button>
          ))}
        </div>
      )}
      {mode === 'servings' ? (
        <div className="flex items-end gap-2">
          <Button variant="secondary" size="icon" className="size-12" aria-label="Less" onClick={() => bump(-STEP)}>
            <Minus aria-hidden="true" />
          </Button>
          <label className="flex-1">
            <span className="mb-1.5 block text-sm font-medium">Servings</span>
            <input type="number" inputMode="decimal" min={STEP} step={STEP} value={servingsText} onChange={(event) => setServingsText(event.target.value)} aria-invalid={!isValid || undefined} className="h-12 w-full rounded-xl border bg-background text-center text-lg font-bold tabular-nums" />
          </label>
          <Button variant="secondary" size="icon" className="size-12" aria-label="More" onClick={() => bump(STEP)}>
            <Plus aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Grams</span>
          <input type="number" inputMode="decimal" min={1} value={gramsText} onChange={(event) => setGramsText(event.target.value)} aria-invalid={!isValid || undefined} className="h-12 w-full rounded-xl border bg-background text-center text-lg font-bold tabular-nums" />
        </label>
      )}
      {!isValid && <p className="text-sm text-danger" role="alert">Enter a quantity between 0.1 and 20 servings.</p>}
      <div className="grid grid-cols-4 gap-2 rounded-xl bg-muted/50 p-3 text-center" aria-live="polite">
        <Stat label="kcal" value={macros.calories} />
        <Stat label="Protein" value={macros.proteinGrams} suffix="g" />
        <Stat label="Carbs" value={macros.carbsGrams} suffix="g" />
        <Stat label="Fat" value={macros.fatGrams} suffix="g" />
      </div>
      <MealSelect meal={meal} onMealChange={onMealChange} />
      <Button
        size="lg"
        className="w-full"
        disabled={!isValid || busy}
        onClick={async () => {
          setBusy(true)
          try {
            await onConfirm(Math.round(servings * 100) / 100, meal)
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? 'Adding…' : confirmLabel}
      </Button>
      <IllustrativeNote />
    </div>
  )
}

function Stat({ label, value, suffix = '' }: { label: string; value: number; suffix?: string }) {
  return (
    <div>
      <p className="text-lg font-bold tabular-nums">
        {formatNumber(Math.round(value))}
        {suffix && <span className="text-xs font-medium"> {suffix}</span>}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function SavedMealPanel({ meal, foodsById, mealType, onMealChange, confirmLabel, onBack, onConfirm }: { meal: FoodPicker['savedMeals'][number]; foodsById: Map<string, Food>; mealType: MealType; onMealChange?: (meal: MealType) => void; confirmLabel: string; onBack: () => void; onConfirm: (factor: number, meal: MealType) => Promise<unknown> }) {
  const [factor, setFactor] = useState(1)
  const [busy, setBusy] = useState(false)
  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ChevronLeft aria-hidden="true" /> Back
      </Button>
      <div>
        <h3 className="text-xl font-bold">{meal.name}</h3>
        <p className="text-sm text-muted-foreground">
          {kcal(meal.totals.calories * factor)} · <MacroLine macros={{ proteinGrams: meal.totals.proteinGrams * factor, carbsGrams: meal.totals.carbsGrams * factor, fatGrams: meal.totals.fatGrams * factor }} />
        </p>
      </div>
      <ul className="divide-y rounded-xl border text-sm">
        {meal.items.map((item, index) => {
          const food = foodsById.get(item.foodId)
          return (
            <li key={`${item.foodId}-${index}`} className="flex justify-between gap-3 px-3 py-2">
              <span>{food?.name ?? 'Unavailable food'}</span>
              <span className="text-muted-foreground tabular-nums">{formatNumber(item.servings * factor, { maximumFractionDigits: 2 })} serving</span>
            </li>
          )
        })}
      </ul>
      <Select label="Portion" value={String(factor)} onChange={(event) => setFactor(Number(event.target.value))} options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => ({ value: String(value), label: value === 1 ? 'As saved' : `${value} ×` }))} />
      <MealSelect meal={mealType} onMealChange={onMealChange} />
      <Button
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await onConfirm(factor, mealType)
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? 'Adding…' : confirmLabel}
      </Button>
    </div>
  )
}

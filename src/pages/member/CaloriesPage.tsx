import { Calculator, Info } from 'lucide-react'
import { useState } from 'react'
import { AsyncView, BarChart, Button, Card, CardContent, CardHeader, Input, Notice, Select, Skeleton } from '@/components/ui'
import { activityLevels, calorieGoals, dietLabels, estimateEnergy, type BmrSex, type CalorieGoal } from '@/domain/nutrition'
import { useCurrentMemberId } from '@/features/demo-portal'
import { DateStepper, MemberPageHeader } from '@/features/member-app'
import { grams, kcal, TargetsCard } from '@/features/nutrition'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import { formatDate, formatDatePart, formatNumber } from '@/lib/format'
import { formatLitres, fromDisplayLength, fromDisplayWeight, round1, toDisplayLength, toDisplayWeight } from '@/lib/units'
import { getNutritionSettings, getNutritionWeek, saveNutritionTargets, updateFitnessProfile, type NutritionSettings, type NutritionWeek } from '@/services/nutrition'
import { updateMemberPreferences, useMemberPreferences } from '@/store/member-preferences'
import type { ActivityLevel, DietType } from '@/types/fitness'

/** Weekly calorie summary, the member's own targets, and an estimate calculator. */
export function CaloriesPage() {
  const memberId = useCurrentMemberId()
  const [endDate, setEndDate] = useState(today())
  const week = useAsync(() => getNutritionWeek(memberId, endDate), [memberId, endDate])
  const settings = useAsync(() => getNutritionSettings(memberId), [memberId])

  return (
    <>
      <MemberPageHeader title="Calories & targets" back={{ to: "/member/nutrition", label: "Nutrition" }} />
      <div className="space-y-5">
        <DateStepper
          label={`${formatDate(addDays(endDate, -6), 'short')} – ${formatDate(endDate, 'short')}`}
          sublabel={endDate === today() ? 'Last 7 days' : undefined}
          onPrevious={() => setEndDate(addDays(endDate, -7))}
          onNext={() => setEndDate(addDays(endDate, 7) > today() ? today() : addDays(endDate, 7))}
          previousLabel="Previous 7 days"
          nextLabel="Next 7 days"
          canGoNext={endDate < today()}
        />
        <AsyncView state={week} loading={<Skeleton className="h-72 rounded-2xl" />}>
          {(data) => <WeekSummary week={data} />}
        </AsyncView>
        <AsyncView state={settings} loading={<Skeleton className="h-96 rounded-2xl" />}>
          {(data) => (
            <div className="grid items-start gap-5 @3xl:grid-cols-2">
              <TargetsCard key={`${data.targets.calories}-${data.targets.source}-${data.targets.waterMillilitres}`} settings={data} memberId={memberId} />
              <EnergyCalculator settings={data} memberId={memberId} />
            </div>
          )}
        </AsyncView>
      </div>
    </>
  )
}

function WeekSummary({ week }: { week: NutritionWeek }) {
  const { average, targets } = week
  return (
    <Card>
      <CardHeader title="Weekly summary" description={average.loggedDays ? `Averages over the ${average.loggedDays} ${average.loggedDays === 1 ? 'day' : 'days'} with food logged` : 'No food logged in these 7 days'} />
      <CardContent className="space-y-5 pt-4">
        <dl className="grid grid-cols-2 gap-3 @lg:grid-cols-4">
          <Average label="Calories" value={kcal(average.calories)} target={kcal(targets.calories)} />
          <Average label="Protein" value={grams(average.proteinGrams)} target={grams(targets.proteinGrams)} />
          <Average label="Carbs" value={grams(average.carbsGrams)} target={grams(targets.carbsGrams)} />
          <Average label="Water" value={formatLitres(average.water)} target={formatLitres(targets.waterMillilitres)} />
        </dl>
        <BarChart
          data={week.days.map((day) => ({ label: formatDatePart(day.date, 'weekday'), values: { calories: Math.round(day.totals.calories) } }))}
          series={[{ key: 'calories', label: 'Calories', colorClass: 'bg-chart-3' }]}
          formatValue={(value) => `${formatNumber(value)} kcal`}
          summary={`Calories per day, ${formatDate(week.days[0].date, 'short')} to ${formatDate(week.days[6].date, 'short')}. Target ${formatNumber(targets.calories)} kcal.`}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Daily totals</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-1.5 font-medium">Day</th>
                <th scope="col" className="py-1.5 text-right font-medium">kcal</th>
                <th scope="col" className="py-1.5 text-right font-medium">Protein</th>
                <th scope="col" className="py-1.5 text-right font-medium">Carbs</th>
                <th scope="col" className="py-1.5 text-right font-medium">Fat</th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {week.days.map((day) => (
                <tr key={day.date}>
                  <th scope="row" className="py-2 text-left font-medium">{formatDate(day.date, 'short')}</th>
                  <td className="py-2 text-right">{day.entryCount ? formatNumber(Math.round(day.totals.calories)) : '—'}</td>
                  <td className="py-2 text-right">{day.entryCount ? grams(day.totals.proteinGrams) : '—'}</td>
                  <td className="py-2 text-right">{day.entryCount ? grams(day.totals.carbsGrams) : '—'}</td>
                  <td className="py-2 text-right">{day.entryCount ? grams(day.totals.fatGrams) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}

function Average({ label, value, target }: { label: string; value: string; target: string }) {
  return (
    <div className="rounded-xl bg-muted/50 p-3">
      <dt className="text-xs text-muted-foreground">{label} / day</dt>
      <dd className="text-lg font-bold tabular-nums">{value}</dd>
      <dd className="text-xs text-muted-foreground">Target {target}</dd>
    </div>
  )
}

function bmrSex(gender: NutritionSettings['body']['gender']): BmrSex {
  return gender === 'male' || gender === 'female' ? gender : 'unspecified'
}

function EnergyCalculator({ settings, memberId }: { settings: NutritionSettings; memberId: string }) {
  const { weightUnit, lengthUnit } = useMemberPreferences()
  const { body, profile } = settings
  const [sex, setSex] = useState<BmrSex>(bmrSex(body.gender))
  const [age, setAge] = useState(String(body.ageYears))
  const [weight, setWeight] = useState(body.latestWeightKg ? String(round1(toDisplayWeight(body.latestWeightKg, weightUnit))) : '')
  const [height, setHeight] = useState(profile.heightCm ? String(round1(toDisplayLength(profile.heightCm, lengthUnit))) : '')
  const [activity, setActivity] = useState<ActivityLevel>(profile.activityLevel)
  const [goal, setGoal] = useState<CalorieGoal>('maintain')
  const [diet, setDiet] = useState<DietType | 'any'>(profile.diet)
  const saveTargets = useAction(saveNutritionTargets, { success: 'Estimate saved as your targets. You can change them any time.' })
  const saveProfile = useAction(updateFitnessProfile)

  const weightKg = fromDisplayWeight(Number(weight), weightUnit)
  const heightCm = fromDisplayLength(Number(height), lengthUnit)
  const ageYears = Number(age)
  const valid = weightKg >= 30 && weightKg <= 250 && heightCm >= 120 && heightCm <= 230 && ageYears >= 16 && ageYears <= 90
  const estimate = valid ? estimateEnergy({ weightKg, heightCm, ageYears, sex, activity, goal }) : null

  const apply = async () => {
    if (!estimate) return
    const profileSaved = await saveProfile.run(memberId, { heightCm: Math.round(heightCm), activityLevel: activity, diet })
    if (!profileSaved.ok) return
    await saveTargets.run(memberId, { calories: estimate.suggested, ...estimate.macros, waterMillilitres: settings.targets.waterMillilitres, source: 'calculator' })
  }

  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-1.5"><Calculator className="size-4" aria-hidden="true" /> Estimate my needs</span>} description="Mifflin–St Jeor equation × activity factor" />
      <CardContent className="space-y-4 pt-4">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Equation for" value={sex} onChange={(event) => setSex(event.target.value as BmrSex)} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'unspecified', label: 'Average of both' }]} />
          <Input label="Age" type="number" inputMode="numeric" value={age} onChange={(event) => setAge(event.target.value)} />
          <Input label={`Weight (${weightUnit})`} type="number" inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} />
          <Input label={`Height (${lengthUnit})`} type="number" inputMode="decimal" value={height} onChange={(event) => setHeight(event.target.value)} />
          <div className="col-span-2">
            <Select label="Activity" value={activity} onChange={(event) => setActivity(event.target.value as ActivityLevel)} options={Object.entries(activityLevels).map(([value, item]) => ({ value, label: `${item.label} — ${item.description} (× ${item.factor})` }))} />
          </div>
          <Select label="Goal" value={goal} onChange={(event) => setGoal(event.target.value as CalorieGoal)} options={Object.entries(calorieGoals).map(([value, item]) => ({ value, label: item.label }))} />
          <Select label="Diet" value={diet} onChange={(event) => setDiet(event.target.value as DietType | 'any')} options={Object.entries(dietLabels).map(([value, label]) => ({ value, label }))} />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="text-muted-foreground">Units:</span>
          <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => updateMemberPreferences({ weightUnit: weightUnit === 'kg' ? 'lb' : 'kg' })}>
            use {weightUnit === 'kg' ? 'lb' : 'kg'}
          </button>
          <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => updateMemberPreferences({ lengthUnit: lengthUnit === 'cm' ? 'in' : 'cm' })}>
            use {lengthUnit === 'cm' ? 'inches' : 'cm'}
          </button>
        </div>
        {!estimate ? (
          <p className="text-sm text-muted-foreground" role="status">Enter an age of 16–90, a weight and a height to see an estimate.</p>
        ) : (
          <div className="space-y-3" aria-live="polite">
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Figure label="BMR" value={estimate.bmr} hint="at rest" />
              <Figure label="TDEE" value={estimate.tdee} hint="maintenance" />
              <Figure label="Suggested" value={estimate.suggested} hint={calorieGoals[goal].description.toLowerCase()} highlight />
            </dl>
            <p className="text-sm text-muted-foreground">
              Macros: {grams(estimate.macros.proteinGrams)} protein (1.6 g per kg), {grams(estimate.macros.fatGrams)} fat (about 27% of calories), {grams(estimate.macros.carbsGrams)} carbohydrate.
            </p>
            {estimate.isFloored && <Notice tone="warning" title="Raised to a safe minimum">The calculation came out lower, so the suggestion was raised to {kcal(estimate.suggested)}. Lower targets should be supervised by a professional.</Notice>}
            <Button className="w-full" disabled={saveTargets.isBusy || saveProfile.isBusy} onClick={apply}>
              Use this estimate as my targets
            </Button>
          </div>
        )}
        <p className="flex gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          This is an estimate, not medical advice. Equations can be off by 10% or more for an individual. Adjust based on how your weight changes over a few weeks, and speak to a doctor or dietitian if you have a health condition, are pregnant, or are under 18.
        </p>
      </CardContent>
    </Card>
  )
}

function Figure({ label, value, hint, highlight = false }: { label: string; value: number; hint: string; highlight?: boolean }) {
  return (
    <div className={highlight ? 'rounded-xl bg-primary/10 p-2' : 'rounded-xl bg-muted/50 p-2'}>
      <dt className="text-xs font-semibold">{label}</dt>
      <dd className="text-lg font-display font-bold tabular-nums">{formatNumber(value)}</dd>
      <dd className="text-[11px] leading-tight text-muted-foreground">kcal · {hint}</dd>
    </div>
  )
}

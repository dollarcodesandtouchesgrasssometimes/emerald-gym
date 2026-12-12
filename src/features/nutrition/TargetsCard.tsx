import { UserRoundCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card, CardContent, CardHeader, Input } from '@/components/ui'
import { useAction } from '@/hooks/useAction'
import { formatNumber } from '@/lib/format'
import { saveNutritionTargets, useTrainerTargets, type NutritionSettings } from '@/services/nutrition'
import type { NutritionTargets } from '@/types/fitness'
import { grams, kcal } from './labels'

const sourceLabels: Record<NutritionTargets['source'], string> = { member: 'Set by you', trainer: 'From your trainer’s plan', calculator: 'From the estimate calculator' }

/** The member's own daily calorie, macro and water targets (used by the food diary). */
export function TargetsCard({ settings, memberId }: { settings: NutritionSettings; memberId: string }) {
  const { targets, trainerPlan } = settings
  const [form, setForm] = useState({ calories: String(targets.calories), proteinGrams: String(targets.proteinGrams), carbsGrams: String(targets.carbsGrams), fatGrams: String(targets.fatGrams), waterMillilitres: String(targets.waterMillilitres) })
  const save = useAction(saveNutritionTargets, { success: 'Targets saved.' })
  const fromTrainer = useAction(useTrainerTargets, { success: 'Trainer targets applied.' })
  const errors = save.fieldErrors
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const macroKcal = Number(form.proteinGrams) * 4 + Number(form.carbsGrams) * 4 + Number(form.fatGrams) * 9

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void save.run(memberId, { calories: Number(form.calories), proteinGrams: Number(form.proteinGrams), carbsGrams: Number(form.carbsGrams), fatGrams: Number(form.fatGrams), waterMillilitres: Number(form.waterMillilitres), source: 'member' })
  }

  return (
    <Card id="targets">
      <CardHeader title="My daily targets" description={targets.isDefault ? 'Not set yet. These are general starting values.' : sourceLabels[targets.source]} />
      <CardContent className="space-y-4 pt-4">
        {trainerPlan && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
            <p className="flex items-center gap-1.5 font-semibold">
              <UserRoundCheck className="size-4 text-primary" aria-hidden="true" /> {trainerPlan.name}
            </p>
            <p className="mt-1 text-muted-foreground">
              {trainerPlan.trainerName ? `From ${trainerPlan.trainerName}: ` : ''}
              {kcal(trainerPlan.calories)} · {grams(trainerPlan.proteinGrams)} protein · {grams(trainerPlan.carbsGrams)} carbs · {grams(trainerPlan.fatGrams)} fat
            </p>
            {trainerPlan.description && <p className="mt-1 text-muted-foreground">{trainerPlan.description}</p>}
            <Button size="sm" variant="secondary" className="mt-2" disabled={fromTrainer.isBusy} onClick={() => fromTrainer.run(memberId)}>
              Use these targets
            </Button>
          </div>
        )}
        <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input label="Calories (kcal)" type="number" inputMode="numeric" value={form.calories} onChange={(event) => set({ calories: event.target.value })} error={errors.calories} hint={`Macros below add up to about ${formatNumber(Math.round(macroKcal))} kcal.`} />
          </div>
          <Input label="Protein (g)" type="number" inputMode="numeric" value={form.proteinGrams} onChange={(event) => set({ proteinGrams: event.target.value })} error={errors.proteinGrams} />
          <Input label="Carbohydrate (g)" type="number" inputMode="numeric" value={form.carbsGrams} onChange={(event) => set({ carbsGrams: event.target.value })} error={errors.carbsGrams} />
          <Input label="Fat (g)" type="number" inputMode="numeric" value={form.fatGrams} onChange={(event) => set({ fatGrams: event.target.value })} error={errors.fatGrams} />
          <Input label="Water (ml)" type="number" inputMode="numeric" step={250} value={form.waterMillilitres} onChange={(event) => set({ waterMillilitres: event.target.value })} error={errors.waterMillilitres} />
          <div className="sm:col-span-2">
            <Button type="submit" className="w-full sm:w-auto" disabled={save.isBusy}>
              {save.isBusy ? 'Saving…' : 'Save targets'}
            </Button>
          </div>
        </form>
        <p className="text-xs text-muted-foreground">Targets are your own choice. Targets under 1,200 kcal are not accepted here: if you need one, work with a doctor or registered dietitian.</p>
      </CardContent>
    </Card>
  )
}

import { useState, type FormEvent } from 'react'
import { Button, Dialog, Input, Select } from '@/components/ui'
import { dietLabels } from '@/domain/nutrition'
import { useAction } from '@/hooks/useAction'
import { createCustomFood, type CustomFoodInput } from '@/services/nutrition'
import type { Food } from '@/types/fitness'

const empty = { name: '', servingSize: '', servingGrams: '', calories: '', proteinGrams: '', carbsGrams: '', fatGrams: '', diet: 'vegetarian' as Food['diet'] }

/** Form for a member's own food. Values come from the packet or the member's own estimate. */
export function CustomFoodDialog({ open, onClose, memberId, onCreated }: { open: boolean; onClose: () => void; memberId: string; onCreated?: (food: Food) => void }) {
  const [form, setForm] = useState(empty)
  const create = useAction(createCustomFood, { success: (food) => `${food.name} added to your foods.` })
  const errors = create.fieldErrors
  const set = (patch: Partial<typeof empty>) => setForm((current) => ({ ...current, ...patch }))
  const number = (value: string) => (value.trim() === '' ? Number.NaN : Number(value))

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const input: CustomFoodInput = {
      name: form.name,
      servingSize: form.servingSize,
      servingGrams: form.servingGrams.trim() === '' ? null : Number(form.servingGrams),
      calories: number(form.calories),
      proteinGrams: number(form.proteinGrams || '0'),
      carbsGrams: number(form.carbsGrams || '0'),
      fatGrams: number(form.fatGrams || '0'),
      diet: form.diet,
    }
    const result = await create.run(memberId, input)
    if (result.ok) {
      setForm(empty)
      onCreated?.(result.value)
      onClose()
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Create a food" description="Use the values on the packet, or your best estimate. Only you can see your foods." size="lg">
      <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input label="Name" required value={form.name} onChange={(event) => set({ name: event.target.value })} error={errors.name} />
        </div>
        <Input label="One serving is" required placeholder="e.g. 1 bowl" value={form.servingSize} onChange={(event) => set({ servingSize: event.target.value })} error={errors.servingSize} />
        <Input label="Serving weight (g)" type="number" inputMode="decimal" min={1} hint="Optional. Lets you log by grams." value={form.servingGrams} onChange={(event) => set({ servingGrams: event.target.value })} error={errors.servingGrams} />
        <Input label="Calories (kcal)" type="number" inputMode="decimal" min={0} required value={form.calories} onChange={(event) => set({ calories: event.target.value })} error={errors.calories} />
        <Select label="Diet" value={form.diet} onChange={(event) => set({ diet: event.target.value as Food['diet'] })} options={(['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian'] as const).map((value) => ({ value, label: dietLabels[value] }))} />
        <Input label="Protein (g)" type="number" inputMode="decimal" min={0} value={form.proteinGrams} onChange={(event) => set({ proteinGrams: event.target.value })} error={errors.proteinGrams} />
        <Input label="Carbohydrate (g)" type="number" inputMode="decimal" min={0} value={form.carbsGrams} onChange={(event) => set({ carbsGrams: event.target.value })} error={errors.carbsGrams} />
        <Input label="Fat (g)" type="number" inputMode="decimal" min={0} value={form.fatGrams} onChange={(event) => set({ fatGrams: event.target.value })} error={errors.fatGrams} />
        <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={create.isBusy}>
            {create.isBusy ? 'Saving…' : 'Create food'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

import { Droplet, Minus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { AsyncView, BarChart, Button, Card, CardContent, CardHeader, Input, ProgressRing, Select, Skeleton } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { DateStepper, MemberPageHeader } from '@/features/member-app'
import { dayLabel } from '@/features/nutrition'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import { formatDatePart, formatNumber } from '@/lib/format'
import { formatLitres } from '@/lib/units'
import { addWater, deleteWater, getNutritionDay, getNutritionWeek, updateWaterGoal } from '@/services/nutrition'
import { updateMemberPreferences, useMemberPreferences, type MemberPreferences } from '@/store/member-preferences'

/** Water log for a day, quick-add buttons, a configurable goal and the last 7 days. */
export function WaterPage() {
  const memberId = useCurrentMemberId()
  const [date, setDate] = useState(today())
  const day = useAsync(() => getNutritionDay(memberId, date), [memberId, date])
  const week = useAsync(() => getNutritionWeek(memberId, today()), [memberId])
  const { glassMillilitres } = useMemberPreferences()
  const add = useAction(addWater)
  const remove = useAction(deleteWater, { success: 'Entry removed.' })
  const [custom, setCustom] = useState('')

  return (
    <>
      <MemberPageHeader title="Water" back={{ to: "/member/nutrition", label: "Nutrition" }} />
      <div className="space-y-5">
        <DateStepper label={dayLabel(date)} onPrevious={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} previousLabel="Previous day" nextLabel="Next day" canGoNext={date < today()} />
        <AsyncView state={day} loading={<Skeleton className="h-80 rounded-2xl" />}>
          {(data) => (
            <div className="grid items-start gap-5 @2xl:grid-cols-2">
              <Card className="flex flex-col items-center gap-5 p-6">
                <ProgressRing value={data.water.total} max={data.targets.waterMillilitres} label="Water today" colorClass="text-chart-2" size={168}>
                  <Droplet className="mx-auto size-6 text-chart-2" aria-hidden="true" />
                  <span className="block text-3xl font-display font-bold tabular-nums">{formatLitres(data.water.total)}</span>
                  <span className="text-xs text-muted-foreground">of {formatLitres(data.targets.waterMillilitres)}</span>
                </ProgressRing>
                <div className="grid w-full grid-cols-3 gap-2">
                  {[glassMillilitres, 500, 750].map((amount, index) => (
                    <Button key={`${amount}-${index}`} variant={index === 0 ? 'primary' : 'secondary'} className="h-14 flex-col gap-0" disabled={add.isBusy} onClick={() => add.run(memberId, date, amount)}>
                      <span className="flex items-center gap-1 font-bold">
                        <Plus className="size-4" aria-hidden="true" /> {amount} ml
                      </span>
                      <span className="text-xs font-normal opacity-80">{index === 0 ? 'Glass' : index === 1 ? 'Bottle' : 'Large bottle'}</span>
                    </Button>
                  ))}
                </div>
                <form
                  className="flex w-full items-end gap-2"
                  onSubmit={async (event) => {
                    event.preventDefault()
                    if ((await add.run(memberId, date, Number(custom))).ok) setCustom('')
                  }}
                >
                  <div className="flex-1">
                    <Input label="Other amount (ml)" type="number" inputMode="numeric" min={1} max={2000} value={custom} onChange={(event) => setCustom(event.target.value)} />
                  </div>
                  <Button type="submit" variant="secondary" disabled={!custom || add.isBusy}>
                    Add
                  </Button>
                </form>
              </Card>
              <div className="space-y-5">
                <Card>
                  <CardHeader title="Entries" description={data.water.entries.length ? `${data.water.entries.length} logged` : 'Nothing logged yet'} />
                  {data.water.entries.length > 0 && (
                    <ul className="divide-y px-2 pb-2">
                      {[...data.water.entries].reverse().map((entry) => (
                        <li key={entry.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                          <span className="tabular-nums">{formatNumber(entry.millilitres)} ml</span>
                          <Button variant="ghost" size="icon" aria-label={`Remove ${entry.millilitres} ml`} disabled={remove.isBusy} onClick={() => remove.run(memberId, entry.id)}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <WaterSettings key={data.targets.waterMillilitres} memberId={memberId} goal={data.targets.waterMillilitres} />
              </div>
            </div>
          )}
        </AsyncView>
        <AsyncView state={week} loading={<Skeleton className="h-56 rounded-2xl" />}>
          {(data) => (
            <Card>
              <CardHeader title="Last 7 days" description={`Average ${formatLitres(data.average.water)} a day`} />
              <CardContent className="pt-4">
                <BarChart
                  data={data.days.map((item) => ({ label: formatDatePart(item.date, 'weekday'), values: { water: item.water } }))}
                  series={[{ key: 'water', label: 'Water', colorClass: 'bg-chart-2' }]}
                  formatValue={(value) => formatLitres(value)}
                  summary={`Water per day for the last 7 days. Goal ${formatLitres(data.targets.waterMillilitres)}.`}
                />
              </CardContent>
            </Card>
          )}
        </AsyncView>
      </div>
    </>
  )
}

function WaterSettings({ memberId, goal }: { memberId: string; goal: number }) {
  const { glassMillilitres } = useMemberPreferences()
  const [value, setValue] = useState(goal)
  const save = useAction(updateWaterGoal, { success: 'Water goal updated.' })
  const step = (delta: number) => setValue((current) => Math.min(6000, Math.max(1000, current + delta)))
  return (
    <Card>
      <CardHeader title="Settings" />
      <CardContent className="space-y-4 pt-3">
        <div>
          <p className="mb-1.5 text-sm font-medium" id="water-goal-label">Daily goal</p>
          <div className="flex items-center gap-2" role="group" aria-labelledby="water-goal-label">
            <Button variant="secondary" size="icon" aria-label="Lower goal by 250 ml" onClick={() => step(-250)}>
              <Minus aria-hidden="true" />
            </Button>
            <output className="min-w-20 text-center text-lg font-bold tabular-nums" aria-live="polite">{formatLitres(value)}</output>
            <Button variant="secondary" size="icon" aria-label="Raise goal by 250 ml" onClick={() => step(250)}>
              <Plus aria-hidden="true" />
            </Button>
            <Button size="sm" className="ml-auto" disabled={value === goal || save.isBusy} onClick={() => save.run(memberId, value)}>
              Save
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">Needs vary with body size, climate and training. 2–3 L is a common general range.</p>
        </div>
        <Select label="Glass size for quick add" value={String(glassMillilitres)} onChange={(event) => updateMemberPreferences({ glassMillilitres: Number(event.target.value) as MemberPreferences['glassMillilitres'] })} options={[200, 250, 300, 500].map((size) => ({ value: String(size), label: `${size} ml` }))} />
      </CardContent>
    </Card>
  )
}

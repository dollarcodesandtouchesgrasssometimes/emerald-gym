import { Button, Input } from '@/components/ui'
import { dateRangePresets, type DateRange } from '@/lib/date-ranges'
import { today } from '@/lib/clock'

interface DateRangeFilterProps {
  value: DateRange
  onChange: (range: DateRange) => void
}

/** Preset buttons plus custom from/to dates. Reports and lists share it. */
export function DateRangeFilter({ value, onChange }: DateRangeFilterProps) {
  const presets = dateRangePresets()
  const invalid = value.from > value.to
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Date range presets">
        {presets.map((preset) => {
          const isActive = preset.range.from === value.from && preset.range.to === value.to
          return (
            <Button key={preset.id} size="sm" variant={isActive ? 'primary' : 'secondary'} aria-pressed={isActive} onClick={() => onChange(preset.range)}>
              {preset.label}
            </Button>
          )
        })}
      </div>
      <div className="grid max-w-md grid-cols-2 gap-3">
        <Input label="From" type="date" max={today()} value={value.from} onChange={(event) => event.target.value && onChange({ ...value, from: event.target.value })} error={invalid ? 'Must be before the end date.' : undefined} />
        <Input label="To" type="date" max={today()} value={value.to} onChange={(event) => event.target.value && onChange({ ...value, to: event.target.value })} />
      </div>
    </div>
  )
}

import { Camera, Lock, Pencil, Plus, Ruler, Scale, Target, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AsyncView, BarChart, Button, Card, CardContent, CardHeader, ConfirmDialog, Dialog, EmptyState, Input, LineChart, Notice, ProgressBar, Select, Skeleton, Tabs, Textarea } from '@/components/ui'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { formatDate, formatNumber } from '@/lib/format'
import { formatLength, formatWeight, fromDisplayLength, fromDisplayWeight, round1, toDisplayLength, toDisplayWeight } from '@/lib/units'
import { addProgressPhoto, deleteBodyEntry, deleteProgressPhoto, getBodyProgress, MAX_PHOTO_BYTES, saveBodyEntry, type BodyProgress, type MeasurementField } from '@/services/body-progress'
import { updateFitnessProfile } from '@/services/nutrition'
import { getFitnessOverview, type FitnessOverview } from '@/services/workouts'
import { updateMemberPreferences, useMemberPreferences } from '@/store/member-preferences'
import type { BodyMeasurement, ProgressPhoto } from '@/types/fitness'

/** Stored values keep 2 decimals so lb/in entries survive the round trip through kg/cm. */
const round2 = (value: number) => Math.round(value * 100) / 100

type Kind = 'weight' | 'length' | 'percent'
const fieldInfo: Record<MeasurementField, { label: string; kind: Kind }> = {
  weightKg: { label: 'Weight', kind: 'weight' },
  bodyFatPercent: { label: 'Body fat', kind: 'percent' },
  waistCm: { label: 'Waist', kind: 'length' },
  chestCm: { label: 'Chest', kind: 'length' },
  hipsCm: { label: 'Hips', kind: 'length' },
  armCm: { label: 'Arm', kind: 'length' },
  thighCm: { label: 'Thigh', kind: 'length' },
  shouldersCm: { label: 'Shoulders', kind: 'length' },
}

const RANGES = [
  { value: '30', label: '30 days' },
  { value: '90', label: '3 months' },
  { value: '182', label: '6 months' },
  { value: 'all', label: 'All' },
] as const
type Range = (typeof RANGES)[number]['value']

function useFormatters() {
  const { weightUnit, lengthUnit } = useMemberPreferences()
  const display = (field: MeasurementField, value: number) => (fieldInfo[field].kind === 'weight' ? round1(toDisplayWeight(value, weightUnit)) : fieldInfo[field].kind === 'length' ? round1(toDisplayLength(value, lengthUnit)) : round1(value))
  const format = (field: MeasurementField, value: number) => (fieldInfo[field].kind === 'weight' ? formatWeight(value, weightUnit) : fieldInfo[field].kind === 'length' ? formatLength(value, lengthUnit) : `${formatNumber(round1(value))}%`)
  const unit = (field: MeasurementField) => (fieldInfo[field].kind === 'weight' ? weightUnit : fieldInfo[field].kind === 'length' ? lengthUnit : '%')
  const toMetric = (field: MeasurementField, value: number) => (fieldInfo[field].kind === 'weight' ? fromDisplayWeight(value, weightUnit) : fieldInfo[field].kind === 'length' ? fromDisplayLength(value, lengthUnit) : value)
  return { display, format, unit, toMetric, weightUnit, lengthUnit }
}

/** Weight, measurements, goals and private progress photos. */
export function BodyProgressPage() {
  const memberId = useCurrentMemberId()
  const progress = useAsync(() => getBodyProgress(memberId), [memberId])
  const overview = useAsync(() => getFitnessOverview(memberId), [memberId])
  const [logging, setLogging] = useState(false)
  return (
    <>
      <MemberPageHeader
        title="Body progress"
        actions={
          <Button size="sm" onClick={() => setLogging(true)}>
            <Plus aria-hidden="true" /> Log
          </Button>
        }
      />
      <div className="mb-5">
        <AsyncView state={overview} loading={<Skeleton className="h-56 rounded-2xl" />}>
          {(data) => <OverviewCard data={data} />}
        </AsyncView>
      </div>
      <AsyncView state={progress} loading={<Skeleton className="h-[30rem] rounded-2xl" />}>
        {(data) => <ProgressContent data={data} memberId={memberId} />}
      </AsyncView>
      {logging && <LogDialog memberId={memberId} onClose={() => setLogging(false)} />}
    </>
  )
}

function ProgressContent({ data, memberId }: { data: BodyProgress; memberId: string }) {
  const f = useFormatters()
  const [chosen, setField] = useState<MeasurementField>('weightKg')
  const [editingGoals, setEditingGoals] = useState(false)
  const [range, setRange] = useState<Range>('90')
  const goals: Partial<Record<MeasurementField, number | null>> = { weightKg: data.goals.goalWeightKg, bodyFatPercent: data.goals.goalBodyFatPercent, waistCm: data.goals.goalWaistCm }
  const charted = (Object.keys(fieldInfo) as MeasurementField[]).filter((key) => data.fields[key].points.length > 0)
  const field = charted.includes(chosen) ? chosen : (charted[0] ?? 'weightKg')
  const series = data.fields[field]
  const from = range === 'all' ? '' : addDays(today(), -Number(range))
  const shown = series.points.filter((point) => point.date >= from)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Units:</span>
        <UnitToggle options={['kg', 'lb']} value={f.weightUnit} onChange={(value) => updateMemberPreferences({ weightUnit: value as 'kg' | 'lb' })} label="Weight unit" />
        <UnitToggle options={['cm', 'in']} value={f.lengthUnit} onChange={(value) => updateMemberPreferences({ lengthUnit: value as 'cm' | 'in' })} label="Length unit" />
      </div>

      <Card>
        <CardHeader title="Goals" action={<Button variant="ghost" size="sm" onClick={() => setEditingGoals(true)}><Target aria-hidden="true" /> Edit</Button>} />
        <CardContent className="grid gap-4 pt-3 @2xl:grid-cols-3">
          {(['weightKg', 'bodyFatPercent', 'waistCm'] as const).map((key) => (
            <GoalProgress key={key} field={key} data={data} goal={goals[key] ?? null} />
          ))}
        </CardContent>
      </Card>

      {charted.length === 0 ? (
        <EmptyState icon={Scale} title="No measurements yet" description="Log your weight or measurements to see trends." />
      ) : (
        <Card>
          <CardHeader title="Trend" />
          <CardContent className="space-y-4 pt-3">
            <Tabs id="body-trend" label="Measurement" value={field} onChange={setField} items={charted.map((key) => ({ value: key, label: fieldInfo[key].label }))} />
            <div role="tabpanel" id="body-trend-panel" aria-labelledby={`body-trend-${field}`} className="space-y-3">
              <dl className="grid grid-cols-3 gap-2 text-center">
                <Figure label="Start" value={series.start ? f.format(field, series.start.value) : '—'} hint={series.start ? formatDate(series.start.date, 'short') : ''} />
                <Figure label="Current" value={series.current ? f.format(field, series.current.value) : '—'} hint={series.current ? formatDate(series.current.date, 'short') : ''} />
                <Figure label="30 days" value={series.change30Days === null ? '—' : `${series.change30Days > 0 ? '+' : series.change30Days < 0 ? '−' : ''}${f.format(field, Math.abs(series.change30Days))}`} hint="change" />
              </dl>
              <Select label="Date range" hideLabel value={range} onChange={(event) => setRange(event.target.value as Range)} options={RANGES.map((item) => ({ value: item.value, label: item.label }))} />
              {shown.length > 1 ? (
                <LineChart points={shown.map((point) => ({ label: formatDate(point.date, 'short'), value: f.display(field, point.value) }))} formatValue={(value) => `${formatNumber(value)} ${f.unit(field)}`} summary={`${fieldInfo[field].label} over time.`} />
              ) : (
                <p className="text-sm text-muted-foreground">{series.points.length > 1 ? 'Fewer than two entries in this range. Choose a longer range.' : 'Log at least two entries to see a chart.'}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Photos data={data} memberId={memberId} />
      <History data={data} memberId={memberId} />
      {editingGoals && <GoalsDialog data={data} memberId={memberId} onClose={() => setEditingGoals(false)} />}
    </div>
  )
}

function OverviewCard({ data }: { data: FitnessOverview }) {
  const hours = Math.floor(data.minutes28Days / 60)
  const time = hours ? `${hours} h ${data.minutes28Days % 60} min` : `${data.minutes28Days} min`
  return (
    <Card>
      <CardHeader title="Last 4 weeks" description="Counts from your own logs." />
      <CardContent className="space-y-4 pt-3">
        <dl className="grid grid-cols-2 gap-2 text-center @2xl:grid-cols-4">
          <Figure label="Workouts" value={formatNumber(data.workouts28Days)} hint={`${data.activeWeeks} of 4 weeks active`} />
          <Figure label="Training time" value={time} hint={`${formatNumber(data.volumeKg28Days)} kg lifted`} />
          <Figure label="Gym visits" value={formatNumber(data.gymVisits28Days)} hint="check-ins" />
          <Figure label="Food logged" value={`${data.nutritionDaysLogged} of 7`} hint={`days · ${data.personalRecordCount} exercise records`} />
        </dl>
        <BarChart
          data={data.weeklyWorkouts.map((week) => ({ label: formatDate(week.from, 'short'), values: { count: week.count } }))}
          series={[{ key: 'count', label: 'Workouts', colorClass: 'bg-chart-1' }]}
          formatValue={(value) => formatNumber(value)}
          summary={`Workouts per week for the last 4 weeks: ${data.weeklyWorkouts.map((week) => week.count).join(', ')}.`}
        />
      </CardContent>
    </Card>
  )
}

function UnitToggle({ options, value, onChange, label }: { options: string[]; value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-muted p-0.5">
      {options.map((option) => (
        <button key={option} type="button" role="radio" aria-checked={value === option} onClick={() => onChange(option)} className={cn('min-h-8 rounded-md px-3 text-xs font-semibold pointer-coarse:min-h-11 pointer-coarse:min-w-11', value === option ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
          {option}
        </button>
      ))}
    </div>
  )
}

function Figure({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl bg-muted/50 p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
      <dd className="text-[11px] text-muted-foreground">{hint}</dd>
    </div>
  )
}

function GoalProgress({ field, data, goal }: { field: MeasurementField; data: BodyProgress; goal: number | null }) {
  const f = useFormatters()
  const { start, current } = data.fields[field]
  if (goal === null) return <div className="text-sm"><p className="font-medium">{fieldInfo[field].label}</p><p className="text-muted-foreground">No goal set</p></div>
  if (!start || !current) return <div className="text-sm"><p className="font-medium">{fieldInfo[field].label} goal {f.format(field, goal)}</p><p className="text-muted-foreground">Log a value to track progress</p></div>
  const total = goal - start.value
  const done = current.value - start.value
  const ratio = total === 0 ? 1 : Math.max(0, Math.min(1, done / total))
  const left = goal - current.value
  return (
    <div className="space-y-1.5 text-sm">
      <div className="flex justify-between gap-2">
        <span className="font-medium">{fieldInfo[field].label}</span>
        <span className="text-muted-foreground tabular-nums">
          {f.format(field, current.value)} → {f.format(field, goal)}
        </span>
      </div>
      <ProgressBar value={ratio * 100} max={100} label={`${fieldInfo[field].label} goal progress: ${Math.round(ratio * 100)}%`} />
      <p className="text-xs text-muted-foreground">{Math.abs(left) < 0.05 ? 'Goal reached' : `${f.format(field, Math.abs(left))} to go · ${Math.round(ratio * 100)}% of the way from ${f.format(field, start.value)}`}</p>
    </div>
  )
}

function GoalsDialog({ data, memberId, onClose }: { data: BodyProgress; memberId: string; onClose: () => void }) {
  const f = useFormatters()
  const initial = (field: MeasurementField, value: number | null) => (value === null ? '' : String(f.display(field, value)))
  const [weight, setWeight] = useState(initial('weightKg', data.goals.goalWeightKg))
  const [fat, setFat] = useState(initial('bodyFatPercent', data.goals.goalBodyFatPercent))
  const [waist, setWaist] = useState(initial('waistCm', data.goals.goalWaistCm))
  const save = useAction(updateFitnessProfile, { success: 'Goals saved.' })
  const parse = (field: MeasurementField, text: string) => (text.trim() === '' ? null : round2(f.toMetric(field, Number(text))))
  return (
    <Dialog
      open
      onClose={onClose}
      title="Your goals"
      description="Leave a field empty to remove that goal. Aim for gradual change; your trainer can help set realistic targets."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={save.isBusy} onClick={async () => {
            if ((await save.run(memberId, { goalWeightKg: parse('weightKg', weight), goalBodyFatPercent: parse('bodyFatPercent', fat), goalWaistCm: parse('waistCm', waist) })).ok) onClose()
          }}>Save goals</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Input label={`Weight (${f.weightUnit})`} type="number" inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} error={save.fieldErrors.goalWeightKg} />
        <Input label="Body fat (%)" type="number" inputMode="decimal" value={fat} onChange={(event) => setFat(event.target.value)} error={save.fieldErrors.goalBodyFatPercent} />
        <Input label={`Waist (${f.lengthUnit})`} type="number" inputMode="decimal" value={waist} onChange={(event) => setWaist(event.target.value)} error={save.fieldErrors.goalWaistCm} />
      </div>
    </Dialog>
  )
}

function LogDialog({ memberId, entry, onClose }: { memberId: string; entry?: BodyMeasurement; onClose: () => void }) {
  const f = useFormatters()
  const [date, setDate] = useState(entry?.measuredOn ?? today())
  const [values, setValues] = useState(() => Object.fromEntries((Object.keys(fieldInfo) as MeasurementField[]).map((field) => [field, entry?.[field] == null ? '' : String(f.display(field, entry[field]))])) as Record<MeasurementField, string>)
  const save = useAction(saveBodyEntry, { success: entry ? 'Entry updated.' : 'Progress logged.' })
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const metric = Object.fromEntries((Object.keys(values) as MeasurementField[]).map((field) => [field, values[field].trim() === '' ? null : round2(f.toMetric(field, Number(values[field])))])) as Record<MeasurementField, number | null>
    if ((await save.run(memberId, { measuredOn: date, ...metric }, entry?.id)).ok) onClose()
  }
  return (
    <Dialog open onClose={onClose} title={entry ? 'Edit entry' : 'Log progress'} description={entry ? 'Clear a field to remove that value.' : 'Fill in what you measured. Logging the same date again updates it.'} size="lg">
      <form onSubmit={onSubmit} noValidate className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-3">
          <Input label="Date" type="date" max={today()} value={date} onChange={(event) => setDate(event.target.value)} error={save.fieldErrors.measuredOn} />
        </div>
        {(Object.keys(fieldInfo) as MeasurementField[]).map((field) => (
          <Input key={field} label={`${fieldInfo[field].label} (${f.unit(field)})`} type="number" inputMode="decimal" min={0} value={values[field]} onChange={(event) => setValues((current) => ({ ...current, [field]: event.target.value }))} error={save.fieldErrors[field]} />
        ))}
        <div className="col-span-2 flex justify-end gap-2 sm:col-span-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isBusy}>{save.isBusy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Dialog>
  )
}

function History({ data, memberId }: { data: BodyProgress; memberId: string }) {
  const f = useFormatters()
  const [deleting, setDeleting] = useState<string | null>(null)
  const [editing, setEditing] = useState<BodyMeasurement | null>(null)
  const remove = useAction(deleteBodyEntry, { success: 'Entry deleted.' })
  if (!data.entries.length) return null
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-1.5"><Ruler className="size-4" aria-hidden="true" /> History</span>} />
      <ul className="divide-y px-2 pb-2">
        {data.entries.map((entry) => (
          <li key={entry.id} className="flex items-center gap-2 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{formatDate(entry.measuredOn, 'medium')}</p>
              <p className="text-sm text-muted-foreground">
                {(Object.keys(fieldInfo) as MeasurementField[]).filter((field) => entry[field] != null).map((field) => `${fieldInfo[field].label} ${f.format(field, entry[field] as number)}`).join(' · ')}
              </p>
            </div>
            <Button variant="ghost" size="icon" aria-label={`Edit entry from ${formatDate(entry.measuredOn, 'medium')}`} onClick={() => setEditing(entry)}>
              <Pencil aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" aria-label={`Delete entry from ${formatDate(entry.measuredOn, 'medium')}`} onClick={() => setDeleting(entry.id)}>
              <Trash2 aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      {editing && <LogDialog memberId={memberId} entry={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} tone="danger" title="Delete this entry?" description="It is removed from your charts and history." confirmLabel="Delete" onConfirm={async () => {
        if (deleting && !(await remove.run(memberId, deleting)).ok) throw new Error('Not deleted')
      }} />
    </Card>
  )
}

/** Reads an image file and returns a downscaled JPEG data URL (max 900 px), all in the browser. */
async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.82)
}

function Photos({ data, memberId }: { data: BodyProgress; memberId: string }) {
  const [file, setFile] = useState<File | null>(null)
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null)
  const [compare, setCompare] = useState(false)
  const remove = useAction(deleteProgressPhoto, { success: 'Photo removed.' })
  const oldest = data.photos[data.photos.length - 1]
  const newest = data.photos[0]
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-1.5"><Camera className="size-4" aria-hidden="true" /> Progress photos</span>} />
      <CardContent className="space-y-3 pt-3">
        <Notice tone="simulation" title="Private demo preview">
          <span className="flex items-start gap-1.5">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Photos stay in this browser tab’s memory only. They are never uploaded, sent or saved, and disappear when you reload.
          </span>
        </Notice>
        <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-sm font-semibold hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring">
          <Plus className="size-4" aria-hidden="true" /> Add a photo
          <input type="file" accept="image/*" className="sr-only" onChange={(event) => {
            setFile(event.target.files?.[0] ?? null)
            event.target.value = ''
          }} />
        </label>
        {data.photos.length > 1 && (
          <Button variant="secondary" size="sm" onClick={() => setCompare(true)}>Compare first and latest</Button>
        )}
        {data.photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 @2xl:grid-cols-5">
            {data.photos.map((photo) => (
              <li key={photo.id} className="relative">
                <button type="button" onClick={() => setViewing(photo)} className="block w-full overflow-hidden rounded-xl border" aria-label={`View ${photo.pose} photo from ${formatDate(photo.takenOn, 'medium')}`}>
                  <img src={photo.dataUrl} alt="" className="aspect-[3/4] w-full object-cover" />
                </button>
                <p className="mt-1 text-xs text-muted-foreground">{formatDate(photo.takenOn, 'short')} · {photo.pose}</p>
                <Button variant="secondary" size="icon" className="absolute top-1 right-1 size-8" aria-label={`Remove photo from ${formatDate(photo.takenOn, 'medium')}`} onClick={() => remove.run(memberId, photo.id)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {file && <PhotoDialog file={file} memberId={memberId} onClose={() => setFile(null)} />}
      <Dialog open={viewing !== null} onClose={() => setViewing(null)} title={viewing ? `${formatDate(viewing.takenOn, 'long')} · ${viewing.pose}` : 'Photo'} description={viewing?.note || undefined} size="lg">
        {viewing && <img src={viewing.dataUrl} alt={`Progress photo, ${viewing.pose}, ${formatDate(viewing.takenOn, 'long')}`} className="mx-auto max-h-[70dvh] rounded-xl" />}
      </Dialog>
      <Dialog open={compare} onClose={() => setCompare(false)} title="Compare" size="xl">
        {oldest && newest && (
          <div className="grid grid-cols-2 gap-3">
            {[oldest, newest].map((photo) => (
              <figure key={photo.id}>
                <img src={photo.dataUrl} alt={`Progress photo from ${formatDate(photo.takenOn, 'long')}`} className="aspect-[3/4] w-full rounded-xl object-cover" />
                <figcaption className="mt-1 text-center text-sm">{formatDate(photo.takenOn, 'medium')}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </Dialog>
    </Card>
  )
}

function PhotoDialog({ file, memberId, onClose }: { file: File; memberId: string; onClose: () => void }) {
  const [date, setDate] = useState(today())
  const [pose, setPose] = useState<ProgressPhoto['pose']>('front')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(file.size > MAX_PHOTO_BYTES ? 'Choose an image under 5 MB.' : file.type.startsWith('image/') ? null : 'Choose an image file.')
  const [busy, setBusy] = useState(false)
  const add = useAction(addProgressPhoto, { success: 'Photo added for this session.' })
  return (
    <Dialog open onClose={onClose} title="Add progress photo" description={file.name} footer={
      <>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!!error || busy} onClick={async () => {
          setBusy(true)
          try {
            const dataUrl = await downscale(file)
            if ((await add.run(memberId, { takenOn: date, pose, dataUrl, note })).ok) onClose()
          } catch {
            setError('This image could not be read. Try a JPEG or PNG.')
          } finally {
            setBusy(false)
          }
        }}>{busy ? 'Adding…' : 'Add photo'}</Button>
      </>
    }>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Date" type="date" max={today()} value={date} onChange={(event) => setDate(event.target.value)} />
        <Select label="Pose" value={pose} onChange={(event) => setPose(event.target.value as ProgressPhoto['pose'])} options={[{ value: 'front', label: 'Front' }, { value: 'side', label: 'Side' }, { value: 'back', label: 'Back' }]} />
        <div className="sm:col-span-2">
          <Textarea label="Note" rows={2} maxLength={140} value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    </Dialog>
  )
}

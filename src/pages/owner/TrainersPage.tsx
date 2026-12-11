import { CalendarClock, Mail, Pencil, Phone, Plus, Trash2, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  AsyncView,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  Drawer,
  EmptyState,
  FieldGroup,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { MemberChecklist } from '@/features/members'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { formatMoney, formatNumber, toMajorUnits, toMinorUnits } from '@/lib/format'
import { listTrainers, saveTrainer, setTrainerMembers, type TrainerInput, type TrainerWithMembers } from '@/services/staff'
import { useSettings } from '@/store/settings'
import type { TrainerShift } from '@/types/gym'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

/** Trainer profiles, weekly schedules and member assignments. */
export function TrainersPage() {
  const trainers = useAsync(listTrainers)
  const [editing, setEditing] = useState<TrainerWithMembers | 'new' | null>(null)
  const [assigning, setAssigning] = useState<TrainerWithMembers | null>(null)

  return (
    <>
      <PageHeader
        title="Trainers"
        description="Who coaches, when they work and who they look after."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" /> Add trainer
          </Button>
        }
      />
      <AsyncView state={trainers} loading={<Skeleton className="h-96 rounded-xl" />}>
        {(data) =>
          data.length === 0 ? (
            <Card>
              <EmptyState title="No trainers yet" action={<Button onClick={() => setEditing('new')}>Add trainer</Button>} />
            </Card>
          ) : (
            <div className="space-y-6">
              <ul className="grid gap-4 md:grid-cols-2">
                {data.map((trainer) => (
                  <li key={trainer.id}>
                    <TrainerCard trainer={trainer} onEdit={() => setEditing(trainer)} onAssign={() => setAssigning(trainer)} />
                  </li>
                ))}
              </ul>
              <WeeklySchedule trainers={data} />
            </div>
          )
        }
      </AsyncView>

      <Drawer width="lg" open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add trainer' : `Edit ${editing?.fullName ?? ''}`}>
        {editing !== null && <TrainerForm trainer={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
      <Dialog size="lg" open={assigning !== null} onClose={() => setAssigning(null)} title={`Members coached by ${assigning?.fullName ?? ''}`} description="Ticked members are assigned to this trainer. A member has one trainer at a time.">
        {assigning && <AssignMembers trainer={assigning} onDone={() => setAssigning(null)} />}
      </Dialog>
    </>
  )
}

function TrainerCard({ trainer, onEdit, onAssign }: { trainer: TrainerWithMembers; onEdit: () => void; onAssign: () => void }) {
  const initials = `${trainer.firstName[0] ?? ''}${trainer.lastName[0] ?? ''}`
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start gap-4 p-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground" aria-hidden="true">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{trainer.fullName}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {trainer.specialties.map((specialty) => (
              <StatusBadge key={specialty} tone="neutral">{specialty}</StatusBadge>
            ))}
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${trainer.fullName}`}>
          <Pencil aria-hidden="true" />
        </Button>
      </div>
      <div className="flex-1 space-y-4 px-5 pb-5">
        {trainer.bio && <p className="text-sm text-muted-foreground">{trainer.bio}</p>}
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-muted-foreground">Members</dt>
            <dd className="font-medium tabular-nums">{formatNumber(trainer.members.length)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Hours / week</dt>
            <dd className="font-medium tabular-nums">{formatNumber(trainer.weeklyHours, { maximumFractionDigits: 1 })}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Salary</dt>
            <dd className="font-medium tabular-nums">{formatMoney(trainer.monthlySalary, { compact: true })}</dd>
          </div>
        </dl>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p className="flex items-center gap-2"><Phone className="size-3.5" aria-hidden="true" /> {trainer.phone}</p>
          {trainer.email && <p className="flex items-center gap-2 break-all"><Mail className="size-3.5" aria-hidden="true" /> {trainer.email}</p>}
        </div>
        {trainer.members.length > 0 && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {trainer.members.slice(0, 8).map((member) => (
              <li key={member.id}>
                <Link to={`/owner/members/${member.id}`} className={cn('hover:underline', !member.isActive && 'text-muted-foreground')}>
                  {member.name}
                </Link>
              </li>
            ))}
            {trainer.members.length > 8 && <li className="text-muted-foreground">+{trainer.members.length - 8} more</li>}
          </ul>
        )}
      </div>
      <div className="border-t p-3">
        <Button variant="secondary" size="sm" onClick={onAssign}>
          <Users aria-hidden="true" /> Assign members
        </Button>
      </div>
    </Card>
  )
}

function WeeklySchedule({ trainers }: { trainers: TrainerWithMembers[] }) {
  return (
    <Card>
      <CardHeader title="Weekly schedule" description="Shifts by day, gym local time" />
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {WEEK_ORDER.map((day) => {
            const shifts = trainers.flatMap((trainer) => trainer.schedule.filter((shift) => shift.dayOfWeek === day).map((shift) => ({ ...shift, name: trainer.firstName, id: trainer.id })))
            return (
              <div key={day} className="rounded-lg border p-3">
                <h3 className="text-sm font-semibold">{DAYS[day]}</h3>
                {shifts.length === 0 ? (
                  <p className="mt-2 text-xs text-muted-foreground">No trainers</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {shifts.sort((a, b) => a.start.localeCompare(b.start)).map((shift) => (
                      <li key={`${shift.id}-${shift.start}`} className="rounded bg-muted px-2 py-1 text-xs">
                        <span className="font-medium">{shift.name}</span>
                        <span className="block text-muted-foreground tabular-nums">{shift.start}–{shift.end}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

function AssignMembers({ trainer, onDone }: { trainer: TrainerWithMembers; onDone: () => void }) {
  const [selected, setSelected] = useState(() => new Set(trainer.members.map((member) => member.id)))
  const save = useAction(setTrainerMembers, { success: `${trainer.fullName}'s members updated.` })
  return (
    <div className="space-y-4">
      <MemberChecklist
        label={`Members assigned to ${trainer.fullName}`}
        selected={selected}
        onChange={setSelected}
        describe={(member) => (member.trainerName && member.trainerName !== trainer.fullName ? `Currently with ${member.trainerName}` : member.plan?.name ?? 'No active plan')}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button disabled={save.isBusy} onClick={async () => { if ((await save.run(trainer.id, [...selected])).ok) onDone() }}>
          {save.isBusy ? 'Saving…' : 'Save assignments'}
        </Button>
      </div>
    </div>
  )
}

function TrainerForm({ trainer, onDone }: { trainer: TrainerWithMembers | null; onDone: () => void }) {
  const { regional } = useSettings()
  const currency = trainer?.monthlySalary.currency ?? regional.currency
  const [values, setValues] = useState({
    firstName: trainer?.firstName ?? '',
    lastName: trainer?.lastName ?? '',
    email: trainer?.email ?? '',
    phone: trainer?.phone ?? '',
    specialties: trainer?.specialties.join(', ') ?? '',
    bio: trainer?.bio ?? '',
    salary: trainer ? String(toMajorUnits(trainer.monthlySalary)) : '',
  })
  const [schedule, setSchedule] = useState<TrainerShift[]>(trainer?.schedule ?? [])
  const save = useAction((input: TrainerInput) => saveTrainer(input, (major) => toMinorUnits(major, currency), trainer?.id), { success: trainer ? 'Trainer updated.' : 'Trainer added.' })
  const errors = save.fieldErrors
  const set = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }))
  const setShift = (index: number, patch: Partial<TrainerShift>) => setSchedule((current) => current.map((shift, at) => (at === index ? { ...shift, ...patch } : shift)))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await save.run({ ...values, specialties: values.specialties.split(','), salaryMajor: Number(values.salary || 0), currency, schedule })
    if (result.ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <FieldGroup legend="Profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required value={values.firstName} onChange={(event) => set('firstName', event.target.value)} error={errors.firstName} />
          <Input label="Last name" required value={values.lastName} onChange={(event) => set('lastName', event.target.value)} error={errors.lastName} />
          <Input label="Phone" required type="tel" value={values.phone} onChange={(event) => set('phone', event.target.value)} error={errors.phone} />
          <Input label="Email" type="email" value={values.email} onChange={(event) => set('email', event.target.value)} error={errors.email} />
        </div>
        <Input label="Specialties" value={values.specialties} onChange={(event) => set('specialties', event.target.value)} hint="Separate with commas." />
        <Textarea label="Bio" rows={3} value={values.bio} onChange={(event) => set('bio', event.target.value)} />
        <Input label={`Monthly salary (${currency})`} type="number" min="0" step="any" value={values.salary} onChange={(event) => set('salary', event.target.value)} error={errors.salary} hint="Used for planning only. Record actual payouts in Expenses." />
      </FieldGroup>

      <FieldGroup legend="Weekly schedule">
        {schedule.length === 0 && <p className="text-sm text-muted-foreground">No shifts yet.</p>}
        <ul className="space-y-3">
          {schedule.map((shift, index) => (
            <li key={index} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_7rem_7rem_auto] sm:items-end">
              <Select label="Day" value={String(shift.dayOfWeek)} onChange={(event) => setShift(index, { dayOfWeek: Number(event.target.value) })} options={WEEK_ORDER.map((day) => ({ value: String(day), label: DAYS[day] }))} />
              <Button variant="ghost" size="icon" className="self-end sm:order-last" onClick={() => setSchedule((current) => current.filter((_, at) => at !== index))} aria-label={`Remove ${DAYS[shift.dayOfWeek]} shift`}>
                <Trash2 aria-hidden="true" />
              </Button>
              <Input label="Start" type="time" value={shift.start} onChange={(event) => setShift(index, { start: event.target.value })} />
              <Input label="End" type="time" value={shift.end} onChange={(event) => setShift(index, { end: event.target.value })} error={errors[`schedule.${index}`]} />
            </li>
          ))}
        </ul>
        <Button variant="secondary" size="sm" onClick={() => setSchedule((current) => [...current, { dayOfWeek: 1, start: '06:00', end: '12:00' }])}>
          <CalendarClock aria-hidden="true" /> Add shift
        </Button>
      </FieldGroup>

      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={save.isBusy}>{save.isBusy ? 'Saving…' : trainer ? 'Save changes' : 'Add trainer'}</Button>
      </div>
    </form>
  )
}

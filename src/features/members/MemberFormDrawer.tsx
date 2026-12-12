import { useSettings } from '@/store/settings'
import { isFeatureEnabled } from '@/config/features'
import { useState, type FormEvent } from 'react'
import { Button, Drawer, FieldGroup, Input, Select, Textarea } from '@/components/ui'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { today } from '@/lib/clock'
import {
  createMember,
  emptyMemberInput,
  genderLabels,
  goalLabels,
  memberToInput,
  updateMember,
  type MemberInput,
} from '@/services/members'
import { listTrainers } from '@/services/staff'
import type { Member } from '@/types/gym'

interface MemberFormDrawerProps {
  open: boolean
  onClose: () => void
  /** Edit this member; omit to add a new one. */
  member?: Member
  onSaved?: (member: Member) => void
}

/** Add or edit a member. Validation runs in the service; errors map back to fields. */
export function MemberFormDrawer({ open, onClose, member, onSaved }: MemberFormDrawerProps) {
  return (
    <Drawer width="lg" open={open} onClose={onClose} title={member ? `Edit ${member.firstName} ${member.lastName}` : 'Add member'}>
      {open && <MemberForm member={member} onCancel={onClose} onSaved={(saved) => { onSaved?.(saved); onClose() }} />}
    </Drawer>
  )
}

function MemberForm({ member, onCancel, onSaved }: { member?: Member; onCancel: () => void; onSaved: (member: Member) => void }) {
  const [values, setValues] = useState<MemberInput>(member ? memberToInput(member) : emptyMemberInput)
  const trainers = useAsync(listTrainers)
  // Trainer assignment is part of the retired trainers module (see config/features.ts).
  const showTrainers = isFeatureEnabled(useSettings().features, 'trainers')
  const save = useAction((input: MemberInput) => (member ? updateMember(member.id, input) : createMember(input)), {
    success: (saved) => (member ? `Saved changes to ${saved.firstName} ${saved.lastName}.` : `${saved.firstName} ${saved.lastName} added as ${saved.memberCode}.`),
  })
  const errors = save.fieldErrors
  const set = <K extends keyof MemberInput>(key: K, value: MemberInput[K]) => setValues((current) => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await save.run(values)
    if (result.ok) onSaved(result.value)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <FieldGroup legend="Personal details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required autoComplete="off" value={values.firstName} onChange={(event) => set('firstName', event.target.value)} error={errors.firstName} />
          <Input label="Last name" required autoComplete="off" value={values.lastName} onChange={(event) => set('lastName', event.target.value)} error={errors.lastName} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Phone" required type="tel" inputMode="tel" autoComplete="off" value={values.phone} onChange={(event) => set('phone', event.target.value)} error={errors.phone} hint="Used to find the member at the desk." />
          <Input label="Email" type="email" autoComplete="off" value={values.email} onChange={(event) => set('email', event.target.value)} error={errors.email} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Gender" value={values.gender} onChange={(event) => set('gender', event.target.value as MemberInput['gender'])} options={Object.entries(genderLabels).map(([value, label]) => ({ value, label }))} />
          <Input label="Date of birth" type="date" max={today()} value={values.dateOfBirth} onChange={(event) => set('dateOfBirth', event.target.value)} error={errors.dateOfBirth} />
        </div>
      </FieldGroup>

      <FieldGroup legend="Training">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Fitness goal" value={values.goal} onChange={(event) => set('goal', event.target.value as MemberInput['goal'])} options={Object.entries(goalLabels).map(([value, label]) => ({ value, label }))} />
          {showTrainers && <Select
            label="Personal trainer"
            value={values.trainerId ?? ''}
            onChange={(event) => set('trainerId', event.target.value || null)}
            placeholder="No trainer"
            options={trainers.status === 'success' ? trainers.data.map((trainer) => ({ value: trainer.id, label: trainer.fullName })) : []}
          />}
        </div>
      </FieldGroup>

      <FieldGroup legend="Emergency contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" autoComplete="off" value={values.emergencyContactName} onChange={(event) => set('emergencyContactName', event.target.value)} />
          <Input label="Phone" type="tel" autoComplete="off" value={values.emergencyContactPhone} onChange={(event) => set('emergencyContactPhone', event.target.value)} error={errors.emergencyContactPhone} />
        </div>
      </FieldGroup>

      <Textarea label="Notes" rows={3} value={values.notes} onChange={(event) => set('notes', event.target.value)} hint="Visible to staff only." />

      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isBusy}>
          {save.isBusy ? 'Saving…' : member ? 'Save changes' : 'Add member'}
        </Button>
      </div>
    </form>
  )
}

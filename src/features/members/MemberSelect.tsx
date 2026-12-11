import { Select } from '@/components/ui'
import { useAsync } from '@/hooks/useAsync'
import { listMembers } from '@/services/members'

interface MemberSelectProps {
  value: string
  onChange: (memberId: string) => void
  error?: string
  label?: string
  /** For filters: not required, and the empty choice reads e.g. "All members". */
  emptyLabel?: string
}

/** Pick an active (non-archived) member by name and code. */
export function MemberSelect({ value, onChange, error, label = 'Member', emptyLabel }: MemberSelectProps) {
  const members = useAsync(listMembers)
  const options =
    members.status === 'success'
      ? members.data.filter((member) => !member.archivedAt).map((member) => ({ value: member.id, label: `${member.fullName} · ${member.memberCode}` }))
      : []
  return (
    <Select
      label={label}
      required={!emptyLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={members.status === 'loading' ? 'Loading members…' : (emptyLabel ?? 'Choose a member')}
      options={options}
      error={error}
    />
  )
}

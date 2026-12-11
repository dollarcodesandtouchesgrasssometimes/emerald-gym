import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Input } from '@/components/ui'
import { useAsync } from '@/hooks/useAsync'
import { listMembers } from '@/services/members'
import type { Id } from '@/types/common'

interface MemberChecklistProps {
  selected: Set<Id>
  onChange: (selected: Set<Id>) => void
  /** Accessible name of the group, e.g. "Members assigned to Deepa". */
  label: string
  /** Extra text after each name, e.g. their current trainer. */
  describe?: (member: { id: Id; trainerName: string | null; plan: { name: string } | null }) => string
}

/** Searchable list of active members with checkboxes, for assigning many at once. */
export function MemberChecklist({ selected, onChange, label, describe }: MemberChecklistProps) {
  const members = useAsync(listMembers)
  const [query, setQuery] = useState('')
  const visible = useMemo(() => {
    const text = query.trim().toLowerCase()
    const rows = members.status === 'success' ? members.data.filter((member) => !member.archivedAt) : []
    return rows
      .filter((member) => !text || member.fullName.toLowerCase().includes(text) || member.memberCode.toLowerCase().includes(text))
      .sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)) || a.fullName.localeCompare(b.fullName))
  }, [members, query, selected])

  const toggle = (id: Id) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(next)
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input label="Filter members" hideLabel type="search" placeholder="Filter by name or code" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {selected.size} selected
      </p>
      <fieldset className="max-h-72 overflow-y-auto rounded-lg border">
        <legend className="sr-only">{label}</legend>
        {members.status === 'loading' && <p className="p-3 text-sm text-muted-foreground">Loading members…</p>}
        {visible.map((member) => (
          <label key={member.id} className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 text-sm last:border-0 hover:bg-muted/50">
            <input type="checkbox" className="size-4 accent-primary" checked={selected.has(member.id)} onChange={() => toggle(member.id)} />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{member.fullName}</span> <span className="text-muted-foreground">· {member.memberCode}</span>
              {describe && <span className="block text-xs text-muted-foreground">{describe(member)}</span>}
            </span>
          </label>
        ))}
        {members.status === 'success' && visible.length === 0 && <p className="p-3 text-sm text-muted-foreground">No members match.</p>}
      </fieldset>
    </div>
  )
}

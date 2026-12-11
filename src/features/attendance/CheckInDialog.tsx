import { LogIn, Search } from 'lucide-react'
import { useState } from 'react'
import { Button, Dialog, Input, StatusBadge } from '@/components/ui'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { checkIn, searchCheckInCandidates } from '@/services/attendance'

/** Front-desk check-in: find a member by name, code or phone and check them in. */
export function CheckInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog size="lg" open={open} onClose={onClose} title="Check in a member" description="Search by name, member code or phone number.">
      {open && <CheckInSearch />}
    </Dialog>
  )
}

export function CheckInSearch() {
  const [query, setQuery] = useState('')
  const candidates = useAsync(() => searchCheckInCandidates(query), [query])
  const doCheckIn = useAction((memberId: string) => checkIn(memberId, 'manual'), { success: 'Checked in.' })
  const results = candidates.status === 'success' ? candidates.data : []

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input label="Find member" hideLabel type="search" autoFocus placeholder="e.g. Ananya, EG-1001 or 98860" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
      </div>
      <div aria-live="polite" className="min-h-6">
        {query.trim().length >= 2 && candidates.status === 'success' && results.length === 0 && <p className="text-sm text-muted-foreground">No members match “{query}”.</p>}
        {query.trim().length < 2 && <p className="text-sm text-muted-foreground">Type at least 2 characters.</p>}
      </div>
      <ul className="divide-y rounded-lg border empty:hidden">
        {results.map((result) => (
          <li key={result.member.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-medium">
                {result.name} <span className="text-sm font-normal text-muted-foreground">· {result.member.memberCode}</span>
              </p>
              <div className="mt-1">
                <StatusBadge tone={result.tone}>{result.message}</StatusBadge>
              </div>
            </div>
            <Button size="sm" disabled={!result.canCheckIn || doCheckIn.isBusy} onClick={() => doCheckIn.run(result.member.id)} aria-label={`Check in ${result.name}`}>
              <LogIn aria-hidden="true" /> Check in
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

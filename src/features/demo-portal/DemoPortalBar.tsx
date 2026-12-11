import { FlaskConical } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'
import { portalLabels } from '@/config/modules'
import { cn } from '@/lib/cn'
import type { Portal } from '@/types/navigation'
import { demoMembers, demoMemberStore } from './demo-session'

const PORTALS: Portal[] = ['owner', 'member']

/**
 * Development-only bar for previewing both portals.
 * It is NOT authentication: it only changes which part of the app you are looking at.
 */
export function DemoPortalBar() {
  const isMember = useLocation().pathname.startsWith('/member')
  const memberId = demoMemberStore.useStore()
  return (
    <div className="border-b border-warning/30 bg-warning/10 px-4 py-1.5 text-xs print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="flex items-center gap-1.5 font-medium text-foreground">
          <FlaskConical className="size-3.5 text-warning" aria-hidden="true" />
          Demo preview — not real sign-in<span className="hidden font-normal text-muted-foreground sm:inline">· sample data, changes reset on reload</span>
        </p>
        {isMember && (
          <label className="flex items-center gap-1.5">
            <span className="text-muted-foreground">Member</span>
            <select
              value={memberId}
              onChange={(event) => demoMemberStore.set(event.target.value)}
              className="rounded-md border bg-background px-1.5 py-0.5 text-xs"
            >
              {demoMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <nav aria-label="Demo portal switcher" className="flex items-center gap-1">
          <span className="mr-1 text-muted-foreground">View as</span>
          {PORTALS.map((portal) => (
            <NavLink
              key={portal}
              to={`/${portal}`}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-2 py-0.5 font-medium',
                  isActive ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {portalLabels[portal].replace(' portal', '')}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

import type { AppRole } from '@/services/auth'
import type { Portal } from '@/types/navigation'

/**
 * Which portal each role opens. Staff and trainers have database permissions already
 * (check-ins, assigned members' plans) but no screens yet: add their portal here when built.
 * This only picks screens; the database enforces what each role may read and change.
 */
const portalByRole: Partial<Record<AppRole, Portal>> = {
  owner: 'owner',
  member: 'member',
}

export function portalForRole(role: AppRole): Portal | null {
  return portalByRole[role] ?? null
}

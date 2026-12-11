import { usesSupabase } from '@/config/data-source'
import { useAuth } from '@/services/auth'
import type { Id } from '@/types/common'
import { demoMemberStore } from './demo-session'

/**
 * The signed-in member's id: the demo member chosen in the demo bar, or (real backend) the
 * member linked to the signed-in account. Member screens call this instead of
 * hardcoding an id, and pass it to the member-portal services.
 */
export function useCurrentMemberId(): Id {
  const demoMember = demoMemberStore.useStore()
  const auth = useAuth()
  if (!usesSupabase) return demoMember
  // Member routes only render for a signed-in member (RequirePortal), so this is set.
  return auth.status === 'ready' ? (auth.profile.memberId ?? '') : ''
}

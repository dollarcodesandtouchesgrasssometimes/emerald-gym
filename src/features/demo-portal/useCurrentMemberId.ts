import type { Id } from '@/types/common'
import { demoMemberStore } from './demo-session'

/**
 * The signed-in member's id. Today it returns the demo member chosen in the demo bar;
 * with real auth it will read the session. Member screens call this instead of
 * hardcoding an id, and pass it to the member-portal services.
 */
export function useCurrentMemberId(): Id {
  return demoMemberStore.useStore()
}

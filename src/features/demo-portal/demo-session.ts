import { usesSupabase } from '@/config/data-source'
import { createStore } from '@/store/create-store'
import type { Id } from '@/types/common'

/**
 * DEMO ONLY — NOT AUTHENTICATION.
 *
 * Until real sign-in exists, the member portal shows one of these sample members, and
 * anyone can open either portal. Replace with the signed-in user's id from Supabase
 * Auth, and protect /owner routes by role, before any real data is used.
 */
export const DEMO_MEMBER_ID: Id = 'm01'

/** Sample members that show different situations in the member app (development only). */
export const demoMembers: { id: Id; label: string }[] = [
  { id: 'm01', label: 'Ananya · active' },
  { id: 'm05', label: 'Sneha · expiring soon' },
  { id: 'm03', label: 'Priya · payment issues' },
  { id: 'm06', label: 'Arjun · renewal booked' },
]

/** Which demo member is "signed in". Kept in memory: resets to Ananya on reload. */
export const demoMemberStore = createStore<Id>(() => DEMO_MEMBER_ID)

/** Whether to show the portal switcher: development builds only. */
export const showDemoPortalSwitcher = import.meta.env.DEV && !usesSupabase

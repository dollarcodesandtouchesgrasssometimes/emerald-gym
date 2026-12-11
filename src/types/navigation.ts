import type { LucideIcon } from 'lucide-react'
import type { FeatureFlag } from '@/config/features'

export type Portal = 'owner' | 'member'

/**
 * One module of the app (Members, Workout Planner, ...). The registry of these in
 * `config/modules.ts` drives routes, navigation and placeholder pages.
 */
export interface AppModule {
  id: string
  portal: Portal
  label: string
  /** URL segment under the portal: 'members' -> /owner/members. Empty string = portal home. */
  path: string
  icon: LucideIcon
  /** Navigation section heading. */
  group: string
  /** One sentence shown on the module's page. */
  description: string
  /** What the module will do, shown on its placeholder page until it is built. */
  planned: string[]
  /** Omit for core modules every client gets. */
  flag?: FeatureFlag
}

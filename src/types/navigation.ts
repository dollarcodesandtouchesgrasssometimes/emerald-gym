import type { LucideIcon } from 'lucide-react'

/** One entry in the sidebar and the mobile tab bar. */
export interface NavItem {
  /** Stable id. Pages use it to mark themselves as the current item. */
  id: string
  label: string
  icon: LucideIcon
  /** `false` shows the item greyed out with a "Soon" label. */
  isAvailable: boolean
}

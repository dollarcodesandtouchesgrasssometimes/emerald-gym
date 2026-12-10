import { CalendarCheck, CreditCard, LayoutDashboard, Settings, Users } from 'lucide-react'
import type { NavItem } from '@/types/navigation'

/**
 * The app's main navigation, shared by the sidebar and the mobile tab bar.
 *
 * To enable or hide a module for a client, change this list. Items marked
 * `isAvailable: false` are planned modules that are not built yet.
 */
export const mainNavigation: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, isAvailable: true },
  { id: 'members', label: 'Members', icon: Users, isAvailable: false },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck, isAvailable: false },
  { id: 'payments', label: 'Payments', icon: CreditCard, isAvailable: false },
  { id: 'settings', label: 'Settings', icon: Settings, isAvailable: false },
]

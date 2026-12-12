import {
  Apple,
  Bell,
  ChartColumn,
  Bot,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Droplet,
  Dumbbell,
  Flame,
  House,
  IdCard,
  LayoutDashboard,
  LibraryBig,
  Megaphone,
  Receipt,
  Ruler,
  Settings,
  Ticket,
  UserCog,
  UserRound,
  Users,
  UtensilsCrossed,
  Wallet,
  Workflow,
} from 'lucide-react'
import type { AppModule, Portal } from '@/types/navigation'
import { isFeatureEnabled, type FeatureFlags } from './features'

/**
 * Module registry: every module of both portals, in navigation order.
 *
 * Routes, sidebars, mobile navigation and placeholder pages are generated from this
 * list. To add a module, add an entry here; optional modules name a feature flag, which
 * the owner can switch off in Settings → Modules (defaults in `features.ts`).
 */
const allModules: AppModule[] = [
  // --- Owner portal ---------------------------------------------------------
  { id: 'owner-dashboard', portal: 'owner', path: '', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview',
    description: 'Business health at a glance.', planned: [] },
  { id: 'owner-analytics', portal: 'owner', path: 'analytics', label: 'Revenue & Retention', icon: ChartColumn, group: 'Overview', flag: 'analytics',
    description: 'Revenue, retention and attendance trends.',
    planned: ['Monthly revenue and renewal rate', 'Churn and retention cohorts', 'Peak hours heatmap', 'Export to CSV'] },
  { id: 'owner-members', portal: 'owner', path: 'members', label: 'Members', icon: Users, group: 'Members',
    description: 'Your member directory and profiles.',
    planned: ['Searchable, filterable member table', 'Member profile with membership, payments and attendance', 'Add and edit members', 'Bulk import'] },
  { id: 'owner-plans', portal: 'owner', path: 'plans', label: 'Plans & Renewals', icon: Ticket, group: 'Members',
    description: 'Plans, durations, prices and inclusions.',
    planned: ['Create, edit and retire plans', 'Discounts and offers', 'Plan popularity'] },
  { id: 'owner-attendance', portal: 'owner', path: 'attendance', label: 'Attendance', icon: CalendarCheck, group: 'Members',
    description: 'Check-ins and gym occupancy.',
    planned: ['Live "in the gym now" list', 'Manual check-in at the front desk', 'Daily and hourly occupancy', 'QR check-in (later phase)'] },
  { id: 'owner-payments', portal: 'owner', path: 'payments', label: 'Payments & Proofs', icon: CreditCard, group: 'Finance',
    description: 'Collections, dues and receipts.',
    planned: ['Record cash, UPI, card and bank payments', 'Pending and overdue dues', 'Printable receipts', 'Online payments (later phase)'] },
  { id: 'owner-expenses', portal: 'owner', path: 'expenses', label: 'Expenses', icon: Receipt, group: 'Finance', flag: 'expenses',
    description: 'Rent, salaries, equipment and running costs.',
    planned: ['Record expenses by category', 'Monthly profit and loss', 'Recurring expenses'] },
  { id: 'owner-trainers', portal: 'owner', path: 'trainers', label: 'Trainers', icon: UserCog, group: 'Team & programs', flag: 'trainers',
    description: 'Trainer profiles and assigned members.',
    planned: ['Trainer directory and specialties', 'Assign members to trainers', 'Salary records'] },
  { id: 'owner-fitness-plans', portal: 'owner', path: 'fitness-plans', label: 'Programs', icon: ClipboardList, group: 'Engage', flag: 'fitnessPlans',
    description: 'Workout and diet templates for members.',
    planned: ['Workout plan templates', 'Diet plan templates', 'Assign plans to members'] },
  { id: 'owner-announcements', portal: 'owner', path: 'announcements', label: 'Announcements', icon: Megaphone, group: 'Engage', flag: 'announcements',
    description: 'Notices for all members or a segment.',
    planned: ['Compose and pin announcements', 'Target active, expiring or all members', 'Schedule publishing'] },
  { id: 'owner-automations', portal: 'owner', path: 'automations', label: 'Automations', icon: Workflow, group: 'Engagement', flag: 'automations',
    description: 'Rules that send reminders and messages for you.',
    planned: ['Renewal reminders before expiry', 'Birthday wishes', 'Inactivity nudges', 'WhatsApp and push delivery (later phase)'] },
  { id: 'owner-settings', portal: 'owner', path: 'settings', label: 'Settings', icon: Settings, group: 'Business',
    description: 'Business profile, branding, locale and modules.',
    planned: ['Business profile and contact details', 'Currency, locale and timezone', 'Accepted payment methods', 'Enable or disable modules'] },

  // --- Member portal --------------------------------------------------------
  { id: 'member-home', portal: 'member', path: '', label: 'Home', icon: House, group: 'Today',
    description: 'Your day at a glance.', planned: [] },
  { id: 'member-membership', portal: 'member', path: 'membership', label: 'Membership', icon: Wallet, group: 'Membership',
    description: 'Your plan, validity and renewal.',
    planned: ['Current plan and days remaining', 'Renewal options', 'Membership history'] },
  { id: 'member-card', portal: 'member', path: 'card', label: 'Membership Card', icon: IdCard, group: 'Membership', flag: 'digitalCard',
    description: 'Your digital card for the front desk.',
    planned: ['Card with photo, member code and validity', 'Add to phone wallet', 'QR verification (later phase)'] },
  { id: 'member-payments', portal: 'member', path: 'payments', label: 'Payments', icon: CreditCard, group: 'Membership',
    description: 'Your payments and receipts.',
    planned: ['Payment history', 'Download receipts', 'Pay dues online (later phase)'] },
  { id: 'member-attendance', portal: 'member', path: 'attendance', label: 'Attendance', icon: CalendarCheck, group: 'Membership',
    description: 'Your check-ins and streaks.',
    planned: ['Monthly calendar of visits', 'Current and best streak', 'Average session length'] },
  { id: 'member-workouts', portal: 'member', path: 'workouts', label: 'Workout', icon: Dumbbell, group: 'Training', flag: 'workouts',
    description: 'Routines, weekly schedule, workout logging and records.',
    planned: [] },
  { id: 'member-exercises', portal: 'member', path: 'exercises', label: 'Exercise Library', icon: LibraryBig, group: 'Training', flag: 'workouts',
    description: 'How to perform each exercise.',
    planned: ['Licensed demo videos (later phase)'] },
  { id: 'member-progress', portal: 'member', path: 'progress', label: 'Progress', icon: Ruler, group: 'Training', flag: 'bodyProgress',
    description: 'Weight, measurements, goals and private photos.',
    planned: [] },
  { id: 'member-nutrition', portal: 'member', path: 'nutrition', label: 'Nutrition', icon: Apple, group: 'Nutrition', flag: 'nutrition',
    description: 'Food diary with calories, macros and water.',
    planned: [] },
  { id: 'member-calories', portal: 'member', path: 'calories', label: 'Calories & Targets', icon: Flame, group: 'Nutrition', flag: 'calorieTargets',
    description: 'Weekly summary, your targets and an energy estimate.',
    planned: ['Calories burned from workouts (later phase)'] },
  { id: 'member-meal-plan', portal: 'member', path: 'meal-plan', label: 'Meal Planner', icon: UtensilsCrossed, group: 'Nutrition', flag: 'nutrition',
    description: 'Plan meals for the week to hit your targets.',
    planned: ['Shopping list (later phase)'] },
  { id: 'member-water', portal: 'member', path: 'water', label: 'Hydration', icon: Droplet, group: 'Nutrition', flag: 'waterTracker',
    description: 'Daily water intake.',
    planned: ['Reminders (later phase)'] },
  { id: 'member-assistant', portal: 'member', path: 'assistant', label: 'Fitness Assistant', icon: Bot, group: 'Assistant', flag: 'aiAssistant',
    description: 'Questions about training and nutrition (demo answers for now).',
    planned: ['AI integration through a secure server (later phase)'] },
  { id: 'member-notifications', portal: 'member', path: 'notifications', label: 'Notifications', icon: Bell, group: 'Account',
    description: 'Announcements and updates about your membership.', planned: [] },
  { id: 'member-profile', portal: 'member', path: 'profile', label: 'Profile', icon: UserRound, group: 'Account',
    description: 'Your details, goals and preferences.',
    planned: ['Personal details and photo', 'Fitness goal', 'Emergency contact', 'Notification preferences'] },
]

/** Every module of a portal, enabled or not (routes exist for all; see ModuleGate). */
export function getAllModules(portal: Portal): AppModule[] {
  return allModules.filter((module) => module.portal === portal)
}

/** Enabled modules for a portal, in navigation order. Pass the live flags from settings. */
export function getModules(portal: Portal, flags: FeatureFlags): AppModule[] {
  return allModules.filter((module) => module.portal === portal && isFeatureEnabled(flags, module.flag))
}

export function getModule(id: string): AppModule | undefined {
  return allModules.find((module) => module.id === id)
}

/** Absolute URL of a module, e.g. '/owner/members'. */
export function modulePath(module: AppModule): string {
  return module.path ? `/${module.portal}/${module.path}` : `/${module.portal}`
}

/** Groups modules by their `group`, keeping first-seen order. */
export function groupModules(modules: AppModule[]): { group: string; modules: AppModule[] }[] {
  const groups = new Map<string, AppModule[]>()
  for (const module of modules) groups.set(module.group, [...(groups.get(module.group) ?? []), module])
  return [...groups].map(([group, items]) => ({ group, modules: items }))
}

/** Member bottom tabs on phones, in order. Other member pages map to the closest tab. */
export const MEMBER_TAB_IDS = ['member-home', 'member-workouts', 'member-nutrition', 'member-membership', 'member-profile'] as const

export const portalLabels: Record<Portal, string> = {
  owner: 'Owner portal',
  member: 'Member portal',
}

/** Owner bottom tabs on phones (the fifth tab, More, opens the full navigation). */
export const OWNER_TAB_IDS = ['owner-dashboard', 'owner-members', 'owner-attendance', 'owner-payments'] as const

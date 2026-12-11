import { createBrowserRouter, type RouteObject } from 'react-router'
import { LoadingState } from '@/components/ui'
import { getAllModules } from '@/config/modules'
import { HomeRedirect, RequirePortal } from '@/features/auth'
import { ModuleGate } from '@/layouts/shared/ModuleGate'
import { RootLayout } from '@/layouts/RootLayout'
import { ModulePlaceholderPage } from '@/pages/ModulePlaceholderPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PortalSelectPage } from '@/pages/PortalSelectPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'
import type { Portal } from '@/types/navigation'

/**
 * All routes.
 *
 * Every module in the registry gets a route wrapped in <ModuleGate>. When the owner
 * switches a module off in Settings, its link disappears from navigation and its URL
 * shows a "module turned off" page instead (routes are created once at startup, so the
 * gate checks the live flag on each render).
 *
 * Built modules load their page lazily; anything not built yet shows the
 * registry placeholder. Each portal's code is a separate download.
 */

type LazyPage = () => Promise<{ Component: React.ComponentType }>

const pages: Record<string, { lazy: LazyPage }> = {
  'owner-analytics': { lazy: async () => ({ Component: (await import('@/pages/owner/AnalyticsPage')).AnalyticsPage }) },
  'owner-members': { lazy: async () => ({ Component: (await import('@/pages/owner/MembersPage')).MembersPage }) },
  'owner-plans': { lazy: async () => ({ Component: (await import('@/pages/owner/PlansPage')).PlansPage }) },
  'owner-attendance': { lazy: async () => ({ Component: (await import('@/pages/owner/AttendancePage')).AttendancePage }) },
  'owner-payments': { lazy: async () => ({ Component: (await import('@/pages/owner/PaymentsPage')).PaymentsPage }) },
  'owner-expenses': { lazy: async () => ({ Component: (await import('@/pages/owner/ExpensesPage')).ExpensesPage }) },
  'owner-trainers': { lazy: async () => ({ Component: (await import('@/pages/owner/TrainersPage')).TrainersPage }) },
  'owner-fitness-plans': { lazy: async () => ({ Component: (await import('@/pages/owner/FitnessPlansPage')).FitnessPlansPage }) },
  'owner-announcements': { lazy: async () => ({ Component: (await import('@/pages/owner/AnnouncementsPage')).AnnouncementsPage }) },
  'owner-automations': { lazy: async () => ({ Component: (await import('@/pages/owner/AutomationsPage')).AutomationsPage }) },
  'owner-settings': { lazy: async () => ({ Component: (await import('@/pages/owner/SettingsPage')).SettingsPage }) },
  'member-membership': { lazy: async () => ({ Component: (await import('@/pages/member/MembershipPage')).MembershipPage }) },
  'member-card': { lazy: async () => ({ Component: (await import('@/pages/member/MembershipCardPage')).MembershipCardPage }) },
  'member-payments': { lazy: async () => ({ Component: (await import('@/pages/member/MemberPaymentsPage')).MemberPaymentsPage }) },
  'member-attendance': { lazy: async () => ({ Component: (await import('@/pages/member/MemberAttendancePage')).MemberAttendancePage }) },
  'member-notifications': { lazy: async () => ({ Component: (await import('@/pages/member/MemberNotificationsPage')).MemberNotificationsPage }) },
  'member-profile': { lazy: async () => ({ Component: (await import('@/pages/member/MemberProfilePage')).MemberProfilePage }) },
  'member-nutrition': { lazy: async () => ({ Component: (await import('@/pages/member/NutritionPage')).NutritionPage }) },
  'member-calories': { lazy: async () => ({ Component: (await import('@/pages/member/CaloriesPage')).CaloriesPage }) },
  'member-water': { lazy: async () => ({ Component: (await import('@/pages/member/WaterPage')).WaterPage }) },
  'member-meal-plan': { lazy: async () => ({ Component: (await import('@/pages/member/MealPlanPage')).MealPlanPage }) },
  'member-workouts': { lazy: async () => ({ Component: (await import('@/pages/member/WorkoutsPage')).WorkoutsPage }) },
  'member-exercises': { lazy: async () => ({ Component: (await import('@/pages/member/ExercisesPage')).ExercisesPage }) },
  'member-progress': { lazy: async () => ({ Component: (await import('@/pages/member/BodyProgressPage')).BodyProgressPage }) },
  'member-assistant': { lazy: async () => ({ Component: (await import('@/pages/member/AssistantPage')).AssistantPage }) },
}

/** Extra pages that live under a module, e.g. /owner/members/:memberId. */
const subRoutes: Record<string, RouteObject[]> = {
  'owner-members': [{ path: ':memberId', lazy: async () => ({ Component: (await import('@/pages/owner/MemberProfilePage')).MemberProfilePage }) }],
  'owner-payments': [{ path: ':paymentId/receipt', lazy: async () => ({ Component: (await import('@/pages/owner/ReceiptPage')).ReceiptPage }) }],
  'member-payments': [
    { path: 'pay/:membershipId', lazy: async () => ({ Component: (await import('@/pages/member/MemberPayPage')).MemberPayPage }) },
    { path: ':paymentId/receipt', lazy: async () => ({ Component: (await import('@/pages/member/MemberReceiptPage')).MemberReceiptPage }) },
  ],
  'member-workouts': [
    { path: 'routines/new', lazy: async () => ({ Component: (await import('@/pages/member/RoutineEditorPage')).RoutineEditorPage }) },
    { path: 'routines/:routineId', lazy: async () => ({ Component: (await import('@/pages/member/RoutineEditorPage')).RoutineEditorPage }) },
    { path: 'session/:sessionId', lazy: async () => ({ Component: (await import('@/pages/member/WorkoutSessionPage')).WorkoutSessionPage }) },
  ],
}

function moduleRoutes(portal: Portal): RouteObject[] {
  return getAllModules(portal)
    .filter((module) => module.path !== '')
    .map((module) => {
      const page = pages[module.id]
      return {
        path: module.path,
        element: <ModuleGate module={module} />,
        children: [
          page ? { index: true, lazy: page.lazy } : { index: true, element: <ModulePlaceholderPage module={module} /> },
          ...(subRoutes[module.id] ?? []),
        ],
      }
    })
}

const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <LoadingState />,
    children: [
      { index: true, element: <HomeRedirect demo={<PortalSelectPage />} /> },
      // Sign-in screens (real backend only; in demo mode they redirect to the portal picker).
      { path: 'login', lazy: async () => ({ Component: (await import('@/pages/auth/AuthPages')).LoginPage }) },
      { path: 'signup', lazy: async () => ({ Component: (await import('@/pages/auth/AuthPages')).SignUpPage }) },
      { path: 'forgot-password', lazy: async () => ({ Component: (await import('@/pages/auth/AuthPages')).ForgotPasswordPage }) },
      { path: 'reset-password', lazy: async () => ({ Component: (await import('@/pages/auth/AuthPages')).ResetPasswordPage }) },
      {
        path: 'owner',
        element: <RequirePortal portal="owner" />,
        children: [
          {
            lazy: async () => ({ Component: (await import('@/layouts/owner/OwnerLayout')).OwnerLayout }),
            children: [
              { index: true, lazy: async () => ({ Component: (await import('@/pages/owner/OwnerDashboardPage')).OwnerDashboardPage }) },
              ...moduleRoutes('owner'),
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
      {
        path: 'member',
        element: <RequirePortal portal="member" />,
        children: [
          {
            lazy: async () => ({ Component: (await import('@/layouts/member/MemberLayout')).MemberLayout }),
            children: [
              { index: true, lazy: async () => ({ Component: (await import('@/pages/member/MemberHomePage')).MemberHomePage }) },
              ...moduleRoutes('member'),
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
      // Development-only UI catalogue. `import.meta.env.DEV` is false in production
      // builds, so this route and its code are removed entirely.
      ...(import.meta.env.DEV
        ? [{ path: 'dev/components', lazy: async () => ({ Component: (await import('@/pages/dev/ComponentsPage')).ComponentsPage }) }]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const router = createBrowserRouter(routes)

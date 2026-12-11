import { useMemo } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { getModules, MEMBER_TAB_IDS, modulePath } from '@/config/modules'
import { NotificationBell } from '@/features/member-app'
import { ThemeToggle } from '@/features/theme'
import { useSettings } from '@/store/settings'
import type { AppModule } from '@/types/navigation'
import { ModuleNav } from '../shared/ModuleNav'
import { SkipLink } from '../shared/SkipLink'
import { MemberTabBar } from './MemberTabBar'

/**
 * Frame for every member page, designed like a native fitness app:
 *   phone (< 768px):  slim header with the notification bell, five bottom tabs
 *                     (Home, Nutrition, Workout, Progress, Profile). Membership,
 *                     payments and attendance open from Home and Profile.
 *   tablet / desktop: sidebar with every feature, wider content area.
 */
export function MemberLayout() {
  const { features } = useSettings()
  const memberModules = useMemo(() => getModules('member', features), [features])
  // In MEMBER_TAB_IDS order; tabs whose module is switched off by a feature flag are skipped.
  const tabModules = useMemo(() => MEMBER_TAB_IDS.flatMap((id) => memberModules.filter((module) => module.id === id)), [memberModules])
  const { pathname } = useLocation()
  const activeTabId = activeTab(pathname, memberModules)

  return (
    <div className="flex min-h-dvh">
      <SkipLink />

      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card md:flex print:hidden">
        <div className="flex h-16 items-center px-4">
          <BrandMark subtitle="Member app" />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <ModuleNav modules={memberModules} label="Member navigation" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 bg-background/85 px-4 backdrop-blur-md md:h-16 md:border-b md:px-8 print:hidden">
          <Link to="/member" className="rounded-lg md:hidden" aria-label="Member home">
            <BrandMark />
          </Link>
          <span className="hidden md:block" />
          <div className="flex items-center gap-1">
            <div className="hidden md:block">
              <ThemeToggle />
            </div>
            <NotificationBell />
          </div>
        </header>

        <main id="main" tabIndex={-1} className="@container mx-auto w-full max-w-5xl flex-1 px-4 pt-3 pb-32 outline-none md:px-8 md:pt-8 md:pb-12">
          <Outlet />
        </main>
      </div>

      <MemberTabBar tabs={tabModules} activeTabId={activeTabId} />
    </div>
  )
}

/** Which bottom tab a page belongs to, so the tab bar always shows where you are. */
function activeTab(pathname: string, modules: AppModule[]): string | null {
  const module = [...modules]
    .filter((item) => item.path !== '')
    .sort((a, b) => b.path.length - a.path.length)
    .find((item) => pathname === modulePath(item) || pathname.startsWith(`${modulePath(item)}/`))
  if (!module) return pathname === '/member' ? 'member-home' : null
  if ((MEMBER_TAB_IDS as readonly string[]).includes(module.id)) return module.id
  switch (module.group) {
    case 'Nutrition':
      return 'member-nutrition'
    case 'Training':
      return 'member-workouts'
    case 'Membership':
    case 'Account':
      return 'member-profile'
    default:
      return null
  }
}

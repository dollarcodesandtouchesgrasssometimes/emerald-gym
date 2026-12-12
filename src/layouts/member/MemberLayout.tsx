import { useMemo } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { getModules, MEMBER_TAB_IDS, modulePath } from '@/config/modules'
import { NotificationBell } from '@/features/member-app'
import { ThemeToggle } from '@/features/theme'
import { useSettings } from '@/store/settings'
import type { AppModule } from '@/types/navigation'
import { moduleForPath } from '../shared/active-module'
import { ModuleNav } from '../shared/ModuleNav'
import { SkipLink } from '../shared/SkipLink'
import { TabBar } from '../shared/TabBar'

/**
 * Frame for every member page, designed like a native fitness app:
 *   phone (< 768px):  slim header with the notification bell and a floating pill tab bar
 *                     (Home, Workout, Nutrition, Membership, Profile).
 *   tablet / desktop: grouped sidebar with every feature, wider content area.
 */
export function MemberLayout() {
  const { features } = useSettings()
  const memberModules = useMemo(() => getModules('member', features), [features])
  // In MEMBER_TAB_IDS order; tabs whose module is switched off by a feature flag are skipped.
  const tabs = useMemo(
    () => MEMBER_TAB_IDS.flatMap((id) => memberModules.filter((module) => module.id === id)).map((module) => ({ id: module.id, label: module.label, icon: module.icon, to: modulePath(module) })),
    [memberModules],
  )
  const { pathname } = useLocation()

  return (
    <div className="flex min-h-dvh">
      <SkipLink />

      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border/60 bg-card/40 md:flex print:hidden">
        <div className="flex h-20 items-center px-5">
          <BrandMark subtitle="Member" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <ModuleNav modules={memberModules} label="Member navigation" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-3 bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:h-[calc(4.5rem+env(safe-area-inset-top))] md:px-8 print:hidden">
          <Link to="/member" className="grid min-h-11 min-w-11 place-items-center rounded-lg md:hidden" aria-label="Member home">
            <BrandMark compact />
          </Link>
          <span className="hidden md:block" />
          <div className="flex items-center gap-1">
            <span className="md:hidden"><ThemeToggle compact /></span>
            <span className="hidden md:block"><ThemeToggle /></span>
            <NotificationBell />
          </div>
        </header>

        <main id="main" tabIndex={-1} className="@container mx-auto w-full max-w-5xl flex-1 px-4 pt-2 pb-[calc(7.5rem+env(safe-area-inset-bottom))] outline-none md:px-8 md:pt-6 md:pb-12">
          <Outlet />
        </main>
      </div>

      <TabBar items={tabs} activeId={activeTab(pathname, memberModules)} label="Member tabs" />
    </div>
  )
}

/** Which bottom tab a page belongs to, so the tab bar always shows where you are. */
function activeTab(pathname: string, modules: AppModule[]): string | null {
  const module = moduleForPath(pathname, modules)
  if (!module) return null
  if ((MEMBER_TAB_IDS as readonly string[]).includes(module.id)) return module.id
  const byGroup: Record<string, string> = { Nutrition: 'member-nutrition', Training: 'member-workouts', Membership: 'member-membership', Account: 'member-profile', Today: 'member-home' }
  return byGroup[module.group] ?? null
}

import { House, LayoutGrid } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { Drawer } from '@/components/ui'
import { getModules, modulePath, OWNER_TAB_IDS } from '@/config/modules'
import { useSettings } from '@/store/settings'
import { moduleForPath } from '../shared/active-module'
import { ModuleNav } from '../shared/ModuleNav'
import { SkipLink } from '../shared/SkipLink'
import { TabBar, type TabBarItem } from '../shared/TabBar'
import { OwnerHeader } from './OwnerHeader'
import { OwnerSidebar } from './OwnerSidebar'

const tabLabels: Record<string, string> = { 'owner-dashboard': 'Home', 'owner-payments': 'Finance' }

/**
 * Frame for every owner page. Desktop-first:
 *   tablet / desktop (>= 768px): grouped sidebar + slim header + wide content
 *   phone (< 768px):             floating tabs (Home, Members, Attendance, Finance, More);
 *                                More opens the full grouped navigation in a drawer.
 */
export function OwnerLayout() {
  const [isNavigationOpen, setNavigationOpen] = useState(false)
  const { features } = useSettings()
  const ownerModules = useMemo(() => getModules('owner', features), [features])
  const { pathname } = useLocation()
  const closeNavigation = () => setNavigationOpen(false)

  const current = moduleForPath(pathname, ownerModules)
  const tabIds = OWNER_TAB_IDS as readonly string[]
  const tabs: TabBarItem[] = [
    ...ownerModules
      .filter((module) => tabIds.includes(module.id))
      .map((module) => ({ id: module.id, label: tabLabels[module.id] ?? module.label, icon: module.id === 'owner-dashboard' ? House : module.icon, to: modulePath(module) })),
    { id: 'more', label: 'More', icon: LayoutGrid, onSelect: () => setNavigationOpen(true) },
  ]
  const activeId = current && tabIds.includes(current.id) ? current.id : 'more'

  return (
    <div className="flex min-h-dvh">
      <SkipLink />
      <OwnerSidebar modules={ownerModules} />

      <div className="flex min-w-0 flex-1 flex-col">
        <OwnerHeader />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[90rem] flex-1 px-4 pt-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))] outline-none md:px-8 md:pb-10 lg:px-10 lg:pt-8">
          <Outlet />
        </main>
      </div>

      <TabBar items={tabs} activeId={activeId} label="Owner tabs" />

      <Drawer open={isNavigationOpen} onClose={closeNavigation} title="Navigation" side="left" hideTitle>
        <div className="mb-6 px-1">
          <BrandMark subtitle="Owner portal" />
        </div>
        <ModuleNav modules={ownerModules} label="Owner navigation" onNavigate={closeNavigation} />
      </Drawer>
    </div>
  )
}

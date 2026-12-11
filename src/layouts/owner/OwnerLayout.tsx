import { useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { Drawer } from '@/components/ui'
import { getModules } from '@/config/modules'
import { useSettings } from '@/store/settings'
import { ModuleNav } from '../shared/ModuleNav'
import { SkipLink } from '../shared/SkipLink'
import { OwnerHeader } from './OwnerHeader'
import { OwnerSidebar } from './OwnerSidebar'


/**
 * Frame for every owner page. Desktop-first:
 *   tablet / desktop (>= 768px): sidebar + header + wide content
 *   phone (< 768px):             header with a menu button that opens the navigation drawer
 */
export function OwnerLayout() {
  const [isNavigationOpen, setNavigationOpen] = useState(false)
  const { features } = useSettings()
  const ownerModules = useMemo(() => getModules('owner', features), [features])
  const closeNavigation = () => setNavigationOpen(false)

  return (
    <div className="flex min-h-dvh">
      <SkipLink />
      <OwnerSidebar modules={ownerModules} />

      <div className="flex min-w-0 flex-1 flex-col">
        <OwnerHeader onOpenNavigation={() => setNavigationOpen(true)} />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 outline-none md:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <Drawer open={isNavigationOpen} onClose={closeNavigation} title="Navigation" side="left" hideTitle>
        <div className="mb-5 px-1">
          <BrandMark subtitle="Owner portal" />
        </div>
        <ModuleNav modules={ownerModules} label="Owner navigation" onNavigate={closeNavigation} />
      </Drawer>
    </div>
  )
}

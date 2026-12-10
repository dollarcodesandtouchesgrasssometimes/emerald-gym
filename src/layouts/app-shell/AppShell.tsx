import { useEffect, type ReactNode } from 'react'
import { brand } from '@/config/brand'
import { mainNavigation } from '@/config/navigation'
import { Header } from './Header'
import { MobileNav } from './MobileNav'
import { Sidebar } from './Sidebar'

interface AppShellProps {
  /** Page title, shown in the header and the browser tab. */
  title: string
  /** Which navigation item is the current page. */
  activeNavId: string
  children: ReactNode
}

/**
 * The frame around every page.
 *
 *   phone (< 768px):   header on top, content, tab bar fixed at the bottom
 *   tablet / desktop:  sidebar on the left, header + content on the right
 */
export function AppShell({ title, activeNavId, children }: AppShellProps) {
  useEffect(() => {
    document.title = `${title} · ${brand.name}`
  }, [title])

  return (
    <div className="flex min-h-dvh">
      <Sidebar items={mainNavigation} activeItemId={activeNavId} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header title={title} />
        {/* Bottom padding on phones keeps content clear of the fixed tab bar. */}
        <main className="flex-1 px-4 pt-6 pb-24 md:px-6 md:pb-8 lg:px-8">{children}</main>
      </div>

      <MobileNav items={mainNavigation} activeItemId={activeNavId} />
    </div>
  )
}

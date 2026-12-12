import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'

export interface TabBarItem {
  id: string
  label: string
  icon: LucideIcon
  /** A link target, or a button action (e.g. "More" opening the navigation drawer). */
  to?: string
  onSelect?: () => void
}

/**
 * Floating pill tab bar for phones (hidden from 768px up, where the sidebar shows).
 * The active tab grows into a filled pill; every tab keeps a visible text label.
 */
export function TabBar({ items, activeId, label }: { items: TabBarItem[]; activeId: string | null; label: string }) {
  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-30 px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.75rem,env(safe-area-inset-bottom))] select-none md:hidden print:hidden">
      <ul className="glass mx-auto flex max-w-md items-center justify-between gap-1 rounded-full border border-border/70 p-1.5 shadow-lift">
        {items.map((item) => {
          const isActive = item.id === activeId
          const className = cn(
            'flex h-12 w-full min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[0.72rem] font-semibold transition-[background-color,color] duration-250 ease-out-soft',
            isActive ? 'bg-highlight px-3 text-background' : 'text-muted-foreground hover:text-foreground',
          )
          const content = (
            <>
              <item.icon className="size-5 shrink-0" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
              <span className={isActive ? 'truncate' : 'sr-only'}>{item.label}</span>
            </>
          )
          return (
            <li key={item.id} className={cn('flex min-w-0 flex-1', isActive && 'flex-[2.2]')}>
              {item.to ? (
                <Link to={item.to} aria-current={isActive ? 'page' : undefined} className={className}>
                  {content}
                </Link>
              ) : (
                <button type="button" onClick={item.onSelect} className={className}>
                  {content}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

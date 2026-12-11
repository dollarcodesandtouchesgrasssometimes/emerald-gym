import { Link } from 'react-router'
import { modulePath } from '@/config/modules'
import { cn } from '@/lib/cn'
import type { AppModule } from '@/types/navigation'

interface MemberTabBarProps {
  tabs: AppModule[]
  /** Highlighted tab; sub-pages map to their tab (e.g. Payments -> Profile). */
  activeTabId: string | null
}

/** Bottom tab bar for phones and small tablets. Hidden from 768px up, where the sidebar shows. */
export function MemberTabBar({ tabs, activeTabId }: MemberTabBarProps) {
  return (
    <nav
      aria-label="Member tabs"
      className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden print:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((module) => {
          const isActive = module.id === activeTabId
          return (
            <li key={module.id}>
              <Link
                to={modulePath(module)}
                aria-current={isActive ? 'page' : undefined}
                className={cn('group flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold', isActive ? 'text-primary' : 'text-muted-foreground')}
              >
                <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive ? 'bg-primary/15' : 'group-hover:bg-muted')}>
                  <module.icon className={cn('size-5 transition-transform', isActive && 'motion-safe:scale-110')} aria-hidden="true" />
                </span>
                <span className="max-w-full truncate px-1">{shortLabel(module.label)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** "Workout Planner" -> "Workout" style short labels for the cramped tab bar. */
function shortLabel(label: string): string {
  const shortLabels: Record<string, string> = {
    'Workout Planner': 'Workout',
    'Nutrition Tracker': 'Nutrition',
    'Body Progress': 'Progress',
  }
  return shortLabels[label] ?? label
}

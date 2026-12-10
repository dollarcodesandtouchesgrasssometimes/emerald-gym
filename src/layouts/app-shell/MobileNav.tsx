import type { NavItem } from '@/types/navigation'

interface MobileNavProps {
  items: readonly NavItem[]
  activeItemId: string
}

/** Bottom tab bar for phones. Hidden from the `md` breakpoint (768px) up, where the sidebar shows. */
export function MobileNav({ items, activeItemId }: MobileNavProps) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ id, label, icon: Icon, isAvailable }) => {
          const isActive = id === activeItemId
          return (
            <li key={id}>
              <button
                type="button"
                disabled={!isAvailable}
                aria-current={isActive ? 'page' : undefined}
                title={isAvailable ? label : `${label} (coming soon)`}
                className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[0.7rem] font-medium ${
                  isActive ? 'text-primary' : 'text-muted-foreground'
                } disabled:opacity-50`}
              >
                <Icon className="size-5" aria-hidden="true" />
                <span className="max-w-full truncate px-1">{label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

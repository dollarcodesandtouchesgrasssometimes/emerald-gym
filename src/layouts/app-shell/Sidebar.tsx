import { BrandMark } from '@/components/BrandMark'
import { brand } from '@/config/brand'
import type { NavItem } from '@/types/navigation'

interface SidebarProps {
  items: readonly NavItem[]
  activeItemId: string
}

/** Left navigation for tablet and desktop. Hidden on phones, where MobileNav takes over. */
export function Sidebar({ items, activeItemId }: SidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card md:flex">
      <div className="flex h-16 items-center border-b px-4">
        <BrandMark showTagline />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {items.map(({ id, label, icon: Icon, isAvailable }) => {
            const isActive = id === activeItemId
            return (
              <li key={id}>
                {/* Real links arrive with routing. Until then, buttons keep this accessible without fake URLs. */}
                <button
                  type="button"
                  disabled={!isAvailable}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground enabled:hover:bg-muted enabled:hover:text-foreground'
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                  <span className="flex-1 text-left">{label}</span>
                  {!isAvailable && (
                    <span className="rounded-full border px-1.5 py-0.5 text-[0.65rem] uppercase tracking-wide">
                      Soon
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <p className="border-t px-4 py-3 text-xs text-muted-foreground">by {brand.publisher}</p>
    </aside>
  )
}

import { NavLink } from 'react-router'
import { groupModules, modulePath } from '@/config/modules'
import { cn } from '@/lib/cn'
import type { AppModule } from '@/types/navigation'

interface ModuleNavProps {
  modules: AppModule[]
  /** Accessible name, e.g. "Owner navigation". */
  label: string
  /** Called after a link is chosen, e.g. to close a drawer. */
  onNavigate?: () => void
}

/** Grouped list of module links. Shared by both portals' sidebars and drawers. */
export function ModuleNav({ modules, label, onNavigate }: ModuleNavProps) {
  return (
    <nav aria-label={label} className="space-y-6">
      {groupModules(modules).map(({ group, modules: items }) => (
        <div key={group}>
          <p className="mb-1.5 px-3 text-[0.65rem] font-semibold tracking-[0.18em] text-muted-foreground/80 uppercase">{group}</p>
          <ul className="space-y-0.5">
            {items.map((module) => (
              <li key={module.id}>
                <NavLink
                  to={modulePath(module)}
                  end={module.path === ''}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.9rem] font-medium transition-colors duration-200',
                      isActive ? 'bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className={cn('absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary transition-opacity duration-200', isActive ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                      <module.icon className={cn('size-[1.15rem] shrink-0', isActive && 'text-primary')} strokeWidth={1.75} aria-hidden="true" />
                      {module.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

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
    <nav aria-label={label} className="space-y-5">
      {groupModules(modules).map(({ group, modules: items }) => (
        <div key={group}>
          <p className="mb-1 px-3 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">{group}</p>
          <ul className="space-y-0.5">
            {items.map((module) => (
              <li key={module.id}>
                <NavLink
                  to={modulePath(module)}
                  end={module.path === ''}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  <module.icon className="size-4.5 shrink-0" aria-hidden="true" />
                  {module.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

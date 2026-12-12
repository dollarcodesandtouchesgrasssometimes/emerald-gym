import { BrandMark } from '@/components/BrandMark'
import { brand } from '@/config/brand'
import type { AppModule } from '@/types/navigation'
import { ModuleNav } from '../shared/ModuleNav'

/**
 * Persistent grouped navigation from 768px up. Always rendered in the dark palette (the
 * `dark` class re-scopes the tokens), so the frame stays premium in light mode too.
 */
export function OwnerSidebar({ modules }: { modules: AppModule[] }) {
  return (
    <aside className="dark sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-background text-foreground md:flex print:hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_0%_0%,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_60%)]" aria-hidden="true" />
      <div className="relative flex h-20 items-center px-5">
        <BrandMark subtitle="Owner portal" />
      </div>
      <div className="relative flex-1 overflow-y-auto px-3 pb-4">
        <ModuleNav modules={modules} label="Owner navigation" />
      </div>
      <p className="relative px-5 py-4 text-[0.7rem] text-muted-foreground">Powered by {brand.publisher}</p>
    </aside>
  )
}

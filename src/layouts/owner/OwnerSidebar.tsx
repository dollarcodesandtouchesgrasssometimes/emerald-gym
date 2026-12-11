import { BrandMark } from '@/components/BrandMark'
import { brand } from '@/config/brand'
import type { AppModule } from '@/types/navigation'
import { ModuleNav } from '../shared/ModuleNav'

/** Persistent left navigation from the tablet breakpoint (768px) up. */
export function OwnerSidebar({ modules }: { modules: AppModule[] }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card md:flex lg:w-64 print:hidden">
      <div className="flex h-16 items-center border-b px-4">
        <BrandMark subtitle="Owner portal" />
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        <ModuleNav modules={modules} label="Owner navigation" />
      </div>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground">by {brand.publisher}</p>
    </aside>
  )
}

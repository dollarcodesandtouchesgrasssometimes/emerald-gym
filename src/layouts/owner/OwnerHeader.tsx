import { Menu } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui'
import { ThemeToggle } from '@/features/theme'

interface OwnerHeaderProps {
  onOpenNavigation: () => void
}

/** Top bar. On phones it holds the menu button and brand; on larger screens the sidebar has them. */
export function OwnerHeader({ onOpenNavigation }: OwnerHeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-background/90 px-4 backdrop-blur md:px-6 print:hidden">
      <div className="flex items-center gap-2 md:hidden">
        <Button variant="ghost" size="icon" aria-label="Open navigation" onClick={onOpenNavigation}>
          <Menu aria-hidden="true" />
        </Button>
        <BrandMark />
      </div>
      <p className="hidden text-sm text-muted-foreground md:block">Owner portal</p>
      <div className="flex items-center gap-3">
        <ThemeToggle />
        {/* Placeholder identity until authentication exists. */}
        <span
          className="hidden size-9 place-items-center rounded-full bg-muted text-sm font-semibold sm:grid"
          title="Gym owner (demo)"
          aria-label="Signed in as gym owner (demo)"
        >
          GO
        </span>
      </div>
    </header>
  )
}

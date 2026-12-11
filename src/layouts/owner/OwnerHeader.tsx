import { LogOut, Menu } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { ThemeToggle } from '@/features/theme'
import { signOut, useAuth } from '@/services/auth'

interface OwnerHeaderProps {
  onOpenNavigation: () => void
}

/** Top bar. On phones it holds the menu button and brand; on larger screens the sidebar has them. */
export function OwnerHeader({ onOpenNavigation }: OwnerHeaderProps) {
  const auth = useAuth()
  const name = auth.status === 'ready' ? auth.profile.displayName || auth.profile.email : 'Gym owner (demo)'
  const initials = usesSupabase ? name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('') : 'GO'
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
        <span className="hidden size-9 place-items-center rounded-full bg-muted text-sm font-semibold sm:grid" title={name} aria-label={`Signed in as ${name}`}>
          {initials}
        </span>
        {usesSupabase && (
          <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />
          </Button>
        )}
      </div>
    </header>
  )
}

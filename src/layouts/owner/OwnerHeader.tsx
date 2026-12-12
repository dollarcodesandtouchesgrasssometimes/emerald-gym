import { LogOut } from 'lucide-react'
import { Link } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { Button } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { ThemeToggle } from '@/features/theme'
import { signOut, useAuth } from '@/services/auth'

/** Slim top bar: brand on phones (the sidebar has it on larger screens), date, theme and account. */
export function OwnerHeader() {
  const auth = useAuth()
  const name = auth.status === 'ready' ? auth.profile.displayName || auth.profile.email : 'Gym owner (demo)'
  const initials = usesSupabase ? name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('') : 'GO'
  return (
    <header className="sticky top-0 z-20 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between gap-3 bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:h-[calc(4.5rem+env(safe-area-inset-top))] md:px-8 lg:px-10 print:hidden">
      <Link to="/owner" className="flex min-h-11 items-center rounded-lg md:hidden" aria-label="Owner home">
        <BrandMark />
      </Link>
      <span className="hidden md:block" />
      <div className="flex items-center gap-2">
        <span className="sm:hidden"><ThemeToggle compact /></span>
        <span className="hidden sm:block"><ThemeToggle /></span>
        <span className="grid size-9 place-items-center rounded-full border bg-card font-display text-xs font-bold tracking-wide" title={name} aria-label={`Signed in as ${name}`}>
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

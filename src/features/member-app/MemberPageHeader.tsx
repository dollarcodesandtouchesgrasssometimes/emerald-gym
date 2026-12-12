import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useSettings } from '@/store/settings'

interface MemberPageHeaderProps {
  title: string
  /** Shown above the title on sub-pages, e.g. back to Payments. */
  back?: { to: string; label: string }
  description?: ReactNode
  actions?: ReactNode
}

/** Large, app-style page title for member screens. Also sets the browser tab title. */
export function MemberPageHeader({ title, back, description, actions }: MemberPageHeaderProps) {
  const { profile } = useSettings()
  return (
    <header className="mb-5 space-y-1 print:hidden">
      <title>{`${title} · ${profile.displayName}`}</title>
      {back && (
        <Link to={back.to} className="-ml-1 inline-flex min-h-10 items-center gap-0.5 rounded-md pr-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-5" aria-hidden="true" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="font-display text-[clamp(1.6rem,8vw,1.9rem)] leading-tight font-semibold tracking-tight sm:text-4xl">{title}</h1>
          {description && <p className="mt-1 text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  )
}

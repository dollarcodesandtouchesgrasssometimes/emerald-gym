import { ArrowRight, Building2, Dumbbell, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { brand } from '@/config/brand'
import { ThemeToggle } from '@/features/theme'

/**
 * Entry page while there is no sign-in: pick which portal to preview.
 * With real authentication, `/` will send each user straight to their own portal.
 */
export function PortalSelectPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-2.5rem)] max-w-3xl flex-col px-4 py-6">
      <title>{brand.name}</title>
      <div className="flex items-center justify-between">
        <BrandMark subtitle={brand.tagline} />
        <ThemeToggle />
      </div>

      <main id="main" className="my-auto py-12">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Choose a portal</h1>
        <p className="mt-2 text-muted-foreground">Sign-in is not built yet. Pick a portal to preview it with sample data.</p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <PortalLink to="/owner" icon={Building2} title="Gym owner" description="Members, payments, attendance and business insights." />
          <PortalLink to="/member" icon={Dumbbell} title="Gym member" description="Membership, workouts, nutrition and progress." />
        </div>
      </main>
    </div>
  )
}

interface PortalLinkProps {
  to: string
  icon: LucideIcon
  title: string
  description: string
}

function PortalLink({ to, icon: Icon, title, description }: PortalLinkProps) {
  return (
    <Link to={to} className="group rounded-xl border bg-card p-5 transition-colors hover:border-primary">
      <Icon className="size-6 text-primary" aria-hidden="true" />
      <span className="mt-4 flex items-center gap-2 text-lg font-semibold">
        {title}
        <ArrowRight className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
      <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
    </Link>
  )
}

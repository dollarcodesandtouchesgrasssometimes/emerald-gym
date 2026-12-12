import { ArrowUpRight, Building2, Dumbbell, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { AuthFrame } from '@/features/auth'

/**
 * Entry page in demo mode (no sign-in): pick which portal to preview with sample data.
 * With the real backend, `/` sends each user straight to their own portal.
 */
export function PortalSelectPage() {
  return (
    <AuthFrame title="Choose a portal" description="Demo mode with fictional sample data. Pick a portal to preview it.">
      <div className="grid gap-3">
        <PortalLink to="/owner" icon={Building2} title="Gym owner" description="Members, payments, attendance and revenue." />
        <PortalLink to="/member" icon={Dumbbell} title="Gym member" description="Membership, workouts, nutrition and progress." />
      </div>
    </AuthFrame>
  )
}

function PortalLink({ to, icon: Icon, title, description }: { to: string; icon: LucideIcon; title: string; description: string }) {
  return (
    <Link to={to} className="group flex items-center gap-4 rounded-2xl border bg-background/50 p-4 transition-colors duration-200 hover:border-primary hover:bg-background/70">
      <Icon className="size-6 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-display font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      <ArrowUpRight className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:text-primary motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" aria-hidden="true" />
    </Link>
  )
}

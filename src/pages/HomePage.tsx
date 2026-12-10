import { CircleCheck, Layers, Palette, Smartphone, SunMoon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { brand } from '@/config/brand'
import { useTheme } from '@/features/theme'

/**
 * Temporary home screen. It confirms the foundation works and gives you live
 * values to check while testing. Replace it with the real dashboard later.
 */
export function HomePage() {
  const { preference, resolvedTheme } = useTheme()

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <div className="flex items-start gap-3">
          <CircleCheck className="mt-0.5 size-6 shrink-0 text-success" aria-hidden="true" />
          <div>
            <h2 className="text-xl font-semibold">{brand.name} foundation is running</h2>
            <p className="mt-1 text-muted-foreground">
              The app shell, theme system and brand config are in place. Feature modules come next.
            </p>
          </div>
        </div>
      </section>

      <section aria-label="Foundation checks" className="grid gap-4 sm:grid-cols-2">
        <StatusCard icon={Palette} title="Brand config" value={brand.name} detail={brand.tagline} />
        <StatusCard
          icon={SunMoon}
          title="Theme"
          value={capitalize(resolvedTheme)}
          detail={preference === 'system' ? 'Following your system setting' : 'Saved as your preference'}
        />
        <StatusCard
          icon={Smartphone}
          title="Layout"
          value={<ViewportLabel />}
          detail="Resize the window to see the layout change"
        />
        <StatusCard icon={Layers} title="Build mode" value={capitalize(import.meta.env.MODE)} detail="Vite + React + TypeScript + Tailwind" />
      </section>
    </div>
  )
}

interface StatusCardProps {
  icon: LucideIcon
  title: string
  value: ReactNode
  detail: string
}

function StatusCard({ icon: Icon, title, value, detail }: StatusCardProps) {
  return (
    <div className="rounded-xl border bg-card p-5 text-card-foreground">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
        {title}
      </div>
      <p className="mt-2 text-lg font-semibold">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </div>
  )
}

/** Pure CSS: each label only shows at its own breakpoint, so no resize listener is needed. */
function ViewportLabel() {
  return (
    <>
      <span className="md:hidden">Phone</span>
      <span className="hidden md:inline lg:hidden">Tablet</span>
      <span className="hidden lg:inline">Desktop</span>
    </>
  )
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

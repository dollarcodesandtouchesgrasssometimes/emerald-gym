import type { ReactNode } from 'react'
import { BrandMark } from '@/components/BrandMark'
import { ThemeToggle } from '@/features/theme'
import { useSettings } from '@/store/settings'

/**
 * Cinematic frame for the sign-in screens (and the demo portal picker): a full-bleed photo
 * (licences in docs/ASSET_LICENSES.md), an athletic headline on large screens, and a
 * translucent panel holding the form. The photo side is always rendered in the dark palette.
 */
export function AuthFrame({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  const { profile } = useSettings()
  return (
    <div className="relative isolate flex min-h-dvh overflow-hidden">
      <title>{`${title} · ${profile.displayName}`}</title>
      <picture className="absolute inset-0 -z-20">
        <source media="(min-width: 768px)" srcSet="/images/login-wide.webp" />
        <img src="/images/login-tall.webp" alt="" className="size-full object-cover object-center" fetchPriority="high" />
      </picture>
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(9_13_12/0.35)_0%,rgb(9_13_12/0.55)_45%,rgb(9_13_12/0.92)_100%)] md:bg-[linear-gradient(90deg,rgb(9_13_12/0.88)_0%,rgb(9_13_12/0.55)_55%,rgb(9_13_12/0.35)_100%)]" aria-hidden="true" />

      <div className="mx-auto flex w-full max-w-7xl flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8 lg:px-12">
        <div className="dark flex items-center justify-between text-foreground">
          <BrandMark />
          <ThemeToggle compact />
        </div>

        <div className="my-auto grid items-center gap-10 py-8 lg:grid-cols-[1.1fr_minmax(0,28rem)] lg:gap-20">
          <div className="dark hidden text-foreground lg:block">
            <p className="eyebrow text-primary">{profile.displayName}</p>
            <p className="mt-4 font-athletic text-[5.5rem] leading-[0.92] tracking-tight uppercase xl:text-[6.5rem]">
              Built
              <br />
              for better<span className="text-highlight">.</span>
            </p>
            <p className="mt-6 max-w-sm text-base text-muted-foreground">Membership, training and progress, in one place made for the work you put in.</p>
          </div>

          <main id="main" className="glass grain relative w-full rounded-[1.75rem] border border-white/10 p-6 shadow-lift motion-safe:animate-rise sm:p-8">
            <p className="font-athletic text-4xl leading-none tracking-tight uppercase lg:hidden">
              Built for better<span className="text-primary">.</span>
            </p>
            <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight lg:mt-0">{title}</h1>
            {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
            <div className="mt-6">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}

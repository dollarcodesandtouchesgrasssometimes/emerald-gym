import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * Wide photo header for member sections (Workout, Nutrition). Photos are licensed and
 * stored locally (docs/ASSET_LICENSES.md); text sits on a dark scrim in the dark palette.
 */
export function PhotoBanner({ image, eyebrow, title, children, className, position = '50% 50%' }: { image: string; eyebrow: string; title: string; children?: ReactNode; className?: string; position?: string }) {
  return (
    <section className={cn('relative isolate overflow-hidden rounded-[1.75rem] shadow-soft', className)}>
      <img src={image} alt="" className="absolute inset-0 -z-20 size-full scale-105 object-cover" style={{ objectPosition: position }} loading="lazy" decoding="async" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgb(9_13_12/0.92)_0%,rgb(9_13_12/0.65)_50%,rgb(9_13_12/0.2)_100%)]" aria-hidden="true" />
      <div className="dark flex min-h-40 flex-col justify-end p-5 text-foreground sm:min-h-48 sm:p-7">
        <p className="eyebrow text-highlight">{eyebrow}</p>
        <p className="mt-1.5 font-athletic text-[2.4rem] leading-none tracking-tight uppercase sm:text-5xl">{title}</p>
        {children && <div className="mt-3 text-sm text-muted-foreground">{children}</div>}
      </div>
    </section>
  )
}

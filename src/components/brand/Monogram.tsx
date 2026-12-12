import { cn } from '@/lib/cn'

/**
 * The FORMA monogram: an original geometric F. A solid stem with two forward-cut bars that
 * read as motion; no gym clichés. Drawn in currentColor so it takes any brand colour.
 */
export function Monogram({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn('size-8', className)} fill="currentColor" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M11 8h8v32h-8z" />
      <path d="M19 8h19l-4.5 8H19z" />
      <path d="M19 21.5h12.5L27 29.5h-8z" />
    </svg>
  )
}

/** Monogram on its tile: the app icon look, used in the sidebar and sign-in. */
export function MonogramTile({ className }: { className?: string }) {
  return (
    <span className={cn('grid size-9 shrink-0 place-items-center rounded-[0.7rem] bg-primary text-primary-foreground shadow-soft', className)}>
      <Monogram className="size-[62%]" />
    </span>
  )
}

import type { ReactNode } from 'react'
import { useSettings } from '@/store/settings'

interface PageHeaderProps {
  title: string
  description?: ReactNode
  /** Buttons on the right (stacked below on phones). */
  actions?: ReactNode
}

/**
 * Page title block. It also sets the browser tab title: React 19 moves a <title>
 * rendered anywhere into the document <head>.
 */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  const { profile } = useSettings()
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <title>{`${title} · ${profile.displayName}`}</title>
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="font-display text-[clamp(1.5rem,7.5vw,1.75rem)] leading-tight font-semibold tracking-tight sm:text-[2rem]">{title}</h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

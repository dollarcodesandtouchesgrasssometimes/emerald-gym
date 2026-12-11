import type { ReactNode } from 'react'
import { BrandMark } from '@/components/BrandMark'
import { ThemeToggle } from '@/features/theme'

/** Centered frame for the sign-in screens. */
export function AuthFrame({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-6">
      <title>{title}</title>
      <div className="flex items-center justify-between">
        <BrandMark />
        <ThemeToggle />
      </div>
      <main id="main" className="my-auto py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
        <div className="mt-6">{children}</div>
      </main>
    </div>
  )
}

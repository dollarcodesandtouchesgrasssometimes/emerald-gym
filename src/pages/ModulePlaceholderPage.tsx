import { CircleDashed } from 'lucide-react'
import { Card, CardContent, CardHeader, PageHeader, StatusBadge } from '@/components/ui'
import type { AppModule } from '@/types/navigation'

/**
 * Temporary page for modules that are not built yet. Content comes from the module
 * registry, so every planned module is reachable and testable today.
 */
export function ModulePlaceholderPage({ module }: { module: AppModule }) {
  return (
    <>
      <PageHeader title={module.label} description={module.description} actions={<StatusBadge tone="info">Planned</StatusBadge>} />
      <Card>
        <CardHeader title="Coming in a later phase" description="This module has its route, navigation and design tokens ready. Its screens are not built yet." />
        <CardContent>
          {module.planned.length > 0 && (
            <ul className="space-y-2.5">
              {module.planned.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  )
}

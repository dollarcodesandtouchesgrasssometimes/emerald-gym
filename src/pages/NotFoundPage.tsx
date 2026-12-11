import { MapPinOff } from 'lucide-react'
import { ButtonLink, EmptyState } from '@/components/ui'
import { brand } from '@/config/brand'

export function NotFoundPage() {
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4">
      <title>{`Page not found · ${brand.name}`}</title>
      <EmptyState
        icon={MapPinOff}
        title="Page not found"
        description="This page does not exist or has moved."
        action={<ButtonLink to="/">Go to start</ButtonLink>}
      />
    </div>
  )
}

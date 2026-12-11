import { isRouteErrorResponse, useRouteError } from 'react-router'
import { ButtonLink, ErrorState } from '@/components/ui'
import { NotFoundPage } from './NotFoundPage'

/**
 * Shown when a route throws while rendering or loading. Logs details for developers
 * but shows users only a safe, generic message.
 */
export function RouteErrorPage() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />

  if (import.meta.env.DEV) console.error(error)

  return (
    <div className="grid min-h-[70dvh] place-items-center px-4">
      <div className="text-center">
        <ErrorState description="This page hit an unexpected problem. Reload, or go back to the start." onRetry={() => window.location.reload()} />
        <ButtonLink to="/" variant="ghost">
          Go to start
        </ButtonLink>
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'
import type { AsyncState } from '@/hooks/useAsync'
import { ErrorState, LoadingState } from './states'

interface AsyncViewProps<T> {
  state: AsyncState<T>
  children: (data: T) => ReactNode
  /** Custom loading placeholder, e.g. skeletons shaped like the content. */
  loading?: ReactNode
}

/** Renders the right state for async data: loading, error (with retry) or the content. */
export function AsyncView<T>({ state, children, loading }: AsyncViewProps<T>) {
  if (state.status === 'error') return <ErrorState onRetry={state.reload} />
  if (state.status === 'loading') return <>{loading ?? <LoadingState />}</>
  return <>{children(state.data)}</>
}

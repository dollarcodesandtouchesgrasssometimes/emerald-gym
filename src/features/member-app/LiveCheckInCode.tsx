import { Copy, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Notice, Skeleton, toast } from '@/components/ui'
import { issueCheckInCode, type CheckInCode } from '@/services/attendance'
import { cn } from '@/lib/cn'
import { QrCode } from './QrCode'

/**
 * The member's one-time check-in code (real backend). It is valid for 60 seconds and can be
 * used once, so a screenshot is useless: the app fetches a new code shortly before expiry.
 */
export function LiveCheckInCode({ memberCode, large = false }: { memberCode: string; large?: boolean }) {
  const [code, setCode] = useState<CheckInCode | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const loading = useRef(false)

  const refresh = useCallback(() => {
    // The countdown ticks every second near expiry; ask for one new code, not five.
    if (loading.current) return
    loading.current = true
    issueCheckInCode(memberCode).finally(() => { loading.current = false }).then((next) => {
      setError(null)
      setCode(next)
    }, (reason: unknown) => {
      setCode(null)
      setError(reason instanceof Error ? reason.message : 'Could not create a check-in code.')
    })
  }, [memberCode])

  useEffect(refresh, [refresh])

  useEffect(() => {
    if (!code?.expiresAt) return
    const expiresAt = new Date(code.expiresAt).getTime()
    const tick = () => {
      const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000))
      setSecondsLeft(left)
      // Renew a little early so the desk never scans a code that expires mid-scan.
      if (left <= 5 && document.visibilityState === 'visible') refresh()
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [code, refresh])

  if (error) {
    return (
      <Notice tone="danger" title="No check-in code">
        {error}
        <Button size="sm" variant="secondary" className="mt-2" onClick={refresh}><RefreshCw aria-hidden="true" /> Try again</Button>
      </Notice>
    )
  }
  if (!code) return <Skeleton className={cn('mx-auto aspect-square w-full rounded-2xl', large ? 'max-w-80' : 'max-w-56')} />
  return (
    <div>
      <div className={cn('mx-auto w-full rounded-2xl border bg-white p-2 shadow-sm', large ? 'max-w-80' : 'max-w-56')}>
        <QrCode value={code.token} label="Your one-time check-in code" className="w-full" />
      </div>
      <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
        Refreshes in {secondsLeft}s. Works once, only at your gym.
      </p>
      {/* For desks without a scanner: the code can be pasted into the front-desk QR tab. */}
      <Button
        size="sm"
        variant="ghost"
        className="mt-1"
        onClick={() => navigator.clipboard.writeText(code.token).then(() => toast.success('Code copied. It works once, for under a minute.'), () => toast.error('Could not copy the code.'))}
      >
        <Copy aria-hidden="true" /> Copy code
      </Button>
    </div>
  )
}

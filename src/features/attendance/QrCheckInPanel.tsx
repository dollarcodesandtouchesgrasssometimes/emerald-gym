import { QrCode, ScanLine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Input, Notice, StatusBadge } from '@/components/ui'
import { useAction } from '@/hooks/useAction'
import { checkIn, DEMO_QR_PREFIX, validateDemoQr, type QrValidation } from '@/services/attendance'
import { useSettings } from '@/store/settings'

const SAMPLE_CODES = ['EG-1001', 'EG-1002', 'EG-1008', 'EG-1013', 'EG-9999']

/**
 * SIMULATED QR check-in. A real scanner would read a camera; here the payload is typed or
 * picked from samples. Validation only looks up the member code: it is NOT secure, since
 * a static code can be copied. Production needs signed, expiring codes checked server-side.
 */
export function QrCheckInPanel() {
  const { checkIn: checkInSettings } = useSettings()
  const [payload, setPayload] = useState('')
  const [result, setResult] = useState<QrValidation | null>(null)
  const validate = useAction(validateDemoQr)
  const confirm = useAction((memberId: string) => checkIn(memberId, 'qr'), { success: 'Checked in by QR (simulated).' })

  const scan = async (value: string) => {
    setPayload(value)
    const outcome = await validate.run(value)
    setResult(outcome.ok ? outcome.value : null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void scan(payload)
  }

  if (!checkInSettings.qrEnabled) {
    return <Notice>QR check-in is turned off. Turn it on in Settings → Check-in.</Notice>
  }

  return (
    <div className="space-y-4">
      <Notice tone="simulation" title="Simulated QR validation — not a secure system">
        Codes are just <code>{DEMO_QR_PREFIX}</code> plus the member code, so anyone with a photo of a card could use it. A production system needs signed, short-lived codes verified by a server.
      </Notice>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input label="Scanned code" value={payload} onChange={(event) => setPayload(event.target.value)} placeholder={`${DEMO_QR_PREFIX}EG-1001`} hint="Type a code, or pick a sample below." />
        </div>
        <Button type="submit" disabled={!payload.trim() || validate.isBusy} className="sm:mb-7">
          <ScanLine aria-hidden="true" /> {validate.isBusy ? 'Checking…' : 'Validate'}
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Sample scans:</span>
        {SAMPLE_CODES.map((code) => (
          <Button key={code} variant="secondary" size="sm" onClick={() => scan(`${DEMO_QR_PREFIX}${code}`)}>
            <QrCode aria-hidden="true" /> {code}
          </Button>
        ))}
        <Button variant="secondary" size="sm" onClick={() => scan('https://example.com/not-a-member')}>
          Invalid code
        </Button>
      </div>
      {result && (
        <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <div className="min-w-0 space-y-1">
            <p className="font-medium">{result.eligibility?.name ?? 'Unrecognised code'}</p>
            <StatusBadge tone={result.ok ? (result.eligibility?.tone ?? 'success') : 'danger'}>{result.ok ? `Valid · ${result.message}` : `Rejected · ${result.message}`}</StatusBadge>
          </div>
          {result.ok && result.eligibility && (
            <Button
              disabled={confirm.isBusy}
              onClick={async () => {
                if (result.eligibility && (await confirm.run(result.eligibility.member.id)).ok) setResult(null)
              }}
            >
              Confirm check-in
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

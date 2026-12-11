import { Camera, QrCode, ScanLine } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, Input, Notice, StatusBadge } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { useAction } from '@/hooks/useAction'
import { checkIn, checkInWithCode, DEMO_QR_PREFIX, validateDemoQr, type QrValidation } from '@/services/attendance'
import { useSettings } from '@/store/settings'

const SAMPLE_CODES = ['EG-1001', 'EG-1002', 'EG-1008', 'EG-1013', 'EG-9999']

/**
 * SIMULATED QR check-in. A real scanner would read a camera; here the payload is typed or
 * picked from samples. Validation only looks up the member code: it is NOT secure, since
 * a static code can be copied. Production needs signed, expiring codes checked server-side.
 */
export function QrCheckInPanel() {
  return usesSupabase ? <SecureQrCheckIn /> : <DemoQrCheckIn />
}

/**
 * Real backend: the member shows a one-time code from their app (valid 60 s, single use).
 * A USB/Bluetooth scanner types the code into the field and presses Enter; phones and
 * tablets whose browser can read QR codes get a camera button. The database validates it.
 */
function SecureQrCheckIn() {
  const { checkIn: checkInSettings } = useSettings()
  const [payload, setPayload] = useState('')
  const [scanning, setScanning] = useState(false)
  const submitCode = useAction(checkInWithCode, { success: 'Checked in by QR. The visit is on the list below.' })
  const canUseCamera = typeof window !== 'undefined' && 'BarcodeDetector' in window

  const send = async (value: string) => {
    if (!value.trim() || submitCode.isBusy) return
    setPayload('')
    await submitCode.run(value)
  }

  if (!checkInSettings.qrEnabled) return <Notice>QR check-in is turned off. Turn it on in Settings → Check-in.</Notice>
  return (
    <div className="space-y-4">
      <form onSubmit={(event) => { event.preventDefault(); void send(payload) }} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input label="Member's check-in code" value={payload} onChange={(event) => setPayload(event.target.value)} autoComplete="off" hint="Scan the code in the member's app. Codes work once and expire after a minute." />
        </div>
        <Button type="submit" disabled={!payload.trim() || submitCode.isBusy} className="sm:mb-7">
          <ScanLine aria-hidden="true" /> {submitCode.isBusy ? 'Checking…' : 'Check in'}
        </Button>
      </form>
      {canUseCamera && (
        <Button variant="secondary" onClick={() => setScanning((on) => !on)}>
          <Camera aria-hidden="true" /> {scanning ? 'Stop camera' : 'Scan with camera'}
        </Button>
      )}
      {scanning && <CameraScanner onCode={(code) => { setScanning(false); void send(code) }} />}
    </div>
  )
}

interface BarcodeDetectorLike { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }

/** Reads QR codes from the camera with the browser's built-in BarcodeDetector (no library). */
function CameraScanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const latest = useRef(onCode)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    latest.current = onCode
  })
  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    const Detector = (window as unknown as { BarcodeDetector: new (options: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector
    const detector = new Detector({ formats: ['qr_code'] })
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(
      (media) => {
        stream = media
        if (!video.current) return
        video.current.srcObject = media
        void video.current.play()
        timer = window.setInterval(async () => {
          if (!video.current || video.current.readyState < 2) return
          const found = (await detector.detect(video.current).catch(() => []))[0]
          if (found?.rawValue) latest.current(found.rawValue)
        }, 300)
      },
      () => setError('The camera is not available. Allow camera access, or use a scanner.'),
    )
    return () => {
      window.clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])
  if (error) return <Notice tone="danger">{error}</Notice>
  return <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-xl border bg-black object-cover" aria-label="Camera preview for scanning" />
}

function DemoQrCheckIn() {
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

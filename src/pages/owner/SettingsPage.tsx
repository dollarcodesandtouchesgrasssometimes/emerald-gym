import { ImageUp, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { BrandMark } from '@/components/BrandMark'
import { brandPresets, PRESET_BACKGROUNDS, type BrandPreset } from '@/config/brand-presets'
import { InstallAppCard } from '@/features/pwa'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  Input,
  Notice,
  PageHeader,
  Select,
  StatusBadge,
  Switch,
  Tabs,
  Textarea,
  toast,
} from '@/components/ui'
import {
  notificationChannelConnection,
  notificationChannelLabels,
  paymentMethodChannel,
  paymentMethodLabels,
  supportedCurrencies,
  supportedLocales,
  supportedTimeZones,
  type AccentPreset,
  type BusinessSettings,
  type OpeningHours,
} from '@/config/business'
import { featureFlagLabels, switchableFlags, type FeatureFlag } from '@/config/features'
import { createErrors, isBlank, isEmail, isPhone } from '@/domain/validation'
import { QrCode } from '@/features/member-app'
import { ThemeToggle } from '@/features/theme'
import { upiPayUri } from '@/lib/deep-links'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime, formatMoney } from '@/lib/format'
import { nowIso, today } from '@/lib/clock'
import { resetDemoData } from '@/services/mock-db'
import { resetSettings, useSettings } from '@/store/settings'
import { usesSupabase } from '@/config/data-source'
import { errorMessage } from '@/services/mock-latency'
import { saveSettings } from '@/services/settings'
import { integrations } from '@/services/integrations'
import type { BusinessSettings as Settings } from '@/config/business'
import type { PaymentMethod } from '@/types/common'
import type { NotificationChannel } from '@/types/gym'

type Section = 'business' | 'branding' | 'regional' | 'payments' | 'check-in' | 'notifications' | 'modules' | 'demo'

const allSections: { value: Section; label: string }[] = [
  { value: 'business', label: 'Business' },
  { value: 'branding', label: 'Branding' },
  { value: 'regional', label: 'Regional' },
  { value: 'payments', label: 'Payments' },
  { value: 'check-in', label: 'Check-in' },
  { value: 'notifications', label: 'Notifications' },
  { value: 'modules', label: 'Modules' },
  { value: 'demo', label: 'Demo data' },
]
// The demo-data tools make no sense against real data.
const sections = allSections.filter((item) => !(usesSupabase && item.value === 'demo'))

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
const MAX_LOGO_BYTES = 200 * 1024

/** Saves a settings change; the success message shows only once it is saved. */
function persist(change: (current: Settings) => Settings, message: string): Promise<boolean> {
  return saveSettings(change).then(
    () => {
      toast.success(message)
      return true
    },
    (error: unknown) => {
      toast.error(errorMessage(error))
      return false
    },
  )
}

/**
 * Business settings. Demo: saved in this browser (business configuration, not personal
 * data). Real backend: saved to the gym's settings in the database (owner only).
 */
export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const section = (sections.find((item) => item.value === params.get('section'))?.value ?? 'business') as Section
  return (
    <>
      <PageHeader title="Settings" description={usesSupabase ? 'Saved for your gym. Changes apply to everyone using the app.' : 'Saved in this browser for the demo.'} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[12rem_1fr]">
        <div className="min-w-0 lg:hidden">
          <Tabs id="settings" label="Settings sections" value={section} onChange={(value) => setParams({ section: value }, { replace: true })} items={sections} />
        </div>
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-20 space-y-0.5">
            {sections.map((item) => (
              <li key={item.value}>
                <button
                  type="button"
                  aria-current={item.value === section ? 'page' : undefined}
                  onClick={() => setParams({ section: item.value }, { replace: true })}
                  className={cn('w-full rounded-md px-3 py-2 text-left text-sm font-medium', item.value === section ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div id="settings-panel" role="region" aria-label={sections.find((item) => item.value === section)?.label} className="min-w-0 space-y-6">
          {section === 'business' && <BusinessSection key="business" />}
          {section === 'branding' && <BrandingSection />}
          {section === 'regional' && <RegionalSection />}
          {section === 'payments' && <PaymentsSection />}
          {section === 'check-in' && <CheckInSection />}
          {section === 'notifications' && <NotificationsSection />}
          {section === 'modules' && <ModulesSection />}
          {section === 'demo' && !usesSupabase && <DemoSection />}
        </div>
      </div>
    </>
  )
}

function SaveBar({ isDirty, onReset }: { isDirty: boolean; onReset: () => void }) {
  return (
    <div className="flex justify-end gap-2 border-t pt-4">
      <Button variant="ghost" disabled={!isDirty} onClick={onReset}>Discard changes</Button>
      <Button type="submit" disabled={!isDirty}>Save</Button>
    </div>
  )
}

/** Local draft of one settings slice, saved explicitly. */
function useDraft<K extends keyof BusinessSettings>(key: K) {
  const settings = useSettings()
  const [draft, setDraft] = useState<BusinessSettings[K]>(settings[key])
  const isDirty = JSON.stringify(draft) !== JSON.stringify(settings[key])
  const save = (message: string) => {
    void persist((current) => ({ ...current, [key]: draft }), message)
  }
  return { draft, setDraft, isDirty, save, reset: () => setDraft(settings[key]) }
}

function BusinessSection() {
  const profile = useDraft('profile')
  const hours = useDraft('openingHours')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const value = profile.draft
  const set = (patch: Partial<typeof value>) => profile.setDraft({ ...value, ...patch })
  const setAddress = (patch: Partial<typeof value.address>) => profile.setDraft({ ...value, address: { ...value.address, ...patch } })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const check = createErrors()
    if (isBlank(value.displayName)) check.add('displayName', 'Enter the business name.')
    if (!isEmail(value.email)) check.add('email', 'Enter a valid email.')
    if (!isPhone(value.phone)) check.add('phone', 'Enter a valid phone number.')
    setErrors(check.errors)
    if (!check.ok) return toast.error('Please fix the highlighted fields.')
    profile.save('Business details saved.')
  }

  const setDay = (dayOfWeek: number, patch: Partial<OpeningHours>) => hours.setDraft(hours.draft.map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day)))
  const hoursError = hours.draft.find((day) => !day.isClosed && day.close <= day.open)

  return (
    <>
      <Card>
        <CardHeader title="Business details" description="Shown on receipts, the member app and messages." />
        <CardContent>
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Business name" required value={value.displayName} onChange={(event) => set({ displayName: event.target.value })} error={errors.displayName} />
              <Input label="Legal name" value={value.legalName} onChange={(event) => set({ legalName: event.target.value })} hint="Printed on receipts." />
              <Input label="Email" type="email" required value={value.email} onChange={(event) => set({ email: event.target.value })} error={errors.email} />
              <Input label="Phone" type="tel" required value={value.phone} onChange={(event) => set({ phone: event.target.value })} error={errors.phone} />
            </div>
            <Input label="Address" value={value.address.line1} onChange={(event) => setAddress({ line1: event.target.value })} />
            <div className="grid gap-4 sm:grid-cols-4">
              <Input label="City" value={value.address.city} onChange={(event) => setAddress({ city: event.target.value })} />
              <Input label="State / region" value={value.address.region} onChange={(event) => setAddress({ region: event.target.value })} />
              <Input label="Postal code" value={value.address.postalCode} onChange={(event) => setAddress({ postalCode: event.target.value })} />
              <Input label="Country code" maxLength={2} value={value.address.country} onChange={(event) => setAddress({ country: event.target.value.toUpperCase() })} />
            </div>
            <SaveBar isDirty={profile.isDirty} onReset={profile.reset} />
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Opening hours" description="Shown to members. Check-in is not blocked outside these hours." />
        <CardContent>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (hoursError) return toast.error(`${DAYS[hoursError.dayOfWeek]}: closing time must be after opening time.`)
              hours.save('Opening hours saved.')
            }}
            className="space-y-3"
          >
            {WEEK_ORDER.map((dayOfWeek) => {
              const day = hours.draft.find((item) => item.dayOfWeek === dayOfWeek)!
              return (
                <div key={dayOfWeek} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 lg:grid-cols-[8rem_7rem_minmax(0,1fr)_minmax(0,1fr)]">
                  <span className="text-sm font-medium">{DAYS[dayOfWeek]}</span>
                  <Checkbox checked={day.isClosed} onChange={(event) => setDay(dayOfWeek, { isClosed: event.target.checked })} label="Closed" />
                  <Input label={`${DAYS[dayOfWeek]} opens`} hideLabel type="time" disabled={day.isClosed} value={day.open} onChange={(event) => setDay(dayOfWeek, { open: event.target.value })} />
                  <Input label={`${DAYS[dayOfWeek]} closes`} hideLabel type="time" disabled={day.isClosed} value={day.close} onChange={(event) => setDay(dayOfWeek, { close: event.target.value })} error={hoursError?.dayOfWeek === dayOfWeek ? 'Must be after opening.' : undefined} />
                </div>
              )
            })}
            <SaveBar isDirty={hours.isDirty} onReset={hours.reset} />
          </form>
        </CardContent>
      </Card>
      <InstallAppCard />
    </>
  )
}

const accents = (Object.entries(brandPresets) as [AccentPreset, BrandPreset][]).map(([value, preset]) => ({ value, ...preset }))

function BrandingSection() {
  const { branding, profile } = useSettings()
  const [logoError, setLogoError] = useState<string | null>(null)
  const [tagline, setTagline] = useState(profile.tagline)

  const onLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    setLogoError(null)
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) return setLogoError('Use a PNG, JPG, WebP or SVG image.')
    if (file.size > MAX_LOGO_BYTES) return setLogoError('Keep the logo under 200 KB for this preview.')
    const reader = new FileReader()
    reader.onload = () => {
      void persist((current) => ({ ...current, branding: { ...current.branding, logoDataUrl: String(reader.result) } }), 'Logo updated.')
    }
    reader.onerror = () => setLogoError('Could not read that file.')
    reader.readAsDataURL(file)
  }

  return (
    <>
      <Card>
        <CardHeader title="Logo" description="Preview only: stored in this browser. Real uploads need file storage (backend phase)." />
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-6">
            <div className="rounded-xl border bg-background p-4"><BrandMark subtitle="Owner portal" /></div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border bg-background px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-ring hover:bg-muted">
                <ImageUp className="size-4" aria-hidden="true" /> Upload logo
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={onLogo} />
              </label>
              {branding.logoDataUrl && (
                <Button variant="ghost" onClick={() => { void persist((current) => ({ ...current, branding: { ...current.branding, logoDataUrl: null } }), 'Logo removed.') }}>
                  <Trash2 aria-hidden="true" /> Remove
                </Button>
              )}
            </div>
          </div>
          {logoError && <Notice tone="danger">{logoError}</Notice>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Brand preset" description="Controlled colour sets that keep accessible contrast in light and dark mode, in both portals." />
        <CardContent>
          <fieldset>
            <legend className="sr-only">Brand preset</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {accents.map((accent) => (
                <label key={accent.value} className={cn('flex cursor-pointer flex-col gap-3 rounded-2xl border p-4 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring hover:border-muted-foreground/40', branding.accent === accent.value && 'border-primary bg-accent')}>
                  <input type="radio" name="accent" value={accent.value} className="sr-only" checked={branding.accent === accent.value} onChange={() => { void persist((current) => ({ ...current, branding: { ...current.branding, accent: accent.value } }), `Brand preset set to ${accent.label}.`) }} />
                  <span className="flex h-12 overflow-hidden rounded-xl border" aria-hidden="true">
                    <span className="flex-1" style={{ background: PRESET_BACKGROUNDS.dark }} />
                    <span className="flex-1" style={{ background: accent.dark.primary }} />
                    <span className="flex-1" style={{ background: accent.dark.highlight }} />
                    <span className="flex-1" style={{ background: accent.light.primary }} />
                  </span>
                  <span>
                    <span className="block font-semibold">{accent.label}</span>
                    <span className="text-muted-foreground">{accent.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Appearance" description="Light, dark or follow the device. Saved per browser." />
        <CardContent className="flex items-center justify-between gap-4">
          <span className="text-sm">Theme</span>
          <ThemeToggle />
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Tagline" />
        <CardContent>
          <form onSubmit={(event) => { event.preventDefault(); void persist((current) => ({ ...current, profile: { ...current.profile, tagline } }), 'Tagline saved.') }} className="space-y-4">
            <Input label="Tagline" value={tagline} onChange={(event) => setTagline(event.target.value)} maxLength={60} />
            <SaveBar isDirty={tagline !== profile.tagline} onReset={() => setTagline(profile.tagline)} />
          </form>
        </CardContent>
      </Card>
    </>
  )
}

function RegionalSection() {
  const regional = useDraft('regional')
  const settings = useSettings()
  const [confirmCurrency, setConfirmCurrency] = useState(false)
  const currencyChanged = regional.draft.currency !== settings.regional.currency
  const sample = { amountMinor: 250000, currency: regional.draft.currency }

  const apply = () => {
    const resetSample = currencyChanged && !usesSupabase
    void persist((current) => ({ ...current, regional: regional.draft }), resetSample ? `Regional settings saved. Demo data reset in ${regional.draft.currency}.` : 'Regional settings saved.').then((saved) => {
      if (saved && resetSample) resetDemoData()
    })
  }

  return (
    <Card>
      <CardHeader title="Regional" description="How dates, times, numbers and money are shown everywhere." />
      <CardContent>
        <form onSubmit={(event) => { event.preventDefault(); if (currencyChanged) setConfirmCurrency(true); else apply() }} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Language and format" value={regional.draft.locale} onChange={(event) => regional.setDraft({ ...regional.draft, locale: event.target.value })} options={supportedLocales} />
            <Select label="Time zone" value={regional.draft.timeZone} onChange={(event) => regional.setDraft({ ...regional.draft, timeZone: event.target.value })} options={supportedTimeZones.map((zone) => ({ value: zone, label: zone.replace('_', ' ') }))} />
            <Select label="Currency" value={regional.draft.currency} onChange={(event) => regional.setDraft({ ...regional.draft, currency: event.target.value })} options={supportedCurrencies.map((code) => ({ value: code, label: code }))} hint="Changing it resets demo data." />
            <Select label="Week starts on" value={String(regional.draft.weekStartsOn)} onChange={(event) => regional.setDraft({ ...regional.draft, weekStartsOn: Number(event.target.value) })} options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]} />
          </div>
          <Notice title="Current format">
            {formatDate(today(), 'long')} · {formatDateTime(nowIso())} · {formatMoney(sample)} (saved settings)
          </Notice>
          <SaveBar isDirty={regional.isDirty} onReset={regional.reset} />
        </form>
      </CardContent>
      <ConfirmDialog
        open={confirmCurrency}
        onClose={() => setConfirmCurrency(false)}
        title={`Switch currency to ${regional.draft.currency}?`}
        description="Existing amounts are not converted. In this demo, all sample data is reset so every amount uses the new currency (₹2,500 becomes 2,500 in the new currency). Your demo changes will be lost."
        confirmLabel="Switch and reset data"
        onConfirm={apply}
      />
    </Card>
  )
}

function PaymentsSection() {
  const payments = useDraft('payments')
  const value = payments.draft
  const enabledCount = Object.values(value.enabledMethods).filter(Boolean).length
  const upiUri = upiPayUri({ upiId: value.upiId, payeeName: value.payeeName })

  return (
    <form onSubmit={(event) => { event.preventDefault(); if (!enabledCount) return toast.error('Keep at least one payment method on.'); payments.save('Payment settings saved.') }} className="space-y-6">
      <Card>
        <CardHeader title="Accepted methods" />
        <CardContent className="space-y-4">
          {(Object.keys(paymentMethodLabels) as PaymentMethod[]).map((method) => (
            <Switch
              key={method}
              label={paymentMethodLabels[method]}
              description={paymentMethodChannel[method] === 'gateway' ? 'Online payments need a gateway integration. Simulated in this demo.' : paymentMethodChannel[method] === 'cash' ? 'Recorded at the desk.' : 'Member pays to your account; you verify before approving.'}
              checked={value.enabledMethods[method]}
              onChange={(checked) => payments.setDraft({ ...value, enabledMethods: { ...value.enabledMethods, [method]: checked } })}
            />
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Manual transfer details" description="Shown to members paying by UPI or bank transfer." />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="UPI ID" value={value.upiId} onChange={(event) => payments.setDraft({ ...value, upiId: event.target.value })} />
            <Input label="Payee name" value={value.payeeName} onChange={(event) => payments.setDraft({ ...value, payeeName: event.target.value })} />
            <Input label="Bank name" value={value.bankName} onChange={(event) => payments.setDraft({ ...value, bankName: event.target.value })} />
            <Input label="Account name" value={value.bankAccountName} onChange={(event) => payments.setDraft({ ...value, bankAccountName: event.target.value })} hint="Account and IFSC numbers are not stored in this demo." />
          </div>
          <div className="flex flex-wrap items-center gap-4 rounded-lg border p-4">
            {value.upiId.trim() ? (
              <QrCode value={upiUri} label="UPI payment QR preview" className="size-28 rounded-lg border" />
            ) : (
              <div className="grid size-28 place-items-center rounded-lg border-2 border-dashed text-center text-xs text-muted-foreground">Add a UPI ID</div>
            )}
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <p className="font-medium">Payment QR preview</p>
              <p className="text-muted-foreground">A real UPI code. Members see it with the amount filled in. Scan it with your own UPI app to check the payee before members use it.</p>
              <p className="font-mono text-xs break-all text-muted-foreground">{upiUri}</p>
            </div>
          </div>
        </CardContent>
      </Card>
      <SaveBar isDirty={payments.isDirty} onReset={payments.reset} />
    </form>
  )
}

function CheckInSection() {
  const { checkIn } = useSettings()
  const set = (patch: Partial<typeof checkIn>, message: string) => {
    void persist((current) => ({ ...current, checkIn: { ...current.checkIn, ...patch } }), message)
  }
  return (
    <Card>
      <CardHeader title="Check-in" description="Changes apply immediately." />
      <CardContent className="space-y-5">
        <Switch label={usesSupabase ? 'QR check-in' : 'QR check-in (simulated)'} description={usesSupabase ? 'Members show a one-time code that changes every minute; the front desk scans it. The server checks it, refuses reused or expired codes, and records the visit.' : 'Shows the QR tab in Attendance. In this demo the code is not secure; the real backend uses one-time signed codes.'} checked={checkIn.qrEnabled} onChange={(checked) => set({ qrEnabled: checked }, checked ? 'QR check-in turned on.' : 'QR check-in turned off.')} />
        <Switch label="Require an active membership for QR check-in" description="Desk check-in always requires one." checked={checkIn.requireActiveMembership} onChange={(checked) => set({ requireActiveMembership: checked }, 'Check-in rule updated.')} />
      </CardContent>
    </Card>
  )
}

function NotificationsSection() {
  const { notifications } = useSettings()
  return (
    <div className="space-y-6">
    <Card>
      <CardHeader title="Notification channels" description="Changes apply immediately. Turned-off channels are skipped by announcements and automations." />
      <CardContent className="space-y-5">
        {(Object.keys(notificationChannelLabels) as NotificationChannel[]).map((channel) => (
          <Switch
            key={channel}
            label={notificationChannelLabels[channel]}
            description={notificationChannelConnection[channel] === 'not_connected' ? 'Integration not connected. Messages are recorded as “not connected” and nothing is sent.' : 'Simulated in-app messages in this demo.'}
            checked={notifications.enabledChannels[channel]}
            onChange={(checked) => {
              void persist((current) => ({ ...current, notifications: { enabledChannels: { ...current.notifications.enabledChannels, [channel]: checked } } }), `${notificationChannelLabels[channel]} ${checked ? 'on' : 'off'}.`)
            }}
          />
        ))}
      </CardContent>
    </Card>
    <WhatsAppTemplates />
    </div>
  )
}

function WhatsAppTemplates() {
  const whatsapp = useDraft('whatsapp')
  const value = whatsapp.draft
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{1,4}$/.test(value.countryCode.replace(/^\+/, ''))) return toast.error('Enter a country code of 1 to 4 digits, e.g. 91.')
    if (isBlank(value.renewalTemplate) || isBlank(value.duesTemplate)) return toast.error('Both messages need some text.')
    whatsapp.save('WhatsApp messages saved.')
  }
  return (
    <form onSubmit={submit}>
      <Card>
        <CardHeader
          title="WhatsApp click-to-chat"
          description="The WhatsApp buttons on member profiles and outstanding balances open WhatsApp on your device with this message typed in. You check it and press send; the app sends nothing itself."
        />
        <CardContent className="space-y-4">
          <Input label="Country code for local numbers" className="max-w-40" inputMode="numeric" value={value.countryCode} onChange={(event) => whatsapp.setDraft({ ...value, countryCode: event.target.value })} hint="Added to phone numbers without a + prefix." />
          <Textarea label="Renewal reminder" rows={3} value={value.renewalTemplate} onChange={(event) => whatsapp.setDraft({ ...value, renewalTemplate: event.target.value })} hint="Placeholders: {name}, {gym}, {plan}, {endDate}" />
          <Textarea label="Payment due" rows={3} value={value.duesTemplate} onChange={(event) => whatsapp.setDraft({ ...value, duesTemplate: event.target.value })} hint="Placeholders: {name}, {gym}, {plan}, {amount}" />
        </CardContent>
      </Card>
      <SaveBar isDirty={whatsapp.isDirty} onReset={whatsapp.reset} />
    </form>
  )
}

function ModulesSection() {
  const { features } = useSettings()
  const group = (portal: 'owner' | 'member') => switchableFlags.filter((flag) => featureFlagLabels[flag].portal === portal)
  const toggle = (flag: FeatureFlag, checked: boolean) => {
    void persist((current) => ({ ...current, features: { ...current.features, [flag]: checked } }), `${featureFlagLabels[flag].label} ${checked ? 'turned on' : 'turned off'}. Navigation updated.`)
  }
  const list = (title: string, description: ReactNode, flags: FeatureFlag[]) => (
    <Card>
      <CardHeader title={title} description={description} />
      <CardContent className="space-y-5">
        {flags.map((flag) => (
          <Switch key={flag} label={featureFlagLabels[flag].label} checked={features[flag]} onChange={(checked) => toggle(flag, checked)} />
        ))}
      </CardContent>
    </Card>
  )
  return (
    <>
      <Notice>Core modules (dashboard, members, plans, payments, attendance, settings) are always on. Turning a module off hides it from navigation; its address shows a “turned off” page. No data is deleted.</Notice>
      {list('Owner modules', 'Optional tools in this portal.', group('owner'))}
      {list('Member app features', 'What members see in their app.', group('member'))}
      <Card>
        <CardHeader title="Outside services" description="Paid services are not connected. Connecting one needs a server function with its own keys; nothing here sends or charges." />
        <CardContent>
          <ul className="divide-y">
            {integrations.map((item) => (
              <li key={item.kind} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{item.label}</p>
                  <p className="text-muted-foreground">{item.note}</p>
                  <p className="text-xs text-muted-foreground">Ready for: {item.candidates.join(', ')}</p>
                </div>
                <StatusBadge tone={item.state === 'simulated' ? 'info' : 'neutral'}>{item.state === 'simulated' ? 'Simulated' : 'Not connected'}</StatusBadge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  )
}

function DemoSection() {
  const [confirm, setConfirm] = useState<'data' | 'settings' | null>(null)
  return (
    <Card>
      <CardHeader title="Demo data" description="Everything here is sample data. Changes to members, payments and attendance live in memory and reset when you reload." />
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setConfirm('data')}>
            <RotateCcw aria-hidden="true" /> Reset sample data
          </Button>
          <Button variant="secondary" onClick={() => setConfirm('settings')}>
            <RotateCcw aria-hidden="true" /> Reset settings to defaults
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={confirm === 'data'}
        onClose={() => setConfirm(null)}
        tone="danger"
        title="Reset sample data?"
        description="Members, payments, attendance, expenses and messages go back to the original sample. Settings are kept."
        confirmLabel="Reset data"
        onConfirm={() => { resetDemoData(); toast.success('Sample data reset.') }}
      />
      <ConfirmDialog
        open={confirm === 'settings'}
        onClose={() => setConfirm(null)}
        tone="danger"
        title="Reset all settings?"
        description="Business details, branding, regional settings, payment methods and modules return to the defaults. Sample data is reset too, in the default currency."
        confirmLabel="Reset settings"
        onConfirm={() => { resetSettings(); resetDemoData(); toast.success('Settings reset to defaults.') }}
      />
    </Card>
  )
}

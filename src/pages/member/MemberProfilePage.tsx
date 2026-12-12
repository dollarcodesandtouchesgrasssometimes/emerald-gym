import { CalendarCheck, ChevronRight, Clock, CreditCard, IdCard, Mail, MapPin, Monitor, Moon, Phone, Sun, Wallet } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AsyncView, Button, Card, CardContent, CardHeader, ConfirmDialog, Input, Select, Skeleton, Switch } from '@/components/ui'
import { usesSupabase } from '@/config/data-source'
import { getModules, MEMBER_TAB_IDS, modulePath } from '@/config/modules'
import { useCurrentMemberId } from '@/features/demo-portal'
import { MemberPageHeader } from '@/features/member-app'
import { useTheme, type ThemePreference } from '@/features/theme'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { resetMyFitnessData } from '@/services/fitness'
import { signOut, useAuth } from '@/services/auth'
import { getMembershipOverview, getNotificationPreferences, saveNotificationPreferences, setFitnessSharing, updateMemberContact, type MemberContactInput } from '@/services/member-portal'
import { genderLabels, goalLabels } from '@/services/members'
import type { MemberSummary } from '@/services/shared'
import { updateMemberPreferences, useMemberPreferences, type MemberPreferences } from '@/store/member-preferences'
import { InstallAppCard } from '@/features/pwa'
import { useSettings } from '@/store/settings'
import type { FitnessGoal } from '@/types/gym'

/** Member profile: personal details, contact and goal, display preferences, gym support. */
export function MemberProfilePage() {
  const memberId = useCurrentMemberId()
  const overview = useAsync(() => getMembershipOverview(memberId), [memberId])
  return (
    <>
      <MemberPageHeader title="Profile" />
      <AsyncView state={overview} loading={<Skeleton className="h-[36rem] rounded-2xl" />}>
        {({ member }) => (
          <div className="grid items-start gap-6 @3xl:grid-cols-[1fr_20rem]">
            <div className="space-y-6">
              <IdentityCard member={member} />
              <AccountLinks />
              <ContactForm key={member.id} member={member} memberId={memberId} />
              <Preferences />
              <NotificationSettings memberId={memberId} />
              {usesSupabase ? <AccountCard member={member} /> : <DemoDataCard memberId={memberId} />}
            </div>
            <div className="space-y-6">
              <SupportCard />
              <InstallAppCard />
              <MoreFeatures />
            </div>
          </div>
        )}
      </AsyncView>
    </>
  )
}

function IdentityCard({ member }: { member: MemberSummary }) {
  const initials = `${member.firstName[0] ?? ''}${member.lastName[0] ?? ''}`
  return (
    <Card className="p-5">
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-linear-135 from-primary to-chart-2 text-xl font-display font-bold text-primary-foreground" aria-hidden="true">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xl font-display font-bold tracking-tight">{member.fullName}</p>
          <p className="font-mono text-sm text-muted-foreground">{member.memberCode}</p>
          <p className="text-sm text-muted-foreground">Member since {formatDate(member.joinedOn)}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <Detail label="Date of birth">{member.dateOfBirth ? formatDate(member.dateOfBirth) : 'Not provided'}</Detail>
        <Detail label="Gender">{genderLabels[member.gender] ?? 'Not provided'}</Detail>
      </dl>
      <p className="mt-4 text-xs text-muted-foreground">To change your name or date of birth, ask at the front desk.</p>
    </Card>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-muted/50 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

function AccountLinks() {
  const links = [
    { to: '/member/card', icon: IdCard, label: 'Membership card' },
    { to: '/member/membership', icon: Wallet, label: 'Membership and renewal' },
    { to: '/member/payments', icon: CreditCard, label: 'Payments and receipts' },
    { to: '/member/attendance', icon: CalendarCheck, label: 'Attendance' },
  ]
  return (
    <Card>
      <nav aria-label="Account">
        <ul className="divide-y">
          {links.map((link) => (
            <li key={link.to}>
              <Link to={link.to} className="flex min-h-14 items-center gap-3 px-5 py-3 font-medium transition-colors first:rounded-t-xl hover:bg-muted/60">
                <link.icon className="size-5 text-primary" aria-hidden="true" />
                <span className="flex-1">{link.label}</span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Card>
  )
}

function ContactForm({ member, memberId }: { member: MemberSummary; memberId: string }) {
  const [form, setForm] = useState<MemberContactInput>({
    email: member.email,
    phone: member.phone,
    emergencyName: member.emergencyContact.name,
    emergencyPhone: member.emergencyContact.phone,
    goal: member.goal,
  })
  const save = useAction(updateMemberContact, { success: 'Profile updated.' })
  const errors = save.fieldErrors
  const set = (patch: Partial<MemberContactInput>) => setForm((current) => ({ ...current, ...patch }))
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void save.run(memberId, form)
  }
  return (
    <Card>
      <CardHeader title="Contact and goal" description="The gym uses these to reach you." />
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
          <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={(event) => set({ email: event.target.value })} error={errors.email} />
          <Input label="Phone" type="tel" autoComplete="tel" required value={form.phone} onChange={(event) => set({ phone: event.target.value })} error={errors.phone} />
          <Input label="Emergency contact" autoComplete="off" required value={form.emergencyName} onChange={(event) => set({ emergencyName: event.target.value })} error={errors.emergencyName} />
          <Input label="Emergency phone" type="tel" autoComplete="off" required value={form.emergencyPhone} onChange={(event) => set({ emergencyPhone: event.target.value })} error={errors.emergencyPhone} />
          <Select
            label="Fitness goal"
            className="sm:col-span-2"
            value={form.goal}
            onChange={(event) => set({ goal: event.target.value as FitnessGoal })}
            options={Object.entries(goalLabels).map(([value, label]) => ({ value, label }))}
          />
          <div className="sm:col-span-2">
            <Button type="submit" disabled={save.isBusy}>
              {save.isBusy ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function Segmented<Value extends string>({ label, value, options, onChange }: { label: string; value: Value; options: { value: Value; label: string; icon?: typeof Sun }[]; onChange: (value: Value) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="grid rounded-xl bg-muted p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              option.value === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <input type="radio" className="sr-only" name={label} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.icon && <option.icon className="size-4" aria-hidden="true" />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Preferences() {
  const preferences = useMemberPreferences()
  const { preference, setPreference } = useTheme()
  return (
    <Card>
      <CardHeader title="Preferences" description="Saved on this device." />
      <CardContent className="space-y-4">
        <Segmented<ThemePreference>
          label="Appearance"
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'light', label: 'Light', icon: Sun },
            { value: 'dark', label: 'Dark', icon: Moon },
            { value: 'system', label: 'Auto', icon: Monitor },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Segmented<MemberPreferences['weightUnit']>
            label="Weight"
            value={preferences.weightUnit}
            onChange={(weightUnit) => updateMemberPreferences({ weightUnit })}
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lb', label: 'lb' },
            ]}
          />
          <Segmented<MemberPreferences['lengthUnit']>
            label="Body measurements"
            value={preferences.lengthUnit}
            onChange={(lengthUnit) => updateMemberPreferences({ lengthUnit })}
            options={[
              { value: 'cm', label: 'cm' },
              { value: 'in', label: 'in' },
            ]}
          />
        </div>
        <Segmented<`${MemberPreferences['glassMillilitres']}`>
          label="Water glass size"
          value={`${preferences.glassMillilitres}`}
          onChange={(value) => updateMemberPreferences({ glassMillilitres: Number(value) as MemberPreferences['glassMillilitres'] })}
          options={(['200', '250', '300', '500'] as const).map((value) => ({ value, label: `${value} ml` }))}
        />
      </CardContent>
    </Card>
  )
}

function SupportCard() {
  const { profile, openingHours, regional } = useSettings()
  const weekdayName = (dayOfWeek: number) => new Intl.DateTimeFormat(regional.locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + dayOfWeek)))
  const ordered = [...openingHours].sort((a, b) => ((a.dayOfWeek - regional.weekStartsOn + 7) % 7) - ((b.dayOfWeek - regional.weekStartsOn + 7) % 7))
  const { address } = profile
  return (
    <Card>
      <CardHeader title="Gym support" description={profile.displayName} />
      <CardContent className="space-y-4 text-sm">
        <a href={`tel:${profile.phone.replace(/\s/g, '')}`} className="flex min-h-10 items-center gap-3 rounded-lg font-medium hover:text-primary">
          <Phone className="size-4 text-muted-foreground" aria-hidden="true" /> {profile.phone}
        </a>
        <a href={`mailto:${profile.email}`} className="flex min-h-10 items-center gap-3 rounded-lg font-medium break-all hover:text-primary">
          <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> {profile.email}
        </a>
        <p className="flex gap-3">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            {address.line1}, {address.city}, {address.region} {address.postalCode}
          </span>
        </p>
        <div>
          <p className="mb-2 flex items-center gap-3 font-medium">
            <Clock className="size-4 text-muted-foreground" aria-hidden="true" /> Opening hours
          </p>
          <dl className="space-y-1 pl-7">
            {ordered.map((day) => (
              <div key={day.dayOfWeek} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{weekdayName(day.dayOfWeek)}</dt>
                <dd className="tabular-nums">{day.isClosed ? 'Closed' : `${day.open} – ${day.close}`}</dd>
              </div>
            ))}
          </dl>
        </div>
      </CardContent>
    </Card>
  )
}

/** Every member feature, so modules outside the five tabs stay reachable on phones. */
function MoreFeatures() {
  const { features } = useSettings()
  const modules = useMemo(
    () => getModules('member', features).filter((module) => !(MEMBER_TAB_IDS as readonly string[]).includes(module.id) && !['member-card', 'member-membership', 'member-payments', 'member-attendance'].includes(module.id)),
    [features],
  )
  if (!modules.length) return null
  return (
    <Card>
      <CardHeader title="More features" />
      <CardContent className="pt-2">
        <ul className="grid grid-cols-2 gap-2">
          {modules.map((module) => (
            <li key={module.id}>
              <Link to={modulePath(module)} className="flex min-h-20 flex-col items-start justify-between gap-2 rounded-xl bg-muted/50 p-3 text-sm font-semibold transition-colors hover:bg-accent hover:text-accent-foreground">
                <module.icon className="size-5 text-primary" aria-hidden="true" />
                {module.label}
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** Demo only: fitness records are fictional and saved in this browser, so members can start over. */
function DemoDataCard({ memberId }: { memberId: string }) {
  const [confirming, setConfirming] = useState(false)
  const reset = useAction(resetMyFitnessData, { success: 'Your demo fitness data was reset to the sample data.' })
  return (
    <Card>
      <CardHeader title="Demo fitness data" description="Food logs, workouts and measurements in this demo are fictional sample records, saved in this browser so they survive a reload. Progress photos are never saved." />
      <CardContent>
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          Reset my fitness data
        </Button>
      </CardContent>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        tone="danger"
        title="Reset your fitness data?"
        description="Your food diary, meal plans, routines, workouts, measurements, photos and assistant chats go back to the sample data. Membership and payments are not affected."
        confirmLabel="Reset"
        onConfirm={async () => {
          if (!(await reset.run(memberId)).ok) throw new Error('Not reset')
        }}
      />
    </Card>
  )
}

/** Which reminders the gym's automations may send. Payment updates always show. */
function NotificationSettings({ memberId }: { memberId: string }) {
  const preferences = useAsync(() => getNotificationPreferences(memberId), [memberId])
  const save = useAction(saveNotificationPreferences, { success: 'Notification settings saved.' })
  const options = [
    { key: 'membershipReminders', label: 'Membership and payment reminders', description: 'Plan ending soon and pending payments.' },
    { key: 'activityReminders', label: 'Activity reminders', description: 'A nudge when you have not visited for a while.' },
    { key: 'announcements', label: 'Gym announcements', description: 'News and timings from the gym. Pinned notices always show.' },
  ] as const
  return (
    <Card>
      <CardHeader title="Notifications" description="Shown in your in-app inbox." />
      <CardContent className="space-y-4">
        <AsyncView state={preferences} loading={<Skeleton className="h-32" />}>
          {(current) => (
            <div className="space-y-4">
              {options.map((option) => (
                <Switch
                  key={option.key}
                  checked={current[option.key]}
                  disabled={save.isBusy}
                  onChange={(checked) => void save.run(memberId, { ...current, [option.key]: checked })}
                  label={option.label}
                  description={option.description}
                />
              ))}
            </div>
          )}
        </AsyncView>
      </CardContent>
    </Card>
  )
}

/** Real backend: who is signed in, trainer sharing consent, and sign out. */
function AccountCard({ member }: { member: MemberSummary }) {
  const auth = useAuth()
  const share = useAction(setFitnessSharing, { success: (on) => (on ? 'Your trainer can now see your fitness logs.' : 'Your fitness logs are private again.') })
  const shared = member.shareFitnessWithTrainer ?? false
  return (
    <Card>
      <CardHeader title="Account" description={auth.status === 'ready' ? `Signed in as ${auth.profile.email}` : undefined} />
      <CardContent className="space-y-5">
        <Switch
          checked={shared}
          disabled={share.isBusy || !member.trainerId}
          onChange={(checked) => void share.run(checked)}
          label="Share my fitness logs with my trainer"
          description={
            member.trainerId
              ? 'Workouts, food diary, targets and measurements. Your gym owner never sees them. Progress photos are never shared.'
              : 'You do not have an assigned trainer.'
          }
        />
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </CardContent>
    </Card>
  )
}

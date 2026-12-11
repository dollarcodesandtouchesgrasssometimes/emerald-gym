import { Bell, MessageCircle, Pencil, Play, Smartphone, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  AsyncView,
  Button,
  ButtonLink,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Dialog,
  Drawer,
  EmptyState,
  FieldGroup,
  Input,
  Notice,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
  Switch,
  Textarea,
} from '@/components/ui'
import { notificationChannelConnection, notificationChannelLabels } from '@/config/business'
import { usesSupabase } from '@/config/data-source'
import { ChannelStatusBadge, DeliveryLog, deliveryStatusLabels } from '@/features/messaging'
import { useAction } from '@/hooks/useAction'
import { useAsync } from '@/hooks/useAsync'
import { formatDateTime, formatNumber } from '@/lib/format'
import { automationKindInfo, listAutomationRules, previewRule, runRuleNow, saveAutomationRule, setRuleEnabled } from '@/services/messaging'
import { useSettings } from '@/store/settings'
import type { AutomationRule, NotificationChannel } from '@/types/gym'

const CHANNELS: NotificationChannel[] = ['in_app', 'push', 'whatsapp']
const channelIcons = { in_app: Bell, push: Smartphone, whatsapp: MessageCircle }

function ruleSchedule(rule: AutomationRule): string {
  switch (rule.kind) {
    case 'membership_expiry':
      return `${rule.offsetDays} ${rule.offsetDays === 1 ? 'day' : 'days'} before a plan ends`
    case 'overdue_payment':
      return `${rule.offsetDays} ${rule.offsetDays === 1 ? 'day' : 'days'} after an unpaid term starts`
    case 'inactive_member':
      return `After ${rule.offsetDays} ${rule.offsetDays === 1 ? 'day' : 'days'} without a visit`
    case 'welcome':
      return 'On the first day of a first membership'
    case 'periodic_report':
      return rule.frequency === 'daily' ? 'Every morning' : rule.frequency === 'weekly' ? 'Every Monday morning' : 'On the 1st of each month'
  }
}

/** Rules that would send reminders and reports. Runs are simulated; nothing leaves the app. */
export function AutomationsPage() {
  const rules = useAsync(listAutomationRules)
  const [editing, setEditing] = useState<AutomationRule | null>(null)
  const [previewing, setPreviewing] = useState<AutomationRule | null>(null)
  const toggle = useAction(setRuleEnabled, { success: 'Rule updated.' })
  const run = useAction(runRuleNow, {
    success: ({ recipients, deliveries }) =>
      usesSupabase ? (recipients === 0 ? 'Ran the rule: no new messages (nobody matches, or they already got this one).' : `Sent ${recipients} in-app ${recipients === 1 ? 'message' : 'messages'}. WhatsApp and push are not connected.`)
      : recipients === 0 ? 'Ran the rule: nobody matches today, so nothing was queued.' : `Simulated run for ${recipients} ${recipients === 1 ? 'recipient' : 'recipients'}: ${deliveries.map((item) => `${notificationChannelLabels[item.channel]} ${deliveryStatusLabels[item.status].toLowerCase()}`).join(', ')}.`,
  })

  return (
    <>
      <PageHeader title="Automations" description="Reminders and reports that run on a schedule." />
      {usesSupabase ? (
        <Notice title="In-app messages are real; WhatsApp and push are not connected" className="mb-6">
          Enabled rules run every morning at 8:00 (if the daily schedule is set up) and when you press “Run now”. Each member gets a reminder at most once per event, however often the rules run. WhatsApp and push are recorded as “not connected” until a provider is configured.
        </Notice>
      ) : (
        <Notice tone="simulation" title="Automations are simulated" className="mb-6">
          No scheduler or messaging service is connected yet. “Run now” calculates who would receive each message today and records it in the delivery log. WhatsApp and push need backend integrations before anything is actually sent.
        </Notice>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <AsyncView state={rules} loading={<Skeleton className="h-96 rounded-xl" />}>
          {(data) =>
            data.length === 0 ? (
              <Card><EmptyState title="No automation rules" /></Card>
            ) : (
              <ul className="space-y-4">
                {data.map((rule) => (
                  <li key={rule.id}>
                    <Card className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{automationKindInfo[rule.kind].title}</p>
                          <h2 className="font-semibold">{rule.name}</h2>
                          <p className="text-sm text-muted-foreground">{ruleSchedule(rule)}</p>
                        </div>
                        <Switch checked={rule.isEnabled} onChange={(checked) => toggle.run(rule.id, checked)} disabled={toggle.isBusy} label={`${rule.name} enabled`} hideLabel />
                      </div>
                      <blockquote className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">{rule.messageTemplate}</blockquote>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {rule.channels.map((channel) => <ChannelStatusBadge key={channel} channel={channel} />)}
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                        <p className="text-xs text-muted-foreground">{rule.lastRunAt ? `Last run ${formatDateTime(rule.lastRunAt)}` : 'Never run'}</p>
                        <div className="flex flex-wrap gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setPreviewing(rule)}>
                            <Users aria-hidden="true" /> Who gets it today
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditing(rule)}>
                            <Pencil aria-hidden="true" /> Edit
                          </Button>
                          <Button variant="secondary" size="sm" disabled={!rule.isEnabled || run.isBusy} onClick={() => run.run(rule.id)} title={rule.isEnabled ? undefined : 'Turn the rule on first'}>
                            <Play aria-hidden="true" /> Run now
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )
          }
        </AsyncView>
        <div className="space-y-6">
          <IntegrationStatus />
          <DeliveryLog />
        </div>
      </div>

      <Drawer width="lg" open={editing !== null} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.name}` : 'Edit rule'}>
        {editing && <RuleForm rule={editing} onDone={() => setEditing(null)} />}
      </Drawer>
      <Dialog size="lg" open={previewing !== null} onClose={() => setPreviewing(null)} title="Who gets it today" description={previewing?.name}>
        {previewing && <RulePreview rule={previewing} />}
      </Dialog>
    </>
  )
}

function IntegrationStatus() {
  const { notifications } = useSettings()
  return (
    <Card>
      <CardHeader title="Channels" description="Connection status" action={<ButtonLink to="/owner/settings?section=notifications" variant="ghost" size="sm">Settings</ButtonLink>} />
      <CardContent className="space-y-3 pt-3">
        {CHANNELS.map((channel) => {
          const Icon = channelIcons[channel]
          const enabled = notifications.enabledChannels[channel]
          const connection = notificationChannelConnection[channel]
          return (
            <div key={channel} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <Icon className="size-4" aria-hidden="true" /> {notificationChannelLabels[channel]}
              </span>
              {!enabled ? (
                <StatusBadge tone="neutral">Off</StatusBadge>
              ) : connection === 'simulated' ? (
                <StatusBadge tone="info">Simulated</StatusBadge>
              ) : (
                <StatusBadge tone="warning">Not connected</StatusBadge>
              )}
            </div>
          )
        })}
        <p className="text-xs text-muted-foreground">WhatsApp needs a WhatsApp Business API provider; push needs a mobile app or web push service. Both come with the backend phase.</p>
      </CardContent>
    </Card>
  )
}

function RulePreview({ rule }: { rule: AutomationRule }) {
  const preview = useAsync(() => previewRule(rule), [rule.id, rule.messageTemplate, rule.offsetDays, rule.frequency, rule.channels.join()])
  return (
    <AsyncView state={preview} loading={<Skeleton className="h-40" />}>
      {(data) => (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {data.channels.map((item) => (
              <StatusBadge key={item.channel} tone={item.status === 'simulated' ? 'info' : 'neutral'}>
                {notificationChannelLabels[item.channel]}: {deliveryStatusLabels[item.status]}
              </StatusBadge>
            ))}
          </div>
          {data.matches.length === 0 ? (
            <EmptyState title="Nobody matches today" description="The rule would not send anything if it ran now." className="py-6" />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{formatNumber(data.matches.length)} {data.matches.length === 1 ? 'recipient' : 'recipients'} today.</p>
              <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
                {data.matches.map((match, index) => (
                  <li key={`${match.recipient}-${index}`} className="space-y-1 p-3 text-sm">
                    <p className="font-medium">{match.recipient}</p>
                    <p className="text-muted-foreground">{match.message}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </AsyncView>
  )
}

function RuleForm({ rule, onDone }: { rule: AutomationRule; onDone: () => void }) {
  const [values, setValues] = useState<AutomationRule>(rule)
  const save = useAction(saveAutomationRule, { success: 'Rule saved.' })
  const errors = save.fieldErrors
  const info = automationKindInfo[rule.kind]
  const usesOffset = rule.kind === 'membership_expiry' || rule.kind === 'overdue_payment' || rule.kind === 'inactive_member'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if ((await save.run(values)).ok) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <p className="text-sm text-muted-foreground">{info.description}</p>
      <Input label="Rule name" required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={errors.name} />
      {usesOffset && (
        <Input
          label={rule.kind === 'membership_expiry' ? 'Days before the plan ends' : rule.kind === 'inactive_member' ? 'Days without a visit' : 'Days after the term starts'}
          type="number"
          min="0"
          max="60"
          value={String(values.offsetDays)}
          onChange={(event) => setValues({ ...values, offsetDays: Number(event.target.value) })}
          error={errors.offsetDays}
        />
      )}
      {rule.kind === 'periodic_report' && (
        <Select label="Frequency" value={values.frequency} onChange={(event) => setValues({ ...values, frequency: event.target.value as AutomationRule['frequency'] })} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />
      )}
      <FieldGroup legend="Channels">
        {errors.channels && <p className="text-sm text-danger">{errors.channels}</p>}
        {CHANNELS.map((channel) => (
          <Checkbox
            key={channel}
            checked={values.channels.includes(channel)}
            onChange={() => setValues((current) => ({ ...current, channels: current.channels.includes(channel) ? current.channels.filter((item) => item !== channel) : [...current.channels, channel] }))}
            label={notificationChannelLabels[channel]}
            description={notificationChannelConnection[channel] === 'not_connected' ? 'Not connected: recorded only, nothing is sent.' : 'Simulated in this demo.'}
          />
        ))}
      </FieldGroup>
      <Textarea
        label="Message"
        rows={4}
        value={values.messageTemplate}
        onChange={(event) => setValues({ ...values, messageTemplate: event.target.value })}
        error={errors.messageTemplate}
        hint={`Placeholders: ${info.placeholders.join(' ')}`}
      />
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={save.isBusy}>{save.isBusy ? 'Saving…' : 'Save rule'}</Button>
      </div>
    </form>
  )
}

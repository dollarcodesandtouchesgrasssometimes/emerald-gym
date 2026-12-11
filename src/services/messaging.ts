import { usesSupabase } from '@/config/data-source'
import { notificationChannelConnection } from '@/config/business'
import { getMembershipStatus } from '@/domain/membership'
import { membershipBalance } from '@/domain/payments'
import { createErrors, isBlank } from '@/domain/validation'
import { localDateOf, nowIso, today } from '@/lib/clock'
import { addDays, daysBetween } from '@/lib/dates'
import { formatDate, formatMoney } from '@/lib/format'
import { getSettings } from '@/store/settings'
import type { Id } from '@/types/common'
import type { Announcement, AnnouncementAudience, AutomationRule, NotificationChannel, NotificationDelivery } from '@/types/gym'
import { db, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { callRemote } from './remote/sync'
import { memberFullName } from './shared'

/**
 * Announcements, automation rules and the (simulated) delivery log.
 *
 * NOTHING is actually sent. There is no WhatsApp, push or email integration in this
 * build. Each "send" writes a delivery record whose status says what would happen:
 *   simulated      in-app message (stored only in this demo)
 *   not_connected  the channel needs a backend integration that does not exist yet
 *   disabled       the channel is switched off in Settings
 */

export const audienceLabels: Record<AnnouncementAudience, string> = {
  all: 'All members',
  active_members: 'Active members',
  expiring_members: 'Memberships expiring soon',
  trainers: 'Trainers',
}

function deliveryStatus(channel: NotificationChannel): NotificationDelivery['status'] {
  if (!getSettings().notifications.enabledChannels[channel]) return 'disabled'
  return notificationChannelConnection[channel]
}

function audienceRecipients(data: MockDatabase, audience: AnnouncementAudience): number {
  const onDate = today()
  if (audience === 'trainers') return data.trainers.length
  const members = data.members.filter((member) => !member.archivedAt)
  if (audience === 'all') return members.length
  return members.filter((member) => {
    const covering = data.memberships.find((term) => term.memberId === member.id && term.startDate <= onDate && onDate <= term.endDate)
    if (!covering) return false
    return audience === 'active_members' || getMembershipStatus(covering, onDate) === 'expiring'
  }).length
}

/** How many people each audience reaches today. */
export function getAudienceSizes(): Promise<Record<AnnouncementAudience, number>> {
  const data = db()
  return respond({
    all: audienceRecipients(data, 'all'),
    active_members: audienceRecipients(data, 'active_members'),
    expiring_members: audienceRecipients(data, 'expiring_members'),
    trainers: audienceRecipients(data, 'trainers'),
  })
}

// --- Announcements ------------------------------------------------------------

/** Pinned first, then newest first. Pass `publishedOnly` for the member portal. */
export function listAnnouncements({ publishedOnly = true }: { publishedOnly?: boolean } = {}): Promise<Announcement[]> {
  return respond(
    db()
      .announcements.filter((item) => !publishedOnly || item.status === 'published')
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt)),
  )
}

export interface AnnouncementInput {
  title: string
  body: string
  audience: AnnouncementAudience
  channels: NotificationChannel[]
  isPinned: boolean
}

export function validateAnnouncement(input: AnnouncementInput): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.title)) check.add('title', 'Enter a title.')
  else if (input.title.length > 80) check.add('title', 'Keep the title under 80 characters.')
  if (isBlank(input.body)) check.add('body', 'Write the message.')
  else if (input.body.length > 1000) check.add('body', 'Keep the message under 1,000 characters.')
  if (!input.channels.length) check.add('channels', 'Choose at least one channel.')
  return check.errors
}

function recordDeliveries(draft: MockDatabase, source: NotificationDelivery['source'], channels: NotificationChannel[], recipientCount: number, message: string): NotificationDelivery[] {
  const createdAt = nowIso()
  const created = channels.map((channel) => ({ id: newId('dl'), source, recipientCount, channel, status: deliveryStatus(channel), message, createdAt }))
  draft.deliveries.push(...created)
  return created
}

/** Saves a draft, or saves and publishes. Publishing records simulated deliveries. */
export function saveAnnouncement(input: AnnouncementInput, { publish, announcementId }: { publish: boolean; announcementId?: Id }): Promise<{ announcement: Announcement; deliveries: NotificationDelivery[] }> {
  return perform(() => {
    const errors = validateAnnouncement(input)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      let announcement = draft.announcements.find((item) => item.id === announcementId)
      const values = { title: input.title.trim(), body: input.body.trim(), audience: input.audience, channels: input.channels, isPinned: input.isPinned }
      if (announcement) Object.assign(announcement, values)
      else {
        announcement = { id: newId('ann'), ...values, status: 'draft', createdAt: nowIso(), publishedAt: null }
        draft.announcements.push(announcement)
      }
      let deliveries: NotificationDelivery[] = []
      if (publish && announcement.status === 'draft') {
        announcement.status = 'published'
        announcement.publishedAt = nowIso()
        deliveries = recordDeliveries(draft, { kind: 'announcement', id: announcement.id, label: announcement.title }, announcement.channels, audienceRecipients(draft, announcement.audience), announcement.body)
      }
      return { announcement, deliveries }
    })
  })
}

/** Moves a published announcement back to draft (hides it from members). Sent messages cannot be recalled. */
export function unpublishAnnouncement(announcementId: Id): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      const announcement = draft.announcements.find((item) => item.id === announcementId)
      if (!announcement) throw new ServiceError('This announcement no longer exists.')
      announcement.status = 'draft'
      announcement.publishedAt = null
    }),
  )
}

export function deleteAnnouncement(announcementId: Id): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      draft.announcements = draft.announcements.filter((item) => item.id !== announcementId)
    }),
  )
}

// --- Automations -----------------------------------------------------------------

export const automationKindInfo: Record<AutomationRule['kind'], { title: string; description: string; placeholders: string[] }> = {
  membership_expiry: { title: 'Membership expiry', description: 'Reminds members before their plan ends.', placeholders: ['{firstName}', '{planName}', '{endDate}', '{gymName}'] },
  overdue_payment: { title: 'Overdue payment', description: 'Reminds members with an unpaid balance after the term started. Repeats at most once a week.', placeholders: ['{firstName}', '{amount}', '{planName}', '{gymName}'] },
  inactive_member: { title: 'Inactive member', description: 'Nudges members with an active plan who have not visited for a while. At most once a week.', placeholders: ['{firstName}', '{daysAway}', '{gymName}'] },
  welcome: { title: 'Welcome message', description: 'Greets members on the first day of their first membership.', placeholders: ['{firstName}', '{planName}', '{gymName}'] },
  periodic_report: { title: 'Business summary', description: 'Sends the owner a business summary (shown in the delivery log).', placeholders: ['{period}', '{activeMembers}', '{revenue}', '{checkIns}', '{newMembers}', '{gymName}'] },
}

export function listAutomationRules(): Promise<AutomationRule[]> {
  return respond(db().automationRules)
}

interface RuleMatch {
  recipient: string
  message: string
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

/** Who a rule would message today, with each rendered message. */
function matchRule(data: MockDatabase, rule: AutomationRule): RuleMatch[] {
  const onDate = today()
  const gymName = getSettings().profile.displayName
  const plans = new Map(data.membershipPlans.map((plan) => [plan.id, plan]))
  const members = new Map(data.members.filter((member) => !member.archivedAt).map((member) => [member.id, member]))

  if (rule.kind === 'periodic_report') {
    const days = rule.frequency === 'daily' ? 1 : rule.frequency === 'weekly' ? 7 : 30
    const since = addDays(onDate, -days + 1)
    const revenue = data.payments.filter((payment) => payment.status === 'paid' && (payment.paidAt ?? '').slice(0, 10) >= since)
    const active = [...members.values()].filter((member) => data.memberships.some((term) => term.memberId === member.id && term.startDate <= onDate && onDate <= term.endDate))
    const currency = getSettings().regional.currency
    return [{
      recipient: 'Owner',
      message: fill(rule.messageTemplate, {
        gymName,
        period: rule.frequency[0].toUpperCase() + rule.frequency.slice(1),
        newMembers: String(data.members.filter((member) => member.joinedOn >= since).length),
        activeMembers: String(active.length),
        revenue: formatMoney({ amountMinor: revenue.reduce((sum, payment) => sum + payment.amount.amountMinor, 0), currency }),
        checkIns: String(data.attendance.filter((record) => record.checkInAt.slice(0, 10) >= since).length),
      }),
    }]
  }

  if (rule.kind === 'inactive_member') {
    return [...members.values()].flatMap((member) => {
      const term = data.memberships.find((item) => item.memberId === member.id && item.startDate <= onDate && onDate <= item.endDate)
      if (!term) return []
      const visits = data.attendance.filter((record) => record.memberId === member.id).map((record) => localDateOf(record.checkInAt)).sort()
      const last = visits.at(-1) ?? term.startDate
      const daysAway = daysBetween(last, onDate)
      return daysAway >= Math.max(rule.offsetDays, 1) ? [{ recipient: memberFullName(member), message: fill(rule.messageTemplate, { firstName: member.firstName, gymName, daysAway: String(daysAway) }) }] : []
    })
  }

  return data.memberships.flatMap((term) => {
    const member = members.get(term.memberId)
    if (!member) return []
    const planName = plans.get(term.planId)?.name ?? 'membership'
    const base = { firstName: member.firstName, planName, gymName, endDate: formatDate(term.endDate, 'medium') }
    const recipient = memberFullName(member)
    if (rule.kind === 'membership_expiry') {
      const renewed = data.memberships.some((other) => other.memberId === term.memberId && other.startDate > term.endDate)
      return !renewed && daysBetween(onDate, term.endDate) === rule.offsetDays ? [{ recipient, message: fill(rule.messageTemplate, base) }] : []
    }
    if (rule.kind === 'overdue_payment') {
      const balance = membershipBalance(term, data.payments, onDate)
      const daysLate = daysBetween(term.startDate, onDate)
      return balance.due.amountMinor > 0 && daysLate >= rule.offsetDays ? [{ recipient, message: fill(rule.messageTemplate, { ...base, amount: formatMoney(balance.due) }) }] : []
    }
    // welcome
    return term.kind === 'new' && term.startDate === onDate ? [{ recipient, message: fill(rule.messageTemplate, base) }] : []
  })
}

export interface RulePreview {
  matches: RuleMatch[]
  channels: { channel: NotificationChannel; status: NotificationDelivery['status'] }[]
}

/** Dry run: who would be messaged today and how each channel would behave. */
export function previewRule(rule: AutomationRule): Promise<RulePreview> {
  const data = db()
  return respond({ matches: matchRule(data, rule), channels: rule.channels.map((channel) => ({ channel, status: deliveryStatus(channel) })) })
}

export function validateRule(rule: AutomationRule): Record<string, string> {
  const check = createErrors()
  if (isBlank(rule.name)) check.add('name', 'Enter a name.')
  if (isBlank(rule.messageTemplate)) check.add('messageTemplate', 'Write the message.')
  if (!rule.channels.length) check.add('channels', 'Choose at least one channel.')
  if ((rule.kind === 'membership_expiry' || rule.kind === 'overdue_payment' || rule.kind === 'inactive_member') && !(rule.offsetDays >= 0 && rule.offsetDays <= 60)) {
    check.add('offsetDays', 'Enter 0 to 60 days.')
  }
  return check.errors
}

export function saveAutomationRule(rule: AutomationRule): Promise<AutomationRule> {
  return perform(() => {
    const errors = validateRule(rule)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const index = draft.automationRules.findIndex((item) => item.id === rule.id)
      if (index === -1) throw new ServiceError('This rule no longer exists.')
      draft.automationRules[index] = { ...rule, name: rule.name.trim(), messageTemplate: rule.messageTemplate.trim() }
      return draft.automationRules[index]
    })
  })
}

export function setRuleEnabled(ruleId: Id, isEnabled: boolean): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      const rule = draft.automationRules.find((item) => item.id === ruleId)
      if (!rule) throw new ServiceError('This rule no longer exists.')
      rule.isEnabled = isEnabled
    }),
  )
}

/**
 * "Run now". Demo: records simulated deliveries for today's matches. Real backend: the
 * database runner sends in-app messages (each member at most once per event) and records
 * WhatsApp/push as "not connected". The same runner runs every morning (pg_cron).
 */
export function runRuleNow(ruleId: Id): Promise<{ recipients: number; deliveries: NotificationDelivery[] }> {
  if (usesSupabase) {
    const rule = db().automationRules.find((item) => item.id === ruleId)
    if (rule && !rule.isEnabled) return Promise.reject(new ServiceError('Turn the rule on before running it.'))
    const before = new Set(db().deliveries.map((item) => item.id))
    return callRemote((sb) => sb.rpc('run_automations_now' as never, { p_rule_id: ruleId } as never)).then((sent) => ({
      recipients: Number(sent),
      deliveries: db().deliveries.filter((item) => !before.has(item.id)),
    }))
  }
  return perform(() =>
    mutate((draft) => {
      const rule = draft.automationRules.find((item) => item.id === ruleId)
      if (!rule) throw new ServiceError('This rule no longer exists.')
      if (!rule.isEnabled) throw new ServiceError('Turn the rule on before running it.')
      const matches = matchRule(draft, rule)
      rule.lastRunAt = nowIso()
      if (!matches.length) return { recipients: 0, deliveries: [] }
      const deliveries = recordDeliveries(draft, { kind: 'automation', id: rule.id, label: rule.name }, rule.channels, matches.length, matches[0].message)
      return { recipients: matches.length, deliveries }
    }),
  )
}

/** Newest first. */
export function listDeliveries(limit = 50): Promise<NotificationDelivery[]> {
  return respond([...db().deliveries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit))
}

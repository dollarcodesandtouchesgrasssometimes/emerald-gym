import type { Id, Money } from '@/types/common'
import { ServiceError } from './mock-latency'

/**
 * Boundaries for paid outside services. None is connected: every provider below reports
 * `not_configured`, and calling one throws a clear error instead of pretending.
 *
 * Rules for whoever connects one later:
 * - The provider runs on the server (a Supabase Edge Function), never in the browser. API
 *   keys and webhook secrets live in the function's secrets, not in `VITE_*` variables.
 * - A payment counts as paid only after the server verifies the provider's signed webhook
 *   and records it through a database function. The browser's "success" redirect proves nothing.
 * - Each provider is also switched on per gym in settings; the database must check that
 *   independently of the app's feature flags.
 * The AI assistant has its own interface in `assistant-provider.ts` (same rules).
 */

export type IntegrationKind = 'payments' | 'email' | 'whatsapp' | 'push' | 'ai'
export type IntegrationState = 'not_configured' | 'simulated' | 'connected'

export interface IntegrationInfo {
  kind: IntegrationKind
  label: string
  /** Providers this interface is shaped for. */
  candidates: string[]
  state: IntegrationState
  note: string
}

/** Online checkout (Razorpay, Cashfree, Stripe). */
export interface PaymentGatewayProvider {
  id: 'razorpay' | 'cashfree' | 'stripe'
  /** Server creates an order for the amount still owed and returns where to send the member. */
  createCheckout(input: { membershipId: Id; amount: Money; returnUrl: string }): Promise<{ checkoutUrl: string; providerOrderId: string }>
}

/** One outgoing message (email, WhatsApp template message or push). */
export interface MessageProvider {
  channel: 'email' | 'whatsapp' | 'push'
  send(input: { memberId: Id; title: string; body: string; dedupeKey: string }): Promise<{ providerMessageId: string }>
}

export const integrations: IntegrationInfo[] = [
  { kind: 'payments', label: 'Online payments', candidates: ['Razorpay', 'Cashfree', 'Stripe'], state: 'not_configured', note: 'Card and wallet checkout stay off. Members pay by UPI, bank transfer or at the desk, and you approve after checking the money arrived.' },
  { kind: 'email', label: 'Email', candidates: ['Resend', 'Amazon SES'], state: 'not_configured', note: 'Sign-in and password emails come from Supabase Auth. Reminder emails are not sent.' },
  { kind: 'whatsapp', label: 'WhatsApp messages', candidates: ['WhatsApp Business Platform'], state: 'not_configured', note: 'Automatic messages are recorded as “not connected”. Click-to-chat buttons open WhatsApp on your device instead.' },
  { kind: 'push', label: 'Push notifications', candidates: ['Firebase Cloud Messaging', 'Web Push'], state: 'not_configured', note: 'Members see reminders in the in-app inbox only.' },
  { kind: 'ai', label: 'AI assistant', candidates: ['Claude API'], state: 'simulated', note: 'The assistant uses predefined demo answers. Turn it off under Modules.' },
]

const notConnected = (label: string) => new ServiceError(`${label} is not connected yet. Nothing was sent or charged.`)

/** The active payment gateway, or an error saying none is connected. */
export function paymentGateway(): PaymentGatewayProvider {
  throw notConnected('Online payment')
}

/** The provider for a channel, or an error saying none is connected. In-app messages need none. */
export function messageProvider(channel: MessageProvider['channel']): MessageProvider {
  throw notConnected(integrations.find((item) => item.kind === channel)!.label)
}

import type { PaymentMethod } from '@/types/common'
import type { NotificationChannel, PaymentChannel } from '@/types/gym'
import { defaultFeatureFlags, type FeatureFlags } from './features'

/**
 * Business settings: everything a white-label client can change from the Settings
 * screen. This file holds the DEFAULTS. The live values (with the owner's edits) come
 * from `store/settings.ts`, which saves them in the browser until a backend exists.
 *
 * Brand identity used at build time (index.html title, storage keys) stays in `brand.ts`.
 */

export type AccentPreset = 'emerald' | 'ocean' | 'violet' | 'amber'

export interface OpeningHours {
  /** 0 = Sunday ... 6 = Saturday. */
  dayOfWeek: number
  isClosed: boolean
  /** 'HH:MM' 24-hour. */
  open: string
  close: string
}

export interface BusinessSettings {
  profile: {
    displayName: string
    legalName: string
    tagline: string
    email: string
    phone: string
    address: { line1: string; city: string; region: string; postalCode: string; country: string }
  }
  openingHours: OpeningHours[]
  branding: {
    /** Small data URL kept in browser storage for preview. Real uploads need a backend. */
    logoDataUrl: string | null
    accent: AccentPreset
  }
  regional: {
    /** BCP 47 locale, e.g. 'en-IN', 'en-US'. */
    locale: string
    /** IANA timezone, e.g. 'Asia/Kolkata'. */
    timeZone: string
    /** ISO 4217 currency code, e.g. 'INR', 'USD'. */
    currency: string
    /** 0 = Sunday, 1 = Monday. */
    weekStartsOn: number
  }
  payments: {
    enabledMethods: Record<PaymentMethod, boolean>
    /** Shown on the payment QR for UPI transfers. Display only: no money moves in the app. */
    upiId: string
    payeeName: string
    bankName: string
    bankAccountName: string
  }
  checkIn: {
    qrEnabled: boolean
    /** Refuse QR check-in when the membership is expired. */
    requireActiveMembership: boolean
  }
  notifications: {
    enabledChannels: Record<NotificationChannel, boolean>
  }
  /** WhatsApp click-to-chat: opens WhatsApp on the owner's device with a typed message. Nothing is sent by the app. */
  whatsapp: {
    /** Added to local phone numbers, e.g. '91'. */
    countryCode: string
    /** Placeholders: {name}, {gym}, {plan}, {endDate}, {amount}. */
    renewalTemplate: string
    duesTemplate: string
  }
  features: FeatureFlags
}

const weekday = (dayOfWeek: number, open: string, close: string): OpeningHours => ({ dayOfWeek, isClosed: false, open, close })

export const defaultBusinessSettings: BusinessSettings = {
  profile: {
    displayName: 'Emerald Gym',
    legalName: 'Emerald Fitness Studio Pvt. Ltd.',
    tagline: 'Membership management',
    email: 'hello@emeraldgym.example',
    phone: '+91 98765 43210',
    address: { line1: '42 Residency Road', city: 'Bengaluru', region: 'Karnataka', postalCode: '560025', country: 'IN' },
  },
  openingHours: [
    { dayOfWeek: 0, isClosed: false, open: '07:00', close: '13:00' },
    weekday(1, '05:30', '22:00'),
    weekday(2, '05:30', '22:00'),
    weekday(3, '05:30', '22:00'),
    weekday(4, '05:30', '22:00'),
    weekday(5, '05:30', '22:00'),
    weekday(6, '06:00', '20:00'),
  ],
  branding: { logoDataUrl: null, accent: 'emerald' },
  regional: { locale: 'en-IN', timeZone: 'Asia/Kolkata', currency: 'INR', weekStartsOn: 1 },
  payments: {
    enabledMethods: { cash: true, upi: true, bank_transfer: true, card: true, wallet: false },
    upiId: 'emeraldgym@okdemo',
    payeeName: 'Emerald Fitness Studio',
    bankName: 'Demo Bank',
    bankAccountName: 'Emerald Fitness Studio Pvt. Ltd.',
  },
  checkIn: { qrEnabled: true, requireActiveMembership: true },
  notifications: { enabledChannels: { in_app: true, push: false, whatsapp: false } },
  whatsapp: {
    countryCode: '91',
    renewalTemplate: 'Hi {name}, your {plan} membership at {gym} ends on {endDate}. Reply here or visit the desk to renew.',
    duesTemplate: 'Hi {name}, a balance of {amount} is due on your {plan} membership at {gym}. You can pay by UPI in the app or at the desk.',
  },
  features: defaultFeatureFlags,
}

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI / QR',
  bank_transfer: 'Bank transfer',
  card: 'Card (gateway)',
  wallet: 'Wallet (gateway)',
}

/** Which channel each method uses. Drives verification rules. */
export const paymentMethodChannel: Record<PaymentMethod, PaymentChannel> = {
  cash: 'cash',
  upi: 'manual_transfer',
  bank_transfer: 'manual_transfer',
  card: 'gateway',
  wallet: 'gateway',
}

export const notificationChannelLabels: Record<NotificationChannel, string> = {
  in_app: 'In-app',
  push: 'Push notification',
  whatsapp: 'WhatsApp',
}

/**
 * Whether a messaging integration exists. Nothing is connected in this frontend-only
 * build: in-app messages are stored locally as a simulation, the others need a backend.
 */
export const notificationChannelConnection: Record<NotificationChannel, 'simulated' | 'not_connected'> = {
  in_app: 'simulated',
  push: 'not_connected',
  whatsapp: 'not_connected',
}

export const supportedLocales = [
  { value: 'en-IN', label: 'English (India)' },
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'en-AE', label: 'English (UAE)' },
  { value: 'hi-IN', label: 'Hindi (India)' },
]

export const supportedCurrencies = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'JPY']

export const supportedTimeZones = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
]

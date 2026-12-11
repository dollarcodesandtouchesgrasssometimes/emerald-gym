import type { Money } from '@/types/common'
import { minorUnitFactor } from './format'

/**
 * UPI payment link (NPCI "upi://pay" format) for the payment QR. Any UPI app opens it with
 * the payee filled in. UPI is rupees only, so an amount in another currency is left out.
 * No money moves in the app: the owner still verifies the transfer before approving.
 */
export function upiPayUri({ upiId, payeeName, amount, note }: { upiId: string; payeeName: string; amount?: Money; note?: string }): string {
  const params = new URLSearchParams({ pa: upiId.trim(), pn: payeeName.trim() })
  if (amount && amount.currency === 'INR' && amount.amountMinor > 0) {
    params.set('am', (amount.amountMinor / minorUnitFactor('INR')).toFixed(2))
    params.set('cu', 'INR')
  }
  if (note?.trim()) params.set('tn', note.trim().slice(0, 50))
  return `upi://pay?${params.toString().replace(/\+/g, '%20')}`
}

/**
 * WhatsApp click-to-chat link (wa.me). Opens WhatsApp on the owner's own device with the
 * message typed in; the owner presses send. Nothing is sent by the app.
 * Returns null when the phone number cannot be a real number.
 */
export function whatsAppChatUrl(phone: string, message: string, defaultCountryCode: string): string | null {
  const trimmed = phone.trim()
  let digits = trimmed.replace(/\D/g, '')
  if (!trimmed.startsWith('+')) {
    digits = digits.replace(/^0+/, '')
    const code = defaultCountryCode.replace(/\D/g, '')
    // A local number (10 digits or fewer) gets the gym's country code.
    if (digits.length <= 10) digits = code + digits
  }
  if (digits.length < 8 || digits.length > 15) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/** Fills {placeholders}; unknown ones are left as typed so the owner can spot them. */
export function fillMessage(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

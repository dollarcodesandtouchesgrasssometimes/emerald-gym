import { MessageCircle } from 'lucide-react'
import { buttonClasses } from '@/components/ui'
import { fillMessage, whatsAppChatUrl } from '@/lib/deep-links'
import { useSettings } from '@/store/settings'

interface WhatsAppButtonProps {
  phone: string
  template: 'renewal' | 'dues'
  /** Values for {name}, {plan}, {endDate}, {amount}. {gym} is filled from settings. */
  values: Record<string, string>
  /** Accessible name, e.g. "Message Asha on WhatsApp". */
  label: string
  compact?: boolean
}

/** Opens WhatsApp on this device with a prefilled message. The owner presses send there. */
export function WhatsAppButton({ phone, template, values, label, compact }: WhatsAppButtonProps) {
  const { whatsapp, profile } = useSettings()
  const text = fillMessage(template === 'renewal' ? whatsapp.renewalTemplate : whatsapp.duesTemplate, { gym: profile.displayName, ...values })
  const href = whatsAppChatUrl(phone, text, whatsapp.countryCode)
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title="Opens WhatsApp with the message typed in. You press send." className={buttonClasses('secondary', 'sm')}>
      <MessageCircle aria-hidden="true" />
      {!compact && 'WhatsApp'}
    </a>
  )
}

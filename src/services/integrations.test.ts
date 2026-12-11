import { describe, expect, it } from 'vitest'
import { integrations, messageProvider, paymentGateway } from './integrations'

describe('integrations', () => {
  it('connects nothing that costs money', () => {
    expect(integrations.filter((item) => item.state === 'connected')).toEqual([])
  })
  it('refuses to charge or send instead of pretending', () => {
    expect(() => paymentGateway()).toThrow(/not connected.*Nothing was sent or charged/)
    for (const channel of ['email', 'whatsapp', 'push'] as const) expect(() => messageProvider(channel)).toThrow(/not connected/)
  })
})

import { describe, expect, it } from 'vitest'
import { fillMessage, upiPayUri, whatsAppChatUrl } from './deep-links'

describe('upiPayUri', () => {
  it('includes payee, rupee amount with two decimals and a note', () => {
    expect(upiPayUri({ upiId: 'gym@okbank', payeeName: 'Emerald Gym', amount: { amountMinor: 250050, currency: 'INR' }, note: 'EG-1001 renewal' }))
      .toBe('upi://pay?pa=gym%40okbank&pn=Emerald%20Gym&am=2500.50&cu=INR&tn=EG-1001%20renewal')
  })
  it('leaves out amounts that are not rupees or not positive', () => {
    expect(upiPayUri({ upiId: 'a@b', payeeName: 'X', amount: { amountMinor: 1000, currency: 'USD' } })).toBe('upi://pay?pa=a%40b&pn=X')
    expect(upiPayUri({ upiId: 'a@b', payeeName: 'X', amount: { amountMinor: 0, currency: 'INR' } })).toBe('upi://pay?pa=a%40b&pn=X')
  })
})

describe('whatsAppChatUrl', () => {
  it('adds the country code to local numbers', () => {
    expect(whatsAppChatUrl('98765 43210', 'Hi', '+91')).toBe('https://wa.me/919876543210?text=Hi')
    expect(whatsAppChatUrl('098765-43210', 'Hi', '91')).toBe('https://wa.me/919876543210?text=Hi')
  })
  it('keeps international numbers as written', () => {
    expect(whatsAppChatUrl('+44 7700 900123', 'Hello there', '91')).toBe('https://wa.me/447700900123?text=Hello%20there')
  })
  it('refuses numbers that cannot be real', () => {
    expect(whatsAppChatUrl('123', 'Hi', '91')).toBeNull()
    expect(whatsAppChatUrl('', 'Hi', '91')).toBeNull()
  })
})

describe('fillMessage', () => {
  it('fills known placeholders and keeps unknown ones visible', () => {
    expect(fillMessage('Hi {name}, {amount} is due. {oops}', { name: 'Asha', amount: '₹500' })).toBe('Hi Asha, ₹500 is due. {oops}')
  })
})

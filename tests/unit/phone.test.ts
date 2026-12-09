import { describe, expect, it } from 'vitest'
import { canShowWorkerPhone, formatPakPhone, maskPhone, phoneDisplay, telHref } from '../../src/lib/phone'
import { BOOKING_STATUSES } from '../../src/lib/types'

describe('phone privacy display rule', () => {
  it('shows the phone only to the booking employer and only when accepted', () => {
    for (const status of BOOKING_STATUSES) {
      expect(canShowWorkerPhone(status, true)).toBe(status === 'accepted')
      expect(canShowWorkerPhone(status, false)).toBe(false)
    }
  })

  it('explains why the phone is hidden', () => {
    expect(phoneDisplay('requested', true, '03001234567')).toBe('Shared after the worker accepts')
    expect(phoneDisplay('declined', true, '03001234567')).toBe('Not shared')
    expect(phoneDisplay('completed', true, '03001234567')).toBe('Not shared')
    expect(phoneDisplay('accepted', false, '03001234567')).toBe('Not shared')
  })

  it('formats the phone once accepted', () => {
    expect(phoneDisplay('accepted', true, '03001234567')).toBe('0300-1234567')
    expect(phoneDisplay('accepted', true, null)).toBe('Not provided yet')
  })

  it('masks all but the first and last two digits', () => {
    expect(maskPhone('0300-1234567')).toBe('03XX-XXXXX67')
    expect(maskPhone(null)).toBe('Hidden')
    expect(maskPhone('12')).toBe('Hidden')
  })

  it('normalises Pakistani mobile numbers and builds tel links', () => {
    expect(formatPakPhone('0300 123 4567')).toBe('0300-1234567')
    expect(formatPakPhone('+1 555')).toBe('+1 555')
    expect(telHref('0300-1234567')).toBe('tel:+923001234567')
  })
})

import { expect, test } from 'vitest'
import { formatPhone, normalizePhone } from './phone.ts'

test.each([
  ['+995 555 22 22 22', '+995555222222'],
  ['995555222222', '+995555222222'],
  ['555 22-22-22', '+995555222222'],
  ['0555222222', '+995555222222'],
  ['+995 0555 22 22 22', '+995555222222'],
  ['00995555222222', '+995555222222'],
  ['+7 (916) 123-45-67', '+79161234567'],
])('%s -> %s', (input, expected) => {
  expect(normalizePhone(input)).toBe(expected)
})

test.each(['', '+995', '+995 555 22', '+995 555 22 22 22 2', '9161234567', 'abc'])('%s не принимается', (input) => {
  expect(normalizePhone(input)).toBeNull()
})

test('formatPhone', () => {
  expect(formatPhone('+995555222222')).toBe('+995 555 22 22 22')
  expect(formatPhone('+79161234567')).toBe('+79161234567')
})

import { expect, test } from 'vitest'
import { localizeReason } from './skipReasons.ts'

test('начальные причины переводятся, а причины админа показываются как есть', () => {
  expect(localizeReason('Сломано', 'en')).toBe('Broken')
  expect(localizeReason('Сломано', 'ru')).toBe('Сломано')
  expect(localizeReason('Ключ не подошёл', 'ka')).toBe('Ключ не подошёл')
})

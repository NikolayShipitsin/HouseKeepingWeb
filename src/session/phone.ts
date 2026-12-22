/** Приводит номер к виду +995555222222. null, если номер неполный или с ошибкой */
export function normalizePhone(value: string): string | null {
  let phone = value.replace(/[^\d+]/g, '').replace(/^00/, '+')
  if (/^0?5\d{8}$/.test(phone)) phone = `+995${phone.replace(/^0/, '')}` // грузинский мобильный без кода страны
  if (/^995\d{9}$/.test(phone)) phone = `+${phone}`
  phone = phone.replace(/^\+9950/, '+995')
  if (phone.startsWith('+995')) return /^\+995\d{9}$/.test(phone) ? phone : null
  return /^\+[1-9]\d{9,14}$/.test(phone) ? phone : null
}

export function formatPhone(phone: string): string {
  const match = /^\+995(\d{3})(\d{2})(\d{2})(\d{2})$/.exec(phone)
  return match ? `+995 ${match.slice(1).join(' ')}` : phone
}

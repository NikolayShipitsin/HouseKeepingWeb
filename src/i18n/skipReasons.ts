import type { Lang } from './i18n.tsx'

/** Начальные причины, с которыми бэкенд создаёт отель. Свои причины админ пишет сам, перевода у них нет */
const starting: Record<string, Record<Exclude<Lang, 'ru'>, string>> = {
  'Нет расходников': { en: 'No supplies', ka: 'სახარჯი მასალა არ არის' },
  'Гость ещё в номере': { en: 'Guest still in the room', ka: 'სტუმარი ჯერ ნომერშია' },
  Сломано: { en: 'Broken', ka: 'გაფუჭებულია' },
  'Не хватило времени': { en: 'Not enough time', ka: 'დრო არ მეყო' },
  'Не требуется': { en: 'Not needed', ka: 'საჭირო არ არის' },
}

export const localizeReason = (text: string, lang: Lang) =>
  lang === 'ru' || !Object.hasOwn(starting, text) ? text : starting[text]![lang]

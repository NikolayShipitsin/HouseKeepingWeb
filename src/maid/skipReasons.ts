import { useI18n } from '../i18n/i18n.tsx'

/** Временный список. Когда в бэкенде появятся причины отеля, хук будет брать их оттуда */
const standIn = {
  ru: ['Нет расходников', 'Гость ещё в номере', 'Сломано', 'Не хватило времени', 'Не требуется'],
  en: ['No supplies', 'Guest still in the room', 'Broken', 'Not enough time', 'Not needed'],
  ka: ['სახარჯი მასალა არ არის', 'სტუმარი ჯერ ნომერშია', 'გაფუჭებულია', 'დრო არ მეყო', 'საჭირო არ არის'],
}

export const useSkipReasons = (): string[] => standIn[useI18n().lang]

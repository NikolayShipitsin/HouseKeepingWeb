import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import { en } from './en.ts'
import { ka } from './ka.ts'
import { ru, type Messages } from './ru.ts'

const dictionaries = { ru, en, ka }
export type Lang = keyof typeof dictionaries
export const languages: { code: Lang; short: string }[] = [
  { code: 'ru', short: 'RU' },
  { code: 'en', short: 'EN' },
  { code: 'ka', short: 'KA' },
]

const KEY = 'hk.lang'

function initialLang(): Lang {
  const candidates = [localStorage.getItem(KEY), ...navigator.languages.map((tag) => tag.slice(0, 2))]
  return (candidates.find((code) => code && Object.hasOwn(dictionaries, code)) as Lang | undefined) ?? 'en'
}

const Context = createContext<{ lang: Lang; t: Messages; setLang: (lang: Lang) => void } | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState(initialLang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const choose = (next: Lang) => {
    localStorage.setItem(KEY, next)
    setLang(next)
  }
  return <Context value={{ lang, t: dictionaries[lang], setLang: choose }}>{children}</Context>
}

export function useI18n() {
  const value = use(Context)
  if (!value) throw new Error('I18nProvider is missing')
  return value
}

/** «13:30», а если срок не сегодня, то с датой */
export function formatDue(iso: string, t: Messages, now = new Date()) {
  const date = new Date(iso)
  const time = date.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' })
  if (date.toDateString() === now.toDateString()) return time
  return `${date.toLocaleDateString(t.locale, { day: 'numeric', month: 'short' })}, ${time}`
}

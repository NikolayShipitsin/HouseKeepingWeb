import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { useId } from 'react'
import { Link, type LinkProps } from 'react-router'
import { isStatus } from '../api/client.ts'
import { languages, useI18n } from '../i18n/i18n.tsx'
import type { Messages } from '../i18n/ru.ts'

const paths = {
  back: 'M15 18l-6-6 6-6',
  down: 'M6 9l6 6 6-6',
  check: 'M5 12l5 5 9-10',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  home: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',
  hotel: 'M3 21V8l9-5 9 5v13M9 21v-6h6v6M8 10h.01M16 10h.01',
  pin: 'M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12l9-9M16 7l3 3',
}

export function Icon({ name, size = 20, width = 2 }: { name: keyof typeof paths; size?: number; width?: number }) {
  return (
    <svg
      aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function Button({ busy, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button type="button" className="button" {...props} disabled={props.disabled || busy} aria-busy={busy}>
      {busy ? <span className="spinner" /> : children}
    </button>
  )
}

export const ButtonLink = (props: LinkProps) => <Link className="button" {...props} />

export function BackLink({ to }: { to: string }) {
  const { t } = useI18n()
  return (
    <Link to={to} aria-label={t.back} className="square">
      <Icon name="back" />
    </Link>
  )
}

export function Field({
  label, hint, error, ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...input} />
      {note && (
        <span id={`${id}-note`} className={error ? 'field-error' : 'field-hint'}>
          {note}
        </span>
      )}
    </div>
  )
}

export function LanguageSwitch() {
  const { lang, setLang, t } = useI18n()
  return (
    <div role="group" aria-label={t.language} className="languages">
      {languages.map(({ code, short }) => (
        <button key={code} type="button" lang={code} aria-pressed={code === lang} onClick={() => setLang(code)}>
          {short}
        </button>
      ))}
    </div>
  )
}

export const errorText = (error: unknown, t: Messages) => (isStatus(error, 0) ? t.errorOffline : t.errorServer)

export const Alert = ({ children }: { children: ReactNode }) => (
  <div role="alert" className="alert">
    {children}
  </div>
)

export function Loading() {
  const { t } = useI18n()
  return (
    <div className="screen center" role="status" aria-label={t.loading}>
      <span className="spinner dark" />
    </div>
  )
}

/** Экран, когда показать нечего: ошибка загрузки, нет доступа */
export function Message({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="screen">
      <div className="message">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {children}
      </div>
    </div>
  )
}

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n()
  return (
    <Message title={errorText(error, t)}>
      <Button onClick={retry}>{t.retry}</Button>
    </Message>
  )
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase()

import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { isStatus } from '../api/client.ts'
import { useI18n } from '../i18n/i18n.tsx'
import { Alert, Button, errorText, Field, Icon, LanguageSwitch } from '../ui/ui.tsx'
import { login } from './account.ts'
import { normalizePhone } from './phone.ts'

export function Login() {
  const { t } = useI18n()
  const [phone, setPhone] = useState('+995 ')
  const [password, setPassword] = useState('')
  const [checked, setChecked] = useState(false)
  const normalized = normalizePhone(phone)
  const mutation = useMutation({ mutationFn: () => login(normalized!, password) })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (normalized && password.length >= 6) mutation.mutate()
  }

  return (
    <div className="screen">
      <LanguageSwitch />
      <div className="login">
        <div className="stack">
          <span className="logo">
            <Icon name="home" size={30} />
          </span>
          <h1>{t.loginTitle}</h1>
          <p>{t.loginSub}</p>
        </div>
        <form className="stack" onSubmit={submit} noValidate>
          <Field
            label={t.phone} type="tel" autoComplete="username" value={phone}
            onChange={(event) => setPhone(event.target.value)} error={checked && !normalized ? t.errorPhone : undefined}
          />
          <Field
            label={t.password} type="password" autoComplete="current-password" value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={checked && password.length < 6 ? t.errorPassword : undefined}
          />
          {mutation.isError && (
            <Alert>{isStatus(mutation.error, 401) ? t.errorCredentials : errorText(mutation.error, t)}</Alert>
          )}
          <Button type="submit" busy={mutation.isPending}>{t.loginGo}</Button>
        </form>
      </div>
      <p className="footnote">
        {t.noAccount} <Link to="/register">{t.register}</Link>
      </p>
    </div>
  )
}

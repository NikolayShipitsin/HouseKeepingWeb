import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/api.ts'
import { isStatus } from '../api/client.ts'
import { useI18n } from '../i18n/i18n.tsx'
import type { Messages } from '../i18n/ru.ts'
import { Alert, BackLink, Button, errorText, Field } from '../ui/ui.tsx'
import { login } from './account.ts'
import { normalizePhone } from './phone.ts'

const empty = { first_name: '', last_name: '', phone: '+995 ', password: '', email: '' }

export function Register() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [form, setForm] = useState(empty)
  const [checked, setChecked] = useState(false)

  const values = {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    phone: normalizePhone(form.phone),
    password: form.password,
    email: form.email.trim(),
  }
  const errors = {
    first_name: values.first_name ? undefined : t.errorName,
    last_name: values.last_name ? undefined : t.errorName,
    phone: values.phone ? undefined : t.errorPhone,
    password: values.password.length >= 6 ? undefined : t.errorPassword,
    email: !values.email || /^\S+@\S+\.\S+$/.test(values.email) ? undefined : t.errorEmail,
  }
  const valid = Object.values(errors).every((error) => !error)

  const mutation = useMutation({
    mutationFn: async () => {
      await api.register({ ...values, phone: values.phone!, email: values.email || undefined })
      // Аккаунт уже создан. Если войти сразу не вышло, отправляем на обычный вход, а не показываем ошибку регистрации
      await login(values.phone!, values.password).catch(() => navigate('/login'))
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (valid) mutation.mutate()
  }

  const bind = (name: keyof typeof empty) => ({
    name,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
    error: checked ? errors[name] : undefined,
  })

  return (
    <div className="screen">
      <BackLink to="/login" />
      <div className="stack tight">
        <h1>{t.registerTitle}</h1>
        <p>{t.registerSub}</p>
      </div>
      <form className="stack grow" onSubmit={submit} noValidate>
        <div className="columns">
          <Field label={t.firstName} autoComplete="given-name" maxLength={255} {...bind('first_name')} />
          <Field label={t.lastName} autoComplete="family-name" maxLength={255} {...bind('last_name')} />
        </div>
        <Field label={t.phone} hint={t.phoneHint} type="tel" autoComplete="tel" {...bind('phone')} />
        <Field label={t.password} hint={t.errorPassword} type="password" autoComplete="new-password" {...bind('password')} />
        <Field label={t.email} type="email" autoComplete="email" {...bind('email')} />
        {mutation.isError && <Alert>{registerError(mutation.error, !!values.email, t)}</Alert>}
        <div className="grow" />
        <Button type="submit" busy={mutation.isPending}>{t.registerGo}</Button>
      </form>
    </div>
  )
}

function registerError(error: unknown, hasEmail: boolean, t: Messages) {
  if (isStatus(error, 409)) return t.errorTaken
  if (isStatus(error, 422) && hasEmail) return t.errorEmail
  return errorText(error, t)
}

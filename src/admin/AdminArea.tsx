import { useI18n } from '../i18n/i18n.tsx'
import { ButtonLink, Message } from '../ui/ui.tsx'

/** Место для экранов админки. Загружается отдельно, чтобы горничная не скачивала лишнее */
export default function AdminArea() {
  const { t } = useI18n()
  return (
    <Message title={t.adminSoon} text={t.adminSoonText}>
      <ButtonLink to="/places">{t.otherPlace}</ButtonLink>
    </Message>
  )
}

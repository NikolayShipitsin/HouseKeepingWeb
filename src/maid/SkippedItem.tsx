import type { ChecklistItem, SkipReason } from '../api/types.ts'
import { useI18n } from '../i18n/i18n.tsx'
import { localizeReason } from '../i18n/skipReasons.ts'
import { Icon } from '../ui/ui.tsx'

/** Пункт, который не сделан. Причину выбирают из системного списка телефона, печатать ничего не нужно */
export function SkippedItem({
  title, item, reasons, missing, onPick,
}: {
  title: string
  item: ChecklistItem
  reasons: SkipReason[]
  missing: boolean
  onPick: (reasonId: string) => void
}) {
  const { t, lang } = useI18n()
  // Выбранную причину админ мог потом убрать из списка, а у старых уборок есть только её текст
  const value = item.skip_reason_id ?? (item.skip_reason ? 'saved' : '')
  const options = value && !reasons.some(({ id }) => id === value)
    ? [{ id: value, text: item.skip_reason ?? '' }, ...reasons]
    : reasons
  return (
    <div className="skipped" data-missing={missing || undefined}>
      <b>{title}</b>
      <label>
        {t.whyNot}
        <span className="select">
          <select value={value} aria-invalid={missing} onChange={(event) => onPick(event.target.value)}>
            <option value="" disabled>{t.chooseReason}</option>
            {options.map(({ id, text }) => <option key={id} value={id}>{localizeReason(text, lang)}</option>)}
          </select>
          <Icon name="down" />
        </span>
      </label>
      {missing && <span className="field-error">{t.chooseReason}</span>}
    </div>
  )
}

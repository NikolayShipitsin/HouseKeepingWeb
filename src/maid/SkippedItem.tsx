import { useI18n } from '../i18n/i18n.tsx'
import { Icon } from '../ui/ui.tsx'

/** Пункт, который не сделан. Причину выбирают из системного списка телефона, печатать ничего не нужно */
export function SkippedItem({
  title, value, reasons, missing, onPick,
}: {
  title: string
  value: string
  reasons: string[]
  missing: boolean
  onPick: (reason: string) => void
}) {
  const { t } = useI18n()
  // Сохранённой причины может уже не быть в списке отеля, но терять её нельзя
  const options = value && !reasons.includes(value) ? [value, ...reasons] : reasons
  return (
    <div className="skipped" data-missing={missing || undefined}>
      <b>{title}</b>
      <label>
        {t.whyNot}
        <span className="select">
          <select value={value} aria-invalid={missing} onChange={(event) => onPick(event.target.value)}>
            <option value="" disabled>{t.chooseReason}</option>
            {options.map((reason) => <option key={reason}>{reason}</option>)}
          </select>
          <Icon name="down" />
        </span>
      </label>
      {missing && <span className="field-error">{t.chooseReason}</span>}
    </div>
  )
}

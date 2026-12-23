import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n/i18n.tsx'
import { logout, useActiveSession, useWorkplaces } from '../session/account.ts'
import { Alert, errorText, Icon, initials, LanguageSwitch } from '../ui/ui.tsx'
import { usePlaceSwitch } from './Places.tsx'

/** Текущий отель сверху экрана. По нажатию под ним раскрывается список: другие отели, внизу язык и выход или footer */
export function PlaceMenu({ footer }: { footer?: (close: () => void) => ReactNode }) {
  const { t } = useI18n()
  const { companyId } = useActiveSession()
  const { data: places = [] } = useWorkplaces()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const change = usePlaceSwitch(() => setOpen(false))

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open])

  const current = places.find((place) => place.company_id === companyId)
  const others = places.length - (current ? 1 : 0)

  return (
    <div className={`place-menu ${open ? 'open' : ''}`}>
      {open && <div className="place-menu-backdrop" onClick={() => setOpen(false)} />}
      <button ref={toggle} type="button" className="place" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{initials(current?.company_name ?? '')}</span>
        <span className="grow">
          <b>{current?.company_name ?? ' '}</b>
          {others > 0 && <small>{t.morePlaces(others)}</small>}
        </span>
        <Icon name="down" size={18} />
      </button>
      {open && (
        <div className="place-list" role="group" aria-label={t.placesSub}>
          {places.map((place) => {
            const isCurrent = place.company_id === companyId
            const busy = change.isPending && change.variables === place
            return (
              <button
                key={place.company_id} type="button" className="place"
                aria-current={isCurrent ? 'true' : undefined} disabled={change.isPending}
                onClick={() => (isCurrent ? setOpen(false) : change.mutate(place))}
              >
                <span className="avatar" aria-hidden="true">{initials(place.company_name)}</span>
                <b className="grow">{place.company_name}</b>
                <span className="place-mark">
                  {busy ? <span className="spinner dark" /> : isCurrent && <Icon name="check" size={18} width={3} />}
                </span>
              </button>
            )
          })}
          {change.isError && <Alert>{errorText(change.error, t)}</Alert>}
          <div className="row between place-list-footer">
            {footer ? footer(() => setOpen(false)) : (
              <>
                <LanguageSwitch />
                <button type="button" className="text-button" onClick={() => void logout()}>{t.logout}</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

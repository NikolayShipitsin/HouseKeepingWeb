import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n/i18n.tsx'
import { logout, placeKey, useActiveSession, useWorkplaces } from '../session/account.ts'
import { Alert, errorText, Icon, initials, LanguageSwitch } from '../ui/ui.tsx'
import { usePlaceSwitch } from './Places.tsx'

/** Текущий отель сверху экрана. По нажатию под ним раскрывается список: другие отели и роли, внизу язык и выход или footer */
export function PlaceMenu({ footer }: { footer?: (close: () => void) => ReactNode }) {
  const { t } = useI18n()
  const { companyId, role } = useActiveSession()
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

  const currentKey = `${companyId}:${role}`
  const current = places.find((place) => placeKey(place) === currentKey)
  const others = places.length - (current ? 1 : 0)
  const roleName = (value: string | null) => (value === 'ADMIN' ? t.roleAdmin : t.roleMaid)

  return (
    <div className={`place-menu ${open ? 'open' : ''}`}>
      {open && <div className="place-menu-backdrop" onClick={() => setOpen(false)} />}
      <button ref={toggle} type="button" className="place" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{initials(current?.company_name ?? '')}</span>
        <span className="grow">
          <b>{current?.company_name ?? ' '}</b>
          <small>{roleName(role)}{others > 0 && ` · ${t.morePlaces(others)}`}</small>
        </span>
        <Icon name="down" size={18} />
      </button>
      {open && (
        <div className="place-list" role="group" aria-label={t.placesSub}>
          {places.map((place) => {
            const key = placeKey(place)
            const isCurrent = key === currentKey
            const busy = change.isPending && change.variables === place
            return (
              <button
                key={key} type="button" className={`place ${place.role === 'ADMIN' ? 'admin' : ''}`}
                aria-current={isCurrent ? 'true' : undefined} disabled={change.isPending}
                onClick={() => (isCurrent ? setOpen(false) : change.mutate(place))}
              >
                <span className="avatar" aria-hidden="true">{initials(place.company_name)}</span>
                <span className="grow">
                  <b>{place.company_name}</b>
                  <span className="role">{roleName(place.role)}</span>
                </span>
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

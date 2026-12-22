import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Workplace } from '../api/types.ts'
import { useI18n } from '../i18n/i18n.tsx'
import { logout, placeKey, switchPlace, useActiveSession, useMe, useWorkplaces } from '../session/account.ts'
import { formatPhone } from '../session/phone.ts'
import { lastPlace } from '../session/session.ts'
import { Alert, BackLink, Button, errorText, Icon, initials, LanguageSwitch, LoadError, Loading } from '../ui/ui.tsx'

/** Место работы: ожидание привязки, если отелей нет, иначе выбор отеля и роли */
export function Places() {
  const { chosen } = useActiveSession()
  const places = useWorkplaces()

  if (!places.data) return places.isError ? <LoadError error={places.error} retry={places.refetch} /> : <Loading />
  if (places.data.length === 0) return <Waiting refresh={places.refetch} busy={places.isFetching} failed={places.error} />
  const [only] = places.data
  if (!chosen && places.data.length === 1 && only) return <AutoSwitch place={only} />
  return <Chooser places={places.data} />
}

export function usePlaceSwitch(onDone?: () => void) {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: switchPlace,
    onSuccess: (_, place) => {
      onDone?.()
      // Сразу на экран роли: лишний переход через «/» мешает загрузке админки, и экран остаётся пустым
      navigate(place.role === 'ADMIN' ? '/admin' : '/')
    },
  })
}

/** Отель один, спрашивать не о чем */
function AutoSwitch({ place }: { place: Workplace }) {
  const { mutate, isError, error } = usePlaceSwitch()
  const key = placeKey(place)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => mutate(place), [key, mutate])
  return isError ? <LoadError error={error} retry={() => mutate(place)} /> : <Loading />
}

function Waiting({ refresh, busy, failed }: { refresh: () => void; busy: boolean; failed: unknown }) {
  const { t } = useI18n()
  const { data: me } = useMe()
  return (
    <div className="screen">
      <div className="row between">
        <span className="muted">{[me?.first_name, me?.last_name].filter(Boolean).join(' ')}</span>
        <button type="button" className="text-button" onClick={() => void logout()}>{t.logout}</button>
      </div>
      <div className="waiting">
        <span className="badge-icon"><Icon name="hotel" size={36} width={1.8} /></span>
        <div className="stack tight">
          <h1>{t.waitingTitle}</h1>
          <p>{t.waitingText}</p>
        </div>
        <div className="card stack tight">
          <span className="muted">{t.waitingPhone}</span>
          <span className="big-phone">{me ? formatPhone(me.phone) : ' '}</span>
        </div>
        {failed ? <Alert>{errorText(failed, t)}</Alert> : <p className="muted">{t.waitingAuto}</p>}
      </div>
      <Button onClick={refresh} busy={busy}><Icon name="refresh" /> {t.refresh}</Button>
    </div>
  )
}

function Chooser({ places }: { places: Workplace[] }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { chosen, companyId, role } = useActiveSession()
  const mutation = usePlaceSwitch()

  const currentKey = chosen ? `${companyId}:${role}` : null
  const [picked, setPicked] = useState(currentKey ?? lastPlace.get())
  const selected = places.find((place) => placeKey(place) === picked) ?? places[0]!
  const isAdmin = selected.role === 'ADMIN'

  const go = () => (placeKey(selected) === currentKey ? navigate('/') : mutation.mutate(selected))

  return (
    <div className="screen">
      <header className="row between">
        {chosen ? <BackLink to="/" /> : <span />}
        <LanguageSwitch />
      </header>
      <main className="stack grow">
        <div className="stack tight">
          <h1>{t.placesTitle}</h1>
          <p className="muted">{t.placesSub}</p>
        </div>
        <div className="stack small" role="radiogroup" aria-label={t.placesTitle}>
          {places.map((place) => {
            const key = placeKey(place)
            const admin = place.role === 'ADMIN'
            return (
              <label key={key} className={`place ${admin ? 'admin' : ''}`}>
                <input
                  type="radio" name="place" checked={place === selected}
                  onChange={() => setPicked(key)}
                />
                <span className="avatar" aria-hidden="true">{initials(place.company_name)}</span>
                <span className="grow">
                  <b>{place.company_name}</b>
                  <small>{admin ? t.placeAdmin : t.placeMaid}</small>
                </span>
                <span className="role">{admin ? t.roleAdmin : t.roleMaid}</span>
              </label>
            )
          })}
        </div>
        <p className="hint">{isAdmin ? t.hintAdmin : t.hintMaid}</p>
        {mutation.isError && <Alert>{errorText(mutation.error, t)}</Alert>}
      </main>
      <Button onClick={go} busy={mutation.isPending}>{isAdmin ? t.goAdmin : t.goTasks}</Button>
      <button type="button" className="text-button" onClick={() => void logout()}>{t.logout}</button>
    </div>
  )
}

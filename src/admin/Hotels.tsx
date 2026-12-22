import { useState, type FormEvent } from 'react'
import type { Role, Workplace } from '../api/types.ts'
import { usePlaceSwitch } from '../places/Places.tsx'
import { placeKey, useActiveSession, useWorkplaces } from '../session/account.ts'
import { Button, Field, Icon, initials } from '../ui/ui.tsx'
import { Failure, Loaded } from './parts.tsx'
import { useAdminMutation, useHotels } from './queries.ts'
import { useText } from './text/text.ts'

export function Hotels() {
  const { a } = useText()
  const places = useWorkplaces()
  return (
    <>
      <header>
        <h1>{a.allHotels}</h1>
        <p className="sub">{a.hotelsSub}</p>
      </header>
      <Loaded query={places}>{(data) => <HotelCards places={data} />}</Loaded>
      <div className="split">
        <NewHotel onCreated={() => void places.refetch()} />
        <section className="card stack">
          <h2>{a.howTitle}</h2>
          <ol className="steps">{a.how.map((step) => <li key={step}>{step}</li>)}</ol>
        </section>
      </div>
    </>
  )
}

function HotelCards({ places }: { places: Workplace[] }) {
  const { a } = useText()
  const { companyId } = useActiveSession()
  const { data: hotels = [] } = useHotels()
  const change = usePlaceSwitch()
  const ids = [...new Set(places.map((place) => place.company_id))]

  return (
    <>
      <div className="hotels">
        {ids.map((id) => {
          const own = places.filter((place) => place.company_id === id)
          const roles = own.map((place) => place.role)
          const target = own.find((place) => place.role === 'ADMIN') ?? own[0]!
          const admin = target.role === 'ADMIN'
          const stats = hotels.find((hotel) => hotel.id === id)
          const busy = change.isPending && change.variables && placeKey(change.variables) === placeKey(target)
          return (
            <article key={id} className={`card stack ${id === companyId ? 'current' : ''}`}>
              <div className="row">
                <span className="avatar" aria-hidden="true">{initials(target.company_name)}</span>
                <h2 className="grow">{target.company_name}</h2>
              </div>
              <div className="row wrap">{roles.map((role) => <RoleTag key={role} role={role} />)}</div>
              <span className="muted">
                {admin ? stats && a.hotelStats(stats.units_count, stats.staff_count, stats.tasks_today) : a.maidOnly}
              </span>
              {id === companyId
                ? <span className="open-now"><Icon name="check" /> {a.openNow}</span>
                : (
                  <Button className="button plain" busy={busy} disabled={change.isPending} onClick={() => change.mutate(target)}>
                    {admin ? a.openAdmin : a.openMaid}
                  </Button>
                )}
            </article>
          )
        })}
      </div>
      <Failure error={change.error} />
    </>
  )
}

export function RoleTag({ role }: { role: Role }) {
  const { a } = useText()
  return <span className={`tag ${role === 'ADMIN' ? 'purple' : 'blue'}`}>{role === 'ADMIN' ? a.roleAdmin : a.roleMaid}</span>
}

function NewHotel({ onCreated }: { onCreated: () => void }) {
  const { a } = useText()
  const [name, setName] = useState('')
  const [checked, setChecked] = useState(false)
  const create = useAdminMutation((api, value: string) => api.createHotel(value), () => {
    setName('')
    setChecked(false)
    onCreated()
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (name.trim()) create.mutate(name.trim())
  }
  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <h2>{a.newHotel}</h2>
      <Field
        label={a.name} value={name} maxLength={255} onChange={(event) => setName(event.target.value)}
        error={checked && !name.trim() ? a.errorEmpty : undefined}
      />
      <Failure error={create.error} />
      <Button type="submit" busy={create.isPending}>{a.createHotel}</Button>
      {create.data
        ? <p role="status" className="success">{a.hotelCreated(create.data.name)}</p>
        : <p className="muted">{a.newHotelHint}</p>}
    </form>
  )
}

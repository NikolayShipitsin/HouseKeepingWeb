import { useState, type FormEvent } from 'react'
import type { Role } from '../api/types.ts'
import { useActiveSession, useWorkplaces } from '../session/account.ts'
import { formatPhone, normalizePhone } from '../session/phone.ts'
import { Alert, Button, Field, initials } from '../ui/ui.tsx'
import type { AdminTask, StaffLookup, StaffMember } from './api.ts'
import { dayOf } from './days.ts'
import { RoleTag } from './Hotels.tsx'
import { Confirm, Failure, Filters, fullName, Loaded, Search } from './parts.tsx'
import { useAdminMutation, useBoard, useStaff } from './queries.ts'
import { useText } from './text/text.ts'

export function Staff() {
  const { a } = useText()
  const { companyId } = useActiveSession()
  const { data: places = [] } = useWorkplaces()
  const hotel = places.find((place) => place.company_id === companyId)?.company_name ?? ''
  const staff = useStaff()
  return (
    <>
      <header>
        <h1>{a.staffTitle(hotel)}</h1>
        <p className="sub">{a.staffSub}</p>
      </header>
      <AddStaff hotel={hotel} />
      <Loaded query={staff}>{(people) => <StaffTable people={people} />}</Loaded>
      <p className="muted">{a.staffRoles}</p>
    </>
  )
}

function AddStaff({ hotel }: { hotel: string }) {
  const { a, t } = useText()
  const [value, setValue] = useState('+995 ')
  const [checked, setChecked] = useState(false)
  const phone = normalizePhone(value)
  const find = useAdminMutation((api, number: string) => api.findStaff(number))
  const link = useAdminMutation((api, input: { phone: string; role: Role }) => api.linkStaff(input.phone, input.role), () => {
    find.reset()
    setValue('+995 ')
    setChecked(false)
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    link.reset()
    if (phone) find.mutate(phone)
  }
  return (
    <section className="card stack narrow">
      <h2>{a.addStaff(hotel)}</h2>
      <form className="row top wrap" onSubmit={submit} noValidate>
        <div className="grow">
          <Field
            label={t.phone} type="tel" value={value} error={checked && !phone ? t.errorPhone : undefined}
            onChange={(event) => {
              setValue(event.target.value)
              find.reset()
            }}
          />
        </div>
        <Button className="button dark" type="submit" busy={find.isPending}>{a.find}</Button>
      </form>
      <Failure error={find.error ?? link.error} />
      {find.data && !find.data.found && <Alert>{a.notRegistered}</Alert>}
      {find.data?.found && (
        <Found
          key={find.variables} person={find.data} phone={find.variables!} busy={link.isPending}
          onAdd={(role) => link.mutate({ phone: find.variables!, role })}
        />
      )}
      {link.data && (
        <p role="status" className="success">
          {a.staffAdded(fullName(link.data), link.data.role === 'ADMIN' ? a.roleAdmin : a.roleMaid)}
        </p>
      )}
      <p className="muted">{a.staffHint}</p>
    </section>
  )
}

function Found({ person, phone, busy, onAdd }: {
  person: StaffLookup
  phone: string
  busy: boolean
  onAdd: (role: Role) => void
}) {
  const { a } = useText()
  const roleName = (role: Role) => (role === 'ADMIN' ? a.roleAdmin : a.roleMaid)
  const free = (['MAID', 'ADMIN'] as Role[]).filter((role) => !person.roles_here.includes(role))
  const [role, setRole] = useState(free[0])
  return (
    <div className="found">
      <span className="avatar" aria-hidden="true">{initials(fullName(person))}</span>
      <span className="grow">
        <b>{fullName(person)}</b>
        <span className="muted">
          {person.roles_here.length ? a.alreadyHere(person.roles_here.map(roleName).join(', ')) : formatPhone(phone)}
        </span>
      </span>
      {role ? (
        <>
          <Filters label={a.role} value={role} onChange={setRole} options={free.map((value) => ({ value, name: roleName(value) }))} />
          <Button busy={busy} onClick={() => onAdd(role)}>{a.add}</Button>
        </>
      ) : <span className="muted">{a.bothRoles}</span>}
    </div>
  )
}

function StaffTable({ people }: { people: StaffMember[] }) {
  const { a, t } = useText()
  const { userId, role: myRole } = useActiveSession()
  const { data: today = [] } = useBoard(dayOf(new Date()))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | Role>('all')
  const [leaving, setLeaving] = useState<StaffMember>()
  const unlink = useAdminMutation(
    (api, person: StaffMember) => api.unlinkStaff(person.company_user_id), () => setLeaving(undefined),
  )

  const needle = query.trim().toLowerCase()
  const digits = needle.replace(/\D/g, '')
  const shown = people.filter((person) =>
    (filter === 'all' || person.role === filter)
    && (fullName(person).toLowerCase().includes(needle) || (!!digits && person.phone.includes(digits))))

  return (
    <section className="stack small">
      <div className="toolbar">
        <h2 className="grow">{a.staffList} · {people.length}</h2>
        <Search label={a.searchStaff} value={query} onChange={setQuery} />
        <Filters
          label={a.role} value={filter} onChange={setFilter}
          options={[{ value: 'all', name: a.all }, { value: 'MAID', name: a.filterMaids }, { value: 'ADMIN', name: a.filterAdmins }]}
        />
      </div>
      {unlink.data && unlink.variables && (
        <p role="status" className="success">{a.unlinked(fullName(unlink.variables), unlink.data.unassigned_tasks)}</p>
      )}
      <div className="table">
        <table>
          <thead><tr><th>{a.person}</th><th>{t.phone}</th><th>{a.role}</th><th>{a.today}</th><th /></tr></thead>
          <tbody>
            {shown.map((person) => (
              <tr key={person.company_user_id}>
                <th scope="row">{fullName(person)}</th>
                <td className="nowrap">{formatPhone(person.phone)}</td>
                <td><RoleTag role={person.role} /></td>
                <td>{person.role === 'MAID' ? <Load tasks={today.filter((task) => task.maid_id === person.company_user_id)} /> : '–'}</td>
                <td className="right">
                  {person.user_id === userId && person.role === myRole
                    ? <span className="muted">{a.you}</span>
                    : (
                      <button
                        type="button" className="small-danger" aria-label={`${a.unlink}: ${fullName(person)}`}
                        onClick={() => {
                          unlink.reset()
                          setLeaving(person)
                        }}
                      >
                        {a.unlink}
                      </button>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="empty">{a.nothingFound}</p>}
      </div>
      {leaving && (
        <Confirm
          title={a.unlink} text={a.unlinkText(fullName(leaving))} action={a.unlink} busy={unlink.isPending}
          error={unlink.error} onConfirm={() => unlink.mutate(leaving)} onClose={() => setLeaving(undefined)}
        />
      )}
    </section>
  )
}

function Load({ tasks }: { tasks: AdminTask[] }) {
  const { a } = useText()
  const active = tasks.filter((task) => task.status === 'IN_PROGRESS').length
  return [a.tasksToday(tasks.length), active > 0 && a.activeNow(active)].filter(Boolean).join(', ')
}

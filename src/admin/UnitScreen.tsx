import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Alert, Button, Icon } from '../ui/ui.tsx'
import { roomTypes, type RoomInput, type RoomType, type Unit, type UnitInput } from './api.ts'
import { Failure, Labeled, Loaded, moment, PickMenu, RowButton, TaskTag, UnitTag, useUnsaved } from './parts.tsx'
import { useAdminMutation, useChecklists, useTemplate, useUnit, useUnitTasks } from './queries.ts'
import { move, newRoomName, roomsValid } from './rooms.ts'
import { useText } from './text/text.ts'

export function UnitScreen() {
  const { unitId = '' } = useParams()
  const unit = useUnit(unitId)
  return <Loaded query={unit}>{(data) => <UnitForm key={unitId} unit={data} />}</Loaded>
}

export const NewUnit = () => <UnitForm />

interface Draft {
  name: string
  address: string
  layout: string
  access_info: string
  notes: string
  rooms: RoomInput[]
  defaultId: string | null
}

const toDraft = (unit?: Unit): Draft => ({
  name: unit?.name ?? '',
  address: unit?.address ?? '',
  layout: unit?.layout ?? '',
  access_info: unit?.access_info ?? '',
  notes: unit?.notes ?? '',
  rooms: unit?.rooms.map(({ id, room_type, name }) => ({ id, room_type, name })) ?? [],
  defaultId: unit?.checklists.find((list) => list.is_default)?.id ?? null,
})

const toInput = (draft: Draft): UnitInput => ({
  name: draft.name.trim(),
  address: draft.address.trim() || null,
  layout: draft.layout || null,
  access_info: draft.access_info.trim() || null,
  notes: draft.notes.trim() || null,
})

const same = (one: unknown, two: unknown) => JSON.stringify(one) === JSON.stringify(two)

function UnitForm({ unit }: { unit?: Unit }) {
  const { a, t } = useText()
  const navigate = useNavigate()
  const [base, setBase] = useState(() => toDraft(unit))
  const [draft, setDraft] = useState(base)
  const [checked, setChecked] = useState(false)
  /** Если апартамент создался, а комнаты сохранить не вышло, повтор не должен создать второй */
  const createdId = useRef<string>(undefined)

  const save = useAdminMutation(async (api) => {
    const input = toInput(draft)
    const known = unit?.id ?? createdId.current
    const id = known ?? (await api.createUnit(input)).id
    createdId.current = id
    if (known && !same(input, toInput(base))) await api.updateUnit(id, input)
    let next = { ...draft, name: input.name }
    setBase({ ...next, rooms: base.rooms, defaultId: base.defaultId })
    if (!same(draft.rooms, base.rooms)) {
      const rooms = await api.saveRooms(id, draft.rooms.map((room) => ({ ...room, name: room.name.trim() })))
      next = { ...next, rooms: rooms.map(({ id: roomId, room_type, name }) => ({ id: roomId, room_type, name })) }
      setBase({ ...next, defaultId: base.defaultId })
      setDraft(next)
    }
    if (draft.defaultId !== base.defaultId) {
      const others = unit?.checklists.map((list) => list.id) ?? []
      await api.saveUnitChecklists(id, [...new Set([...others, draft.defaultId!])], draft.defaultId)
    }
    return { id, next }
  }, ({ id, next }) => {
    setBase(next)
    setDraft(next)
    setChecked(false)
    if (!unit) navigate(`/admin/units/${id}`, { replace: true })
  })

  const dirty = !same(draft, base)
  useUnsaved(dirty)
  const change = (patch: Partial<Draft>) => {
    save.reset()
    setDraft({ ...draft, ...patch })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (draft.name.trim() && roomsValid(draft.rooms)) save.mutate()
  }

  const layouts = [...new Set([...Object.keys(t.layouts), ...(draft.layout ? [draft.layout] : [])])]
  return (
    <>
      <Link to="/admin/units" className="crumb"><Icon name="back" size={16} />{a.toUnits}</Link>
      <form onSubmit={submit} className="stack" noValidate>
        <header className="head sticky">
          <div className="row wrap">
            <h1>{unit?.name ?? a.newUnit}</h1>
            {unit && <UnitTag status={unit.status} />}
            {unit && !unit.is_active && <span className="tag gray">{a.archive}</span>}
          </div>
          <div className="row wrap">
            {dirty && <span className="muted">{a.unsaved}</span>}
            {save.isSuccess && !dirty && <span role="status" className="accent">{a.saved}</span>}
            {unit && <UnitState unit={unit} />}
            <Button type="submit" busy={save.isPending} disabled={!!unit && !dirty}>{a.save}</Button>
          </div>
        </header>
        <Failure error={save.error} />
        <div className="halves">
          <div className="stack">
            <section className="card stack">
              <h2>{a.basics}</h2>
              <Labeled label={a.name} error={checked && !draft.name.trim() ? a.errorEmpty : undefined}>
                {(field) => <input {...field} value={draft.name} maxLength={255} onChange={(event) => change({ name: event.target.value })} />}
              </Labeled>
              <Labeled label={a.address}>
                {(field) => <input {...field} value={draft.address} onChange={(event) => change({ address: event.target.value })} />}
              </Labeled>
              <Labeled label={a.layout}>
                {(field) => (
                  <select {...field} value={draft.layout} onChange={(event) => change({ layout: event.target.value })}>
                    <option value="">{a.noLayout}</option>
                    {layouts.map((layout) => <option key={layout} value={layout}>{t.layouts[layout] ?? layout}</option>)}
                  </select>
                )}
              </Labeled>
            </section>
            <section className="card stack">
              <Labeled label={a.access} hint={a.accessHint}>
                {(field) => (
                  <textarea {...field} rows={3} value={draft.access_info} onChange={(event) => change({ access_info: event.target.value })} />
                )}
              </Labeled>
              <Labeled label={a.notes} hint={a.notesHint}>
                {(field) => <textarea {...field} rows={2} value={draft.notes} onChange={(event) => change({ notes: event.target.value })} />}
              </Labeled>
            </section>
          </div>
          <div className="stack">
            <Rooms
              rooms={draft.rooms} defaultId={draft.defaultId} invalid={checked && !roomsValid(draft.rooms)}
              onChange={(rooms) => change({ rooms })}
            />
            <DefaultChecklist value={draft.defaultId} onChange={(defaultId) => change({ defaultId })} />
          </div>
        </div>
      </form>
      {unit && <History unitId={unit.id} />}
    </>
  )
}

/** Архив и ремонт. Пока идёт уборка или её проверка, статусом управляет сама уборка */
function UnitState({ unit }: { unit: Unit }) {
  const { a } = useText()
  const change = useAdminMutation((api, patch: { status?: 'MAINTENANCE' | 'DIRTY'; is_active?: boolean }) =>
    api.updateUnit(unit.id, patch))
  const repair = unit.status === 'MAINTENANCE'
  const busy = unit.status === 'CLEANING' || unit.status === 'CLEAN'
  return (
    <>
      <Failure error={change.error} />
      {unit.is_active && (
        <Button
          className="button plain" disabled={busy || change.isPending}
          onClick={() => change.mutate({ status: repair ? 'DIRTY' : 'MAINTENANCE' })}
        >
          {repair ? a.fromRepair : a.toRepair}
        </Button>
      )}
      <Button
        className="button plain" disabled={(busy && unit.is_active) || change.isPending}
        onClick={() => change.mutate({ is_active: !unit.is_active })}
      >
        {unit.is_active ? a.toArchive : a.fromArchive}
      </Button>
    </>
  )
}

function Rooms({ rooms, defaultId, invalid, onChange }: {
  rooms: RoomInput[]
  defaultId: string | null
  invalid: boolean
  onChange: (rooms: RoomInput[]) => void
}) {
  const { a, t } = useText()
  const { data: template } = useTemplate(defaultId)
  const items = (type: RoomType) => template?.groups.find((group) => group.room_type === type)?.items.length ?? 0
  const typeName = (type: RoomType) => t.roomTypes[type] ?? type
  return (
    <section className="card stack small">
      <div className="row between wrap"><h2>{a.rooms}</h2><span className="muted">{a.roomsHint}</span></div>
      <ul className="stack small">
        {rooms.map((room, index) => (
          <li key={room.id ?? `new-${index}`} className="line">
            <input
              value={room.name} aria-label={a.roomName(typeName(room.room_type))} maxLength={255}
              onChange={(event) => onChange(rooms.map((other, i) => (i === index ? { ...other, name: event.target.value } : other)))}
            />
            <span className="muted">{template && a.itemsCount(items(room.room_type))}</span>
            <RowButton icon="up" label={a.moveUp(room.name)} disabled={index === 0} onClick={() => onChange(move(rooms, index, -1))} />
            <RowButton icon="down" label={a.moveDown(room.name)} disabled={index === rooms.length - 1} onClick={() => onChange(move(rooms, index, 1))} />
            <RowButton icon="close" label={a.remove(room.name)} onClick={() => onChange(rooms.filter((_, i) => i !== index))} />
          </li>
        ))}
      </ul>
      {invalid && <Alert>{a.errorRooms}</Alert>}
      <PickMenu
        label={a.addRoom} options={roomTypes.map((value) => ({ value, name: typeName(value) }))}
        onPick={(room_type) => onChange([...rooms, { room_type, name: newRoomName(rooms, typeName(room_type)) }])}
      />
    </section>
  )
}

function DefaultChecklist({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const { a } = useText()
  const checklists = (useChecklists().data ?? []).filter((list) => list.is_active)
  return (
    <section className="card stack small">
      <h2 id="default-checklist">{a.unitChecklist}</h2>
      <div role="radiogroup" aria-labelledby="default-checklist" className="stack small">
        {checklists.map((list) => (
          <label key={list.id} className="option">
            <input type="radio" name="default" checked={list.id === value} onChange={() => onChange(list.id)} />
            <span className="grow">{list.title}</span>
            <span className="muted">{a.itemsCount(list.items_count)}{list.id === value && ` · ${a.byDefault}`}</span>
          </label>
        ))}
      </div>
      {checklists.length === 0 && <p className="muted">{a.noChecklists}</p>}
      <Link to="/admin/checklists" className="link">{a.editChecklists}</Link>
    </section>
  )
}

function History({ unitId }: { unitId: string }) {
  const { a, t } = useText()
  const { data: tasks } = useUnitTasks(unitId)
  if (!tasks) return null
  return (
    <section className="stack small">
      <h2>{a.history}</h2>
      <div className="table">
        {tasks.length > 0 && (
          <table>
            <thead><tr><th>{a.when}</th><th>{a.type}</th><th>{a.maid}</th><th>{a.result}</th></tr></thead>
            <tbody>
              {tasks.slice(0, 10).map((task) => (
                <tr key={task.task_id}>
                  <td><Link to={`/admin/tasks/${task.task_id}`}>{moment(task.finished_at ?? task.due_at ?? task.created_at, t)}</Link></td>
                  <td>{task.checklist_title}</td>
                  <td>{task.maid_name ?? a.unassigned}</td>
                  <td>
                    <TaskTag status={task.status} />
                    {task.rework_count > 0 && <span className="muted"> {a.returnedTimes(task.rework_count)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tasks.length === 0 && <p className="empty">{a.noHistory}</p>}
      </div>
    </section>
  )
}

import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Navigate, NavLink, useNavigate, useParams } from 'react-router'
import { Alert, Button, Field, Icon } from '../ui/ui.tsx'
import type { Checklist, ChecklistDetails, RoomType } from './api.ts'
import { Dialog, Failure, Loaded, PickMenu, roomTypeName, RowButton, useUnsaved } from './parts.tsx'
import { useAdminMutation, useChecklists, useTemplate } from './queries.ts'
import { move } from './rooms.ts'
import { SkipReasons } from './SkipReasons.tsx'
import { clean, groupOrder, isSame, isValid, saveTemplate, toTemplate, type DraftItem } from './template.ts'
import { useText } from './text/text.ts'

/** Адрес /admin/checklists/reasons: у чек-листов на этом месте стоит UUID, поэтому совпасть они не могут */
const REASONS = 'reasons'

export function Checklists() {
  const { a } = useText()
  const { checklistId } = useParams()
  const checklists = useChecklists()
  const [creating, setCreating] = useState(false)
  return (
    <>
      <header className="head">
        <div>
          <h1>{a.checklists}</h1>
          <p className="sub">{a.checklistsSub}</p>
        </div>
        <Button className="button plain" onClick={() => setCreating(true)}><Icon name="plus" size={18} />{a.newChecklist}</Button>
      </header>
      <Loaded query={checklists}>
        {(all) => {
          const first = all.find((list) => list.is_active) ?? all[0]
          if (!checklistId && first) return <Navigate to={`/admin/checklists/${first.id}`} replace />
          return (
            <div className="with-nav">
              <Templates all={all} />
              {checklistId === REASONS && <SkipReasons />}
              {checklistId && checklistId !== REASONS && <Template key={checklistId} id={checklistId} />}
              {!checklistId && <p className="card">{a.pickChecklist}</p>}
            </div>
          )
        }}
      </Loaded>
      {creating && <NewChecklist onClose={() => setCreating(false)} />}
    </>
  )
}

function Templates({ all }: { all: Checklist[] }) {
  const { a } = useText()
  const link = (list: Checklist) => (
    <NavLink key={list.id} to={`/admin/checklists/${list.id}`}>
      <b>{list.title}</b>
      <span className="muted">{a.itemsCount(list.items_count)} · {a.usedIn(list.units_count)}</span>
    </NavLink>
  )
  const archived = all.filter((list) => !list.is_active)
  return (
    <nav aria-label={a.checklists} className="card templates">
      {all.filter((list) => list.is_active).map(link)}
      {archived.length > 0 && <h2 className="section">{a.archive}</h2>}
      {archived.map(link)}
      <hr />
      <NavLink to={`/admin/checklists/${REASONS}`}>
        <b>{a.reasons}</b>
        <span className="muted">{a.reasonsNav}</span>
      </NavLink>
    </nav>
  )
}

function NewChecklist({ onClose }: { onClose: () => void }) {
  const { a } = useText()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [checked, setChecked] = useState(false)
  const create = useAdminMutation((api) => api.createChecklist(title.trim()), ({ id }) => {
    onClose()
    navigate(`/admin/checklists/${id}`)
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (title.trim()) create.mutate()
  }
  return (
    <Dialog title={a.newChecklist} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <Field
          label={a.name} value={title} maxLength={255} autoFocus onChange={(event) => setTitle(event.target.value)}
          error={checked && !title.trim() ? a.errorEmpty : undefined}
        />
        <Failure error={create.error} />
        <Button type="submit" busy={create.isPending}>{a.create}</Button>
      </form>
    </Dialog>
  )
}

function Template({ id }: { id: string }) {
  const details = useTemplate(id)
  return <div className="stack grow"><Loaded query={details}>{(data) => <Editor details={data} />}</Loaded></div>
}

let lastKey = 0
const newItem = (room_type: RoomType | null): DraftItem => ({ key: `new-${(lastKey += 1)}`, text: '', room_type })

function Editor({ details }: { details: ChecklistDetails }) {
  const { a, t } = useText()
  const [base, setBase] = useState(() => toTemplate(details))
  const [draft, setDraft] = useState(base)
  const [checked, setChecked] = useState(false)
  const [focused, setFocused] = useState<string>()
  const ready = clean(draft)
  const dirty = !isSame(ready, base)
  useUnsaved(dirty)

  const save = useAdminMutation(
    (api) => saveTemplate(api, details.id, base, ready, (saved, next) => {
      setBase(saved)
      setDraft(next)
    }),
    (saved) => {
      setBase(saved)
      setDraft(saved)
      setChecked(false)
    },
  )
  const archive = useAdminMutation((api) => api.updateChecklist(details.id, { is_active: !details.is_active }))

  const change = (patch: Partial<typeof draft>) => {
    save.reset()
    setDraft({ ...draft, ...patch })
  }
  const add = (type: RoomType | null, after?: DraftItem) => {
    const item = newItem(type)
    const at = after ? draft.items.indexOf(after) + 1 : draft.items.length
    setFocused(item.key)
    change({ items: draft.items.toSpliced(at, 0, item) })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (isValid(ready)) save.mutate()
  }

  const typeName = (type: RoomType | null) => roomTypeName(type, t, a.common)
  const used = groupOrder.filter((type) => draft.items.some((item) => item.room_type === type))
  const free = groupOrder.filter((type) => !used.includes(type))

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="row wrap">
        <input
          className="title-input" aria-label={a.checklistName} maxLength={255} value={draft.title}
          aria-invalid={checked && !ready.title} onChange={(event) => change({ title: event.target.value })}
        />
        <Button className="button plain" disabled={archive.isPending} onClick={() => archive.mutate()}>
          {details.is_active ? a.toArchive : a.fromArchive}
        </Button>
        <Button type="submit" busy={save.isPending} disabled={!dirty}>{a.save}</Button>
      </div>
      {dirty && <span className="muted">{a.unsaved}</span>}
      {save.isSuccess && !dirty && <span role="status" className="accent">{a.saved}</span>}
      {checked && !isValid(ready) && <Alert>{ready.title ? a.errorItems : a.errorEmpty}</Alert>}
      <Failure error={save.error ?? archive.error} />
      <div className="notice">{a.checklistNotice}</div>
      <fieldset className="groups wide" disabled={save.isPending}>
        {used.map((type) => {
          const items = draft.items.filter((item) => item.room_type === type)
          const rest = draft.items.filter((item) => item.room_type !== type)
          const reorder = (index: number, by: -1 | 1) => change({ items: [...rest, ...move(items, index, by)] })
          return (
            <section key={type ?? 'common'} className="card stack small" aria-label={typeName(type)}>
              <div className="row between wrap">
                <h2>{typeName(type)}</h2>
                <span className="muted">{type ? a.itemsCount(items.length) : a.commonHint}</span>
              </div>
              <ul className="stack small">
                {items.map((item, index) => (
                  <li key={item.key} className="line">
                    <input
                      aria-label={a.item} value={item.text} maxLength={1000} autoFocus={item.key === focused}
                      aria-invalid={checked && !!item.id && !item.text.trim()}
                      onChange={(event) => change({
                        items: draft.items.map((old) => (old.key === item.key ? { ...old, text: event.target.value } : old)),
                      })}
                      onKeyDown={(event: KeyboardEvent) => {
                        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                        event.preventDefault() // Enter добавляет следующий пункт, а не сохраняет чек-лист
                        if (item.text.trim()) add(type, item)
                      }}
                    />
                    <RowButton icon="up" label={a.moveUp(item.text)} disabled={index === 0} onClick={() => reorder(index, -1)} />
                    <RowButton icon="down" label={a.moveDown(item.text)} disabled={index === items.length - 1} onClick={() => reorder(index, 1)} />
                    <RowButton
                      icon="close" label={a.remove(item.text)}
                      onClick={() => change({ items: draft.items.filter((old) => old.key !== item.key) })}
                    />
                  </li>
                ))}
              </ul>
              <button type="button" className="text-button" onClick={() => add(type)}><Icon name="plus" size={16} />{a.addItem}</button>
            </section>
          )
        })}
        {free.length > 0 && (
          <PickMenu label={a.addRoomType} options={free.map((value) => ({ value, name: typeName(value) }))} onPick={(type) => add(type)} />
        )}
      </fieldset>
    </form>
  )
}

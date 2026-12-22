import { useState, type FormEvent } from 'react'
import { Alert, Button, Field } from '../ui/ui.tsx'
import type { SkipReason } from './api.ts'
import { Failure, Loaded, RowButton } from './parts.tsx'
import { useAdminMutation, useSkipReasons } from './queries.ts'
import { move } from './rooms.ts'
import { useText } from './text/text.ts'

/** Причины, из которых горничная выбирает, если пункт не сделан. Каждая правка сохраняется сразу */
export function SkipReasons() {
  const { a } = useText()
  const reasons = useSkipReasons()
  return (
    <section className="card stack narrow">
      <div>
        <h2>{a.reasons}</h2>
        <p className="sub">{a.reasonsSub}</p>
      </div>
      <Loaded query={reasons}>{(all) => <Reasons all={all} />}</Loaded>
    </section>
  )
}

const same = (one: string, two: string) => one.trim().toLowerCase() === two.trim().toLowerCase()

function Reasons({ all }: { all: SkipReason[] }) {
  const { a } = useText()
  const [text, setText] = useState('')
  const active = all.filter((reason) => reason.is_active)
  const archived = all.filter((reason) => !reason.is_active)
  const taken = (value: string, id?: string) => active.some((reason) => reason.id !== id && same(reason.text, value))

  const add = useAdminMutation((api, value: string) => api.createReason(value), () => setText(''))
  const update = useAdminMutation((api, { id, ...patch }: { id: string; text?: string; is_active?: boolean }) =>
    api.updateReason(id, patch))
  const order = useAdminMutation((api, ids: string[]) => api.orderReasons(ids))
  const busy = add.isPending || update.isPending || order.isPending

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim() && !taken(text)) add.mutate(text.trim())
  }
  const reorder = (index: number, by: -1 | 1) => order.mutate(move(active, index, by).map((reason) => reason.id))

  return (
    <>
      <ul className="stack small">
        {active.map((reason, index) => (
          <li key={reason.id} className="line">
            <ReasonInput
              key={reason.text} reason={reason} taken={(value) => taken(value, reason.id)}
              onSave={(value) => update.mutate({ id: reason.id, text: value })}
            />
            <RowButton icon="up" label={a.moveUp(reason.text)} disabled={busy || index === 0} onClick={() => reorder(index, -1)} />
            <RowButton
              icon="down" label={a.moveDown(reason.text)} disabled={busy || index === active.length - 1}
              onClick={() => reorder(index, 1)}
            />
            <RowButton
              icon="close" label={active.length === 1 ? a.lastReason : a.archiveReason(reason.text)}
              disabled={busy || active.length === 1} onClick={() => update.mutate({ id: reason.id, is_active: false })}
            />
          </li>
        ))}
      </ul>
      <Failure error={add.error ?? update.error ?? order.error} />
      <form className="row top wrap" onSubmit={submit} noValidate>
        <div className="grow">
          <Field
            label={a.newReason} value={text} maxLength={200} onChange={(event) => setText(event.target.value)}
            error={text.trim() && taken(text) ? a.reasonTaken : undefined}
          />
        </div>
        <Button type="submit" busy={add.isPending} disabled={!text.trim() || taken(text)}>{a.add}</Button>
      </form>
      {archived.length > 0 && (
        <>
          <h2 className="section">{a.archive}</h2>
          <ul className="stack small">
            {archived.map((reason) => (
              <li key={reason.id} className="row between">
                <span className="muted">{reason.text}</span>
                <button
                  type="button" className="text-button" aria-label={`${a.restore}: ${reason.text}`}
                  disabled={busy || taken(reason.text)} title={taken(reason.text) ? a.reasonTaken : undefined}
                  onClick={() => update.mutate({ id: reason.id, is_active: true })}
                >
                  {a.restore}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/** Сохраняется по Enter или когда поле покидают. Пустое значение возвращает прежний текст */
function ReasonInput({ reason, taken, onSave }: {
  reason: SkipReason
  taken: (value: string) => boolean
  onSave: (value: string) => void
}) {
  const { a } = useText()
  const [value, setValue] = useState(reason.text)
  const duplicate = taken(value)
  const finish = () => {
    const next = value.trim()
    if (!next || duplicate) return setValue(reason.text)
    if (next !== reason.text) onSave(next)
  }
  return (
    <>
      <input
        aria-label={a.reasonText} value={value} maxLength={200} aria-invalid={duplicate}
        onChange={(event) => setValue(event.target.value)} onBlur={finish}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
      {duplicate && <Alert>{a.reasonTaken}</Alert>}
    </>
  )
}

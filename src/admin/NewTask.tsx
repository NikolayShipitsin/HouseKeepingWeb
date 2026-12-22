import { useState, type FormEvent } from 'react'
import { Button } from '../ui/ui.tsx'
import { dayOf, defaultDue, fromLocalInput } from './days.ts'
import { Dialog, Failure, fullName, Labeled } from './parts.tsx'
import { useAdminMutation, useBoard, useChecklists, useStaff, useUnits } from './queries.ts'
import { useText } from './text/text.ts'

export interface TaskFields {
  maid_id: string
  due: string
  note: string
}

export const toPatch = ({ maid_id, due, note }: TaskFields) => ({
  maid_id: maid_id || null, due_at: fromLocalInput(due), admin_note: note.trim() || null,
})

/** Общие поля новой уборки и правки уже созданной */
export function TaskFieldset({ value, onChange, gone, locked }: {
  value: TaskFields
  onChange: (patch: Partial<TaskFields>) => void
  /** Нынешняя горничная, если её уже нет в отеле */
  gone?: { id: string; name: string }
  locked?: boolean
}) {
  const { a } = useText()
  const { data: staff = [] } = useStaff()
  const { data: today = [] } = useBoard(dayOf(new Date()))
  const maids = staff.filter((person) => person.role === 'MAID')
  return (
    <>
      <Labeled label={a.maid} hint={locked ? a.maidLocked : a.maidHint}>
        {(field) => (
          <select {...field} value={value.maid_id} disabled={locked} onChange={(event) => onChange({ maid_id: event.target.value })}>
            <option value="">{a.unassigned}</option>
            {gone && <option value={gone.id}>{gone.name} · {a.maidLeft}</option>}
            {maids.map((maid) => (
              <option key={maid.company_user_id} value={maid.company_user_id}>
                {fullName(maid)} · {a.today.toLowerCase()} {a.tasksToday(today.filter((task) => task.maid_id === maid.company_user_id).length)}
              </option>
            ))}
          </select>
        )}
      </Labeled>
      <Labeled label={a.dueAt} hint={a.dueHint}>
        {(field) => (
          <input {...field} type="datetime-local" value={value.due} onChange={(event) => onChange({ due: event.target.value })} />
        )}
      </Labeled>
      <Labeled label={a.noteForMaid}>
        {(field) => (
          <textarea {...field} rows={3} maxLength={2000} value={value.note} onChange={(event) => onChange({ note: event.target.value })} />
        )}
      </Labeled>
    </>
  )
}

export function NewTask({ day, unitId = '', onClose }: { day: string; unitId?: string; onClose: () => void }) {
  const { a } = useText()
  const units = (useUnits().data ?? []).filter((unit) => unit.is_active)
  const checklists = (useChecklists().data ?? []).filter((list) => list.is_active)
  const [unit_id, setUnit] = useState(unitId)
  /** null, пока админ не выбрал сам: тогда берётся чек-лист апартамента по умолчанию */
  const [picked, setPicked] = useState<string | null>(null)
  const [fields, setFields] = useState<TaskFields>(() => ({ maid_id: '', due: defaultDue(day), note: '' }))
  const [checked, setChecked] = useState(false)
  const defaultId = units.find((unit) => unit.id === unit_id)?.default_checklist_id ?? ''
  const checklist_id = picked ?? defaultId
  const create = useAdminMutation(
    (api) => api.createTask({ unit_id, checklist_id, ...toPatch(fields) }),
    onClose,
  )

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (unit_id && checklist_id) create.mutate()
  }

  return (
    <Dialog title={a.newTask} side onClose={onClose}>
      <form className="stack grow" onSubmit={submit} noValidate>
        <Labeled label={a.unit} error={checked && !unit_id ? a.errorEmpty : undefined}>
          {(field) => (
            <select {...field} value={unit_id} onChange={(event) => setUnit(event.target.value)}>
              <option value="" disabled>{a.choose}</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {[unit.name, unit.address, unit.status === 'MAINTENANCE' && a.unitStatus.MAINTENANCE].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          )}
        </Labeled>
        <Labeled label={a.checklist} error={checked && !checklist_id ? a.errorEmpty : undefined}>
          {(field) => (
            <select {...field} value={checklist_id} onChange={(event) => setPicked(event.target.value)}>
              <option value="" disabled>{a.choose}</option>
              {checklists.map((list) => (
                <option key={list.id} value={list.id}>{list.title}{list.id === defaultId && ` (${a.byDefault})`}</option>
              ))}
            </select>
          )}
        </Labeled>
        <TaskFieldset value={fields} onChange={(patch) => setFields({ ...fields, ...patch })} />
        <div className="grow" />
        <Failure error={create.error} />
        <Button type="submit" busy={create.isPending}>{a.createTask}</Button>
      </form>
    </Dialog>
  )
}

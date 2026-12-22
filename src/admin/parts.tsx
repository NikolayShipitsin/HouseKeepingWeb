import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { isStatus } from '../api/client.ts'
import type { TaskStatus } from '../api/types.ts'
import { formatDue } from '../i18n/i18n.tsx'
import type { Messages } from '../i18n/ru.ts'
import { Alert, Button, ButtonLink, errorText, Icon, LoadError, Loading, Message } from '../ui/ui.tsx'
import type { UnitStatus } from './api.ts'
import { useText } from './text/text.ts'

/** Показывает данные запроса, а до них загрузку или причину, почему показать нечего */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const { a, t } = useText()
  if (isStatus(query.error, 403)) {
    return (
      <Message title={t.notInHotel}>
        <ButtonLink to="/places">{t.otherPlace}</ButtonLink>
      </Message>
    )
  }
  if (isStatus(query.error, 404, 422)) return <Message title={a.notFound} text={a.notFoundText} />
  if (query.data !== undefined) return children(query.data)
  return query.isError ? <LoadError error={query.error} retry={() => void query.refetch()} /> : <Loading />
}

export function Failure({ error }: { error: unknown }) {
  const { a, t } = useText()
  if (!error) return null
  return <Alert>{isStatus(error, 400, 404, 409) ? a.conflict : errorText(error, t)}</Alert>
}

export function Labeled({ label, hint, error, children }: {
  label: string
  hint?: string
  error?: string
  children: (field: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <span id={`${id}-note`} className={error ? 'field-error' : 'field-hint'}>{note}</span>}
    </div>
  )
}

export function Dialog({ title, side, onClose, children }: {
  title: string
  side?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const { a } = useText()
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref} className={side ? 'side' : ''} aria-labelledby={heading} onCancel={onClose}
      onMouseDown={(event) => event.target === ref.current && onClose()}
    >
      <div className="dialog-body">
        <div className="row between">
          <h2 id={heading}>{title}</h2>
          <button type="button" className="square" aria-label={a.close} onClick={onClose}><Icon name="close" size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, text, action, busy, error, onConfirm, onClose }: {
  title: string
  text: string
  action: string
  busy: boolean
  error: unknown
  onConfirm: () => void
  onClose: () => void
}) {
  const { a } = useText()
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{text}</p>
      <Failure error={error} />
      <div className="row actions">
        <Button className="button plain" onClick={onClose}>{a.close}</Button>
        <Button className="button danger" busy={busy} onClick={onConfirm}>{action}</Button>
      </div>
    </Dialog>
  )
}

/** Кнопка, под которой раскрывается список вариантов */
export function PickMenu<T>({ label, options, onPick }: {
  label: string
  options: { value: T; name: string }[]
  onPick: (value: T) => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    addEventListener('pointerdown', onPointer)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('pointerdown', onPointer)
      removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="pick" ref={root}>
      <button ref={toggle} type="button" className="dashed" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="plus" size={16} /> {label} <Icon name="down" size={16} />
      </button>
      {open && (
        <div className="pick-list" role="group" aria-label={label}>
          {options.map(({ value, name }) => (
            <button
              key={name} type="button"
              onClick={() => {
                setOpen(false)
                onPick(value)
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Filters<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: { value: T; name: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="filters">
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.name}
        </button>
      ))}
    </div>
  )
}

export const Search = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
  <label className="search">
    <Icon name="search" size={18} />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
  </label>
)

export function RowButton({ icon, label, onClick, disabled }: {
  icon: 'up' | 'down' | 'close'
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button type="button" className="row-button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={16} />
    </button>
  )
}

const unitColors: Record<UnitStatus, string> = {
  DIRTY: 'red', CLEANING: 'blue', CLEAN: 'amber', READY: 'green', MAINTENANCE: 'gray',
}
export function UnitTag({ status }: { status: UnitStatus }) {
  const { a } = useText()
  return <span className={`tag ${unitColors[status] ?? 'gray'}`}>{a.unitStatus[status] ?? status}</span>
}

const taskColors: Record<TaskStatus, string> = {
  PENDING: 'gray', IN_PROGRESS: 'blue', REWORK: 'red', COMPLETED: 'amber', APPROVED: 'green', CANCELLED: 'gray',
}
export function TaskTag({ status }: { status: TaskStatus }) {
  const { a } = useText()
  return <span className={`tag ${taskColors[status]}`}>{a.taskStatus[status]}</span>
}

export const fullName = (person: { first_name: string | null; last_name: string | null }) =>
  [person.first_name, person.last_name].filter(Boolean).join(' ')

export const roomTypeName = (type: string | null, t: Messages, common: string) =>
  type ? (t.roomTypes[type] ?? type) : common

/** Время, а для другого дня с датой */
export const moment = (iso: string | null, t: Messages) => (iso ? formatDue(iso, t) : '')

/** Не даёт случайно уйти по ссылке или закрыть вкладку, пока правки не сохранены */
export function useUnsaved(dirty: boolean) {
  const { a } = useText()
  useEffect(() => {
    if (!dirty) return
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a[href]')
      if (!link || link.getAttribute('target') === '_blank' || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (confirm(a.leaveUnsaved)) return
      event.preventDefault()
      event.stopPropagation()
    }
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    document.addEventListener('click', onClick, true)
    addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('click', onClick, true)
      removeEventListener('beforeunload', onUnload)
    }
  }, [dirty, a])
}

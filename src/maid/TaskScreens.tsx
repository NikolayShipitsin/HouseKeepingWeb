import { useMutation } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { api } from '../api/api.ts'
import { ApiError, isStatus } from '../api/client.ts'
import { queryClient } from '../api/queryClient.ts'
import type { ChecklistGroup, ChecklistItem, TaskCard } from '../api/types.ts'
import { formatDue, useI18n } from '../i18n/i18n.tsx'
import type { Messages } from '../i18n/ru.ts'
import { useActiveSession } from '../session/account.ts'
import { Alert, BackLink, Button, ButtonLink, errorText, Icon, LoadError, Loading, Message } from '../ui/ui.tsx'
import { outbox } from './outbox.ts'
import { keys, refreshTask, setTaskStatus, useChecklist, useTask, useTasks } from './queries.ts'
import { Progress } from './TaskList.tsx'

const roomName = (group: ChecklistGroup, t: Messages) =>
  group.room_name ?? (group.room_type ? (t.roomTypes[group.room_type] ?? group.room_type) : t.general)

const countDone = (items: ChecklistItem[]) => items.filter((item) => item.is_done).length

/** Загружает уборку и чек-лист. Дальше экраны сами решают, подходит ли им статус */
function WithTask({
  children,
}: {
  children: (task: TaskCard, groups: ChecklistGroup[], offline: boolean) => ReactNode
}) {
  const { t } = useI18n()
  const { taskId = '' } = useParams()
  const task = useTask(taskId)
  const checklist = useChecklist(taskId)

  const error = task.error ?? checklist.error
  if (isStatus(error, 403, 404, 422) || task.data?.status === 'CANCELLED') {
    return (
      <Message title={t.taskGone}>
        <ButtonLink to="/">{t.toTasks}</ButtonLink>
      </Message>
    )
  }
  if (!task.data || !checklist.groups) {
    return error ? <LoadError error={error} retry={() => void refreshTask(taskId)} /> : <Loading />
  }
  return children(task.data, checklist.groups, checklist.offline)
}

// ---------- Карточка апартаментов ----------

export const UnitScreen = () => <WithTask>{(task, groups) => <Unit task={task} groups={groups} />}</WithTask>

function Unit({ task, groups }: { task: TaskCard; groups: ChecklistGroup[] }) {
  const { t } = useI18n()
  const { token } = useActiveSession()
  const navigate = useNavigate()
  const id = task.task_id
  const start = useMutation({
    mutationFn: () => api.start(token, id),
    onSuccess: () => {
      setTaskStatus(id, 'IN_PROGRESS')
      // До старта это было превью без id пунктов
      queryClient.removeQueries({ queryKey: keys.checklist(id) })
      navigate('checklist')
    },
    onError: () => void refreshTask(id),
  })
  if (task.status === 'COMPLETED' || task.status === 'APPROVED') return <Navigate to="finish" replace />
  const started = task.status === 'IN_PROGRESS'

  return (
    <div className="screen with-footer">
      <header className="row">
        <BackLink to={started ? `/tasks/${id}/checklist` : '/'} />
        {task.unit_layout && <span className="muted">{t.layouts[task.unit_layout] ?? task.unit_layout}</span>}
      </header>
      <main className="stack small grow">
        <div className="stack tight">
          <h1>{task.unit_name}</h1>
          {task.unit_address && (
            <a
              className="address" target="_blank" rel="noreferrer"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(task.unit_address)}`}
            >
              <Icon name="pin" size={16} />
              {task.unit_address}
            </a>
          )}
        </div>
        {task.review_comment && <Redo task={task} groups={groups} />}
        <div className="columns">
          <div className={`fact ${task.due_at ? 'amber' : ''}`}>
            <small>{t.dueLabel}</small>
            <b>{task.due_at ? formatDue(task.due_at, t) : t.noDue}</b>
          </div>
          <div className="fact">
            <small>{t.cleaningType}</small>
            <b>{task.checklist_title}</b>
          </div>
        </div>
        {(task.access_info || task.admin_note) && (
          <div className="card stack small">
            {task.access_info && (
              <div>
                <h2 className="section">{t.access}</h2>
                <p className="notes">{task.access_info}</p>
              </div>
            )}
            {task.admin_note && (
              <div>
                <h2 className="section">{t.adminNote}</h2>
                <p className="notes">{task.admin_note}</p>
              </div>
            )}
          </div>
        )}
        <h2 className="section">{t.whatToClean} · {t.items(task.progress_total)}</h2>
        {groups.length > 0 && (
          <ul className="rows">
            {groups.map((group, index) => (
              <li key={index}><span>{roomName(group, t)}</span><small>{t.items(group.items.length)}</small></li>
            ))}
          </ul>
        )}
      </main>
      <footer className="footer">
        {start.isError && !isStatus(start.error, 403, 409) && <Alert>{errorText(start.error, t)}</Alert>}
        {started
          ? <ButtonLink to="checklist">{t.continueCleaning}</ButtonLink>
          : (
            <Button onClick={() => start.mutate()} busy={start.isPending}>
              {task.status === 'REWORK' ? t.startRework : t.start}
            </Button>
          )}
      </footer>
    </div>
  )
}

/** Комментарий админа и пункты, которые ещё не переделаны */
function Redo({ task, groups }: { task: TaskCard; groups: ChecklistGroup[] }) {
  const { t } = useI18n()
  const items = groups.flatMap((group) =>
    group.items.filter(toRedo).map((item) => `${roomName(group, t)} · ${item.text}`),
  )
  return (
    <section className="redo">
      <h2 className="section">{t.whatToRedo}</h2>
      <p className="notes">{task.review_comment}</p>
      {items.length > 0 && <ul>{items.map((text, index) => <li key={index}>{text}</li>)}</ul>}
    </section>
  )
}

const toRedo = (item: ChecklistItem) => item.needs_rework && !item.is_done

// ---------- Чек-лист ----------

export const ChecklistScreen = () => (
  <WithTask>
    {(task, groups, offline) => {
      if (task.status === 'COMPLETED' || task.status === 'APPROVED') return <Navigate to="../finish" relative="path" replace />
      if (task.status !== 'IN_PROGRESS') return <Navigate to=".." relative="path" replace />
      return <Checklist task={task} groups={groups} offline={offline} />
    }}
  </WithTask>
)

function Checklist({ task, groups, offline }: { task: TaskCard; groups: ChecklistGroup[]; offline: boolean }) {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const isFull = (group: ChecklistGroup) => countDone(group.items) === group.items.length
  // Считаем один раз: иначе после последней галочки комната переключалась бы сама
  const [first] = useState(() => Math.max(0, groups.findIndex((group) => !isFull(group))))
  const current = Number(params.get('room') ?? first)
  const room = groups[current] ?? groups[0]

  const openRoom = (index: number) => {
    setParams({ room: String(index) }, { replace: true })
    scrollTo(0, 0)
  }

  const items = groups.flatMap((group) => group.items)
  const nextIndex = [...groups.keys()]
    .map((offset) => (current + 1 + offset) % groups.length)
    .find((index) => index !== current && !isFull(groups[index]!))
  const due = task.due_at && t.dueBy(formatDue(task.due_at, t))

  return (
    <div className="screen with-footer checklist">
      <header className="checklist-header">
        <div className="row">
          <BackLink to="/" />
          <div className="grow">
            <h1>{task.unit_name}</h1>
            <span className="muted">{[due, t.doneOf(countDone(items), items.length)].filter(Boolean).join(' · ')}</span>
          </div>
          <Link to=".." relative="path" className="square" aria-label={t.unitInfo}><Icon name="key" /></Link>
        </div>
        <Progress done={countDone(items)} total={items.length} />
        {groups.length > 1 && (
          <nav aria-label={t.rooms} className="rooms">
            {groups.map((group, index) => (
              <button
                key={index} type="button" aria-current={index === current ? 'true' : undefined}
                className={isFull(group) ? 'full' : ''} onClick={() => openRoom(index)}
                ref={index === current ? scrollIntoRow : undefined}
              >
                {roomName(group, t)}
                <small>{isFull(group) ? t.ready : `${countDone(group.items)}/${group.items.length}`}</small>
              </button>
            ))}
          </nav>
        )}
        {offline && <div className="notice" role="status">{t.offlineMarks}</div>}
      </header>
      <main className="stack small grow">
        {task.review_comment && groups.some((group) => group.items.some(toRedo)) && (
          <div className="redo"><b>{t.whatToRedo}</b><p className="notes">{task.review_comment}</p></div>
        )}
        {room ? <h2>{roomName(room, t)}</h2> : <p>{t.emptyChecklist}</p>}
        {room?.items.map((item, index) => (
          <button
            key={item.result_id ?? index} type="button" role="checkbox" aria-checked={item.is_done} className="item"
            disabled={!item.result_id}
            onClick={() => outbox.put(task.task_id, item.result_id!, { is_done: !item.is_done })}
          >
            <span className="tick"><Icon name="check" size={14} width={3.5} /></span>
            <span>
              {item.text}
              {toRedo(item) && <small className="red">{t.redo}</small>}
              {item.require_photo && !item.photo_url && <small>{t.needPhoto}</small>}
            </span>
          </button>
        ))}
        {nextIndex !== undefined && (
          <button type="button" className="next-room" onClick={() => openRoom(nextIndex)}>
            {t.nextRoom(roomName(groups[nextIndex]!, t))}
          </button>
        )}
      </main>
      <footer className="footer">
        <ButtonLink to="../finish" relative="path">{t.finish}</ButtonLink>
      </footer>
    </div>
  )
}

const scrollIntoRow = (button: HTMLButtonElement | null) =>
  button?.scrollIntoView({ block: 'nearest', inline: 'center' })

// ---------- Сдача номера ----------

export const FinishScreen = () => (
  <WithTask>
    {(task, groups) => {
      if (task.status === 'COMPLETED' || task.status === 'APPROVED') return <Sent task={task} />
      if (task.status !== 'IN_PROGRESS') return <Navigate to=".." relative="path" replace />
      return <Finish task={task} groups={groups} />
    }}
  </WithTask>
)

function Finish({ task, groups }: { task: TaskCard; groups: ChecklistGroup[] }) {
  const { t } = useI18n()
  const { token } = useActiveSession()
  const id = task.task_id
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)

  const items = groups.flatMap((group) => group.items.map((item) => ({ ...item, room: roomName(group, t) })))
  const skipped = items.filter((item) => !item.is_done)
  const noPhoto = items.filter((item) => item.is_done && item.require_photo && !item.photo_url)
  const reasonOf = (item: ChecklistItem) => drafts[item.result_id!] ?? item.skip_reason ?? ''

  const complete = useMutation({
    mutationFn: async () => {
      // Вместе со сдачей уходит всё, что не успело отправиться раньше
      const results = new Map(outbox.forTask(id).map((patch) => [patch.result_id, patch]))
      for (const item of skipped) {
        const result_id = item.result_id!
        results.set(result_id, { ...results.get(result_id), result_id, skip_reason: reasonOf(item).trim() })
      }
      try {
        await api.complete(token, id, [...results.values()])
      } catch (error) {
        // Ответ на прошлую попытку мог потеряться, а номер уже сдан
        if (!isStatus(error, 409) || (await api.task(token, id)).status !== 'COMPLETED') throw error
      }
    },
    onSuccess: () => {
      outbox.dropTask(id)
      setTaskStatus(id, 'COMPLETED')
      void queryClient.invalidateQueries({ queryKey: keys.tasks() })
      scrollTo(0, 0)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) void refreshTask(id)
    },
  })

  const submit = () => {
    setChecked(true)
    if (skipped.every((item) => reasonOf(item).trim())) complete.mutate()
  }

  return (
    <div className="screen with-footer">
      <header className="row">
        <BackLink to={`/tasks/${id}/checklist`} />
        <span className="muted">{task.unit_name}</span>
      </header>
      <main className="stack small grow">
        <h1>{t.finishTitle}</h1>
        <ul className="rows">
          <li><span>{t.itemsDone}</span><b>{t.doneOf(items.length - skipped.length, items.length)}</b></li>
        </ul>
        {noPhoto.length > 0 && (
          <Alert>
            {t.photoBlocked}
            <ul>{noPhoto.map((item) => <li key={item.result_id}>{item.room} · {item.text}</li>)}</ul>
          </Alert>
        )}
        {skipped.map((item) => (
          <SkippedItem
            key={item.result_id} title={`${t.notDone}: ${item.room} · ${item.text}`} value={reasonOf(item)}
            missing={checked && !reasonOf(item).trim()}
            onChange={(value) => setDrafts({ ...drafts, [item.result_id!]: value })}
            onSave={(value) => {
              if (value !== (item.skip_reason ?? '')) outbox.put(id, item.result_id!, { skip_reason: value || null })
            }}
          />
        ))}
        {skipped.length > 0 && (
          <Link to="../checklist" relative="path" className="text-button">{t.goBackAndFinish}</Link>
        )}
      </main>
      <footer className="footer">
        {complete.isError && <Alert>{errorText(complete.error, t)}</Alert>}
        <Button onClick={submit} busy={complete.isPending} disabled={noPhoto.length > 0}>{t.submit}</Button>
      </footer>
    </div>
  )
}

function SkippedItem({
  title, value, missing, onChange, onSave,
}: {
  title: string
  value: string
  missing: boolean
  onChange: (value: string) => void
  onSave: (value: string) => void
}) {
  const { t } = useI18n()
  return (
    <div className="skipped">
      <b>{title}</b>
      <label>
        {t.whyNot}
        <input
          value={value} maxLength={2000} aria-invalid={missing}
          onChange={(event) => onChange(event.target.value)} onBlur={() => onSave(value.trim())}
        />
      </label>
      {missing && <span className="field-error">{t.errorReason}</span>}
    </div>
  )
}

function Sent({ task }: { task: TaskCard }) {
  const { t } = useI18n()
  const { data: tasks = [] } = useTasks()
  const next = tasks.find(
    (other) => other.task_id !== task.task_id && ['IN_PROGRESS', 'PENDING', 'REWORK'].includes(other.status),
  )
  return (
    <div className="screen with-footer">
      <main className="message">
        <span className="badge-icon green"><Icon name="check" size={36} width={2.5} /></span>
        <h1>{t.sentTitle}</h1>
        <p>
          {t.sentText(task.unit_name)}
          {next && ` ${t.nextTask([next.unit_name, next.due_at && t.dueBy(formatDue(next.due_at, t))].filter(Boolean).join(', '))}`}
        </p>
      </main>
      <footer className="footer">
        {next && <ButtonLink to={`/tasks/${next.task_id}`}>{t.goNext}</ButtonLink>}
        <Link to="/" className={next ? 'text-button' : 'button'}>{t.toTasks}</Link>
      </footer>
    </div>
  )
}

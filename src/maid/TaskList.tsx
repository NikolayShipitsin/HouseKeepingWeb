import { Link } from 'react-router'
import { isStatus } from '../api/client.ts'
import type { TaskSummary } from '../api/types.ts'
import { formatDue, useI18n } from '../i18n/i18n.tsx'
import { placeKey, useActiveSession, useWorkplaces } from '../session/account.ts'
import { ButtonLink, Icon, initials, LoadError, Loading, Message } from '../ui/ui.tsx'
import { useTasks } from './queries.ts'

export function TaskList() {
  const { t } = useI18n()
  const tasks = useTasks()

  if (isStatus(tasks.error, 403)) {
    return (
      <Message title={t.notInHotel}>
        <ButtonLink to="/places">{t.otherPlace}</ButtonLink>
      </Message>
    )
  }
  if (!tasks.data) return tasks.isError ? <LoadError error={tasks.error} retry={tasks.refetch} /> : <Loading />

  const active = tasks.data.filter((task) => task.status === 'IN_PROGRESS')
  const next = tasks.data.filter((task) => task.status === 'PENDING' || task.status === 'REWORK')
  const done = tasks.data.filter((task) => task.status === 'COMPLETED' || task.status === 'APPROVED')

  return (
    <div className="screen">
      <PlaceHeader />
      <div className="row between wrap">
        <h1>{t.tasksTitle}</h1>
        {tasks.data.length > 0 && <span className="muted">{t.tasksDone(done.length, tasks.data.length)}</span>}
      </div>
      <main className="stack small grow">
        {active.length > 0 && <h2 className="section">{t.groupActive}</h2>}
        {active.map((task) => <ActiveTask key={task.task_id} task={task} />)}
        {next.length > 0 && <h2 className="section">{t.groupNext}</h2>}
        {next.map((task) => <NextTask key={task.task_id} task={task} />)}
        {active.length + next.length === 0 && (
          <div className="card stack tight">
            <b>{t.noTasks}</b>
            <span className="muted">{t.noTasksText}</span>
          </div>
        )}
        {done.length > 0 && <h2 className="section">{t.groupDone}</h2>}
        {done.map((task) => (
          <div key={task.task_id} className="done-task">
            <span>{task.unit_name}</span>
            <b>{task.status === 'APPROVED' ? t.approved : t.awaitsReview}</b>
          </div>
        ))}
      </main>
      <button
        type="button" className="text-button refresh" onClick={() => tasks.refetch()} disabled={tasks.isFetching}
      >
        <Icon name="refresh" size={16} />
        {tasks.isError ? t.errorOffline : t.updatedAt(formatDue(new Date(tasks.dataUpdatedAt).toISOString(), t))}
      </button>
    </div>
  )
}

function PlaceHeader() {
  const { t } = useI18n()
  const { companyId, role } = useActiveSession()
  const { data: places = [] } = useWorkplaces()
  const current = places.find((place) => placeKey(place) === `${companyId}:${role}`)
  const others = places.length - (current ? 1 : 0)
  return (
    <Link to="/places" className="place">
      <span className="avatar" aria-hidden="true">{initials(current?.company_name ?? '')}</span>
      <span className="grow">
        <b>{current?.company_name ?? ' '}</b>
        <small>{t.roleMaid}{others > 0 && ` · ${t.morePlaces(others)}`}</small>
      </span>
      <Icon name="down" size={18} />
    </Link>
  )
}

const details = (task: TaskSummary) => [task.unit_address, task.checklist_title].filter(Boolean).join(' · ')

function Due({ task }: { task: TaskSummary }) {
  const { t } = useI18n()
  if (!task.due_at) return null
  const late = new Date(task.due_at).getTime() < Date.now()
  const time = formatDue(task.due_at, t)
  return <span className={`tag ${late ? 'red' : 'amber'}`}>{late ? t.overdue(time) : t.dueBy(time)}</span>
}

function ActiveTask({ task }: { task: TaskSummary }) {
  const { t } = useI18n()
  return (
    <Link to={`/tasks/${task.task_id}/checklist`} className="card task active">
      <span className="row between wrap"><b>{task.unit_name}</b><Due task={task} /></span>
      <span className="muted">{details(task)}</span>
      <Progress done={task.progress_done} total={task.progress_total} />
      <span className="accent">{t.continue} · {t.doneOf(task.progress_done, task.progress_total)}</span>
    </Link>
  )
}

function NextTask({ task }: { task: TaskSummary }) {
  const { t } = useI18n()
  return (
    <Link to={`/tasks/${task.task_id}`} className="card task">
      <span className="row between wrap"><b>{task.unit_name}</b><Due task={task} /></span>
      <span className="muted">{details(task)}</span>
      {task.status === 'REWORK' && <span className="tag red">{t.rework}</span>}
    </Link>
  )
}

export function Progress({ done, total }: { done: number; total: number }) {
  return (
    <span className="progress">
      <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </span>
  )
}

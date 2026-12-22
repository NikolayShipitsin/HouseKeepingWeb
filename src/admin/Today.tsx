import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { TaskStatus } from '../api/types.ts'
import { Progress } from '../maid/TaskList.tsx'
import { Button, ButtonLink, Icon, initials } from '../ui/ui.tsx'
import type { AdminTask } from './api.ts'
import { dayOf, dayToDate, isDay, shiftDay } from './days.ts'
import { NewTask } from './NewTask.tsx'
import { Loaded, moment } from './parts.tsx'
import { useBoard, useChecklists, useUnits } from './queries.ts'
import { useText } from './text/text.ts'

export function Today() {
  const { a, t } = useText()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const today = dayOf(new Date())
  const asked = params.get('day')
  const day = isDay(asked) ? asked : today
  const board = useBoard(day)
  const units = useUnits()
  const checklists = useChecklists()
  const notReady = units.data && checklists.data
    && (!units.data.some((unit) => unit.is_active) || !checklists.data.some((list) => list.is_active))

  const open = (next: string) => setParams(next === today ? {} : { day: next })
  const date = dayToDate(day).toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <header className="head">
        <div>
          <h1>{day === today ? a.today : date}</h1>
          <div className="row days">
            <button type="button" className="row-button" aria-label={a.prevDay} onClick={() => open(shiftDay(day, -1))}>
              <Icon name="back" size={16} />
            </button>
            {day === today
              ? <span className="sub">{date}</span>
              : <button type="button" className="text-button" onClick={() => open(today)}>{a.today}</button>}
            <button type="button" className="row-button flip" aria-label={a.nextDay} onClick={() => open(shiftDay(day, 1))}>
              <Icon name="back" size={16} />
            </button>
          </div>
        </div>
        <Button disabled={!!notReady} onClick={() => setCreating(true)}><Icon name="plus" size={18} />{a.newTask}</Button>
      </header>
      {notReady && (
        <section className="card stack small">
          <h2>{a.setupTitle}</h2>
          <p>{a.setupText}</p>
          <div className="row wrap">
            <ButtonLink className="button plain" to="/admin/checklists">{a.checklists}</ButtonLink>
            <ButtonLink className="button plain" to="/admin/units/new">{a.addUnit}</ButtonLink>
          </div>
        </section>
      )}
      <Loaded query={board}>{(tasks) => <Board tasks={tasks} />}</Loaded>
      {creating && <NewTask day={day} onClose={() => setCreating(false)} />}
    </>
  )
}

function Board({ tasks }: { tasks: AdminTask[] }) {
  const { a } = useText()
  const by = (...statuses: TaskStatus[]) => tasks.filter((task) => statuses.includes(task.status))
  const columns = [
    { name: a.columnNew, tasks: by('PENDING', 'REWORK') },
    { name: a.columnActive, tasks: by('IN_PROGRESS') },
    { name: a.columnReview, tasks: by('COMPLETED') },
    { name: a.columnDone, tasks: by('APPROVED') },
  ]
  return (
    <>
      <dl className="stats">
        <div><dt>{a.statTotal}</dt><dd>{tasks.length}</dd></div>
        <div><dt>{a.statActive}</dt><dd className="blue">{columns[1]!.tasks.length}</dd></div>
        <div><dt>{a.statReview}</dt><dd className="amber">{columns[2]!.tasks.length}</dd></div>
      </dl>
      <div className="board">
        {columns.map((column) => (
          <section key={column.name} aria-label={column.name}>
            <h2>{column.name}<span>{column.tasks.length}</span></h2>
            {column.tasks.map((task) => <TaskCard key={task.task_id} task={task} />)}
            {column.tasks.length === 0 && <span className="muted empty">{a.emptyColumn}</span>}
          </section>
        ))}
      </div>
    </>
  )
}

function TaskCard({ task }: { task: AdminTask }) {
  const { a } = useText()
  return (
    <Link to={`/admin/tasks/${task.task_id}`} className="board-card">
      <span className="row between"><b>{task.unit_name}</b><TaskTime task={task} /></span>
      <span className="muted">{task.checklist_title}</span>
      <span className="row person">
        <span className="avatar" aria-hidden="true">{task.maid_name ? initials(task.maid_name) : '?'}</span>
        {task.maid_name ?? a.unassigned}
      </span>
      {task.status === 'IN_PROGRESS' && <Progress done={task.progress_done} total={task.progress_total} />}
      {task.status === 'REWORK' && <span className="tag red">{a.taskStatus.REWORK}</span>}
    </Link>
  )
}

export function TaskTime({ task }: { task: AdminTask }) {
  const { a, t } = useText()
  if (task.status === 'COMPLETED' || task.status === 'APPROVED') {
    return <span className="time green">{a.handedIn(moment(task.finished_at, t))}</span>
  }
  if (!task.due_at) return null
  const late = new Date(task.due_at).getTime() < Date.now()
  return <span className={`time ${late ? 'red' : ''}`}>{a.due(moment(task.due_at, t))}</span>
}

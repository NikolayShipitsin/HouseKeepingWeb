import { useState } from 'react'
import { Link } from 'react-router'
import { ButtonLink, Icon } from '../ui/ui.tsx'
import type { AdminTask, UnitRow } from './api.ts'
import { dayOf } from './days.ts'
import { Filters, Loaded, Search, UnitTag } from './parts.tsx'
import { useBoard, useUnits } from './queries.ts'
import { useText } from './text/text.ts'
import { TaskTime } from './Today.tsx'

export function Units() {
  const { a } = useText()
  const units = useUnits()
  const count = (active: boolean) => units.data?.filter((unit) => unit.is_active === active).length ?? 0
  return (
    <>
      <header className="head">
        <div>
          <h1>{a.units}</h1>
          <p className="sub">{units.data && a.unitsCount(count(true), count(false))}</p>
        </div>
        <ButtonLink to="/admin/units/new"><Icon name="plus" size={18} />{a.addUnit}</ButtonLink>
      </header>
      <Loaded query={units}>{(data) => <UnitTable units={data} />}</Loaded>
    </>
  )
}

type Filter = 'all' | 'dirty' | 'review' | 'archive'
const matches: Record<Filter, (unit: UnitRow) => boolean> = {
  all: (unit) => unit.is_active,
  dirty: (unit) => unit.is_active && unit.status === 'DIRTY',
  review: (unit) => unit.is_active && unit.status === 'CLEAN',
  archive: (unit) => !unit.is_active,
}

function UnitTable({ units }: { units: UnitRow[] }) {
  const { a, t } = useText()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const { data: today = [] } = useBoard(dayOf(new Date()))
  const count = (name: Filter) => units.filter(matches[name]).length
  const needle = query.trim().toLowerCase()
  const shown = units.filter((unit) =>
    matches[filter](unit) && `${unit.name} ${unit.address ?? ''}`.toLowerCase().includes(needle))

  return (
    <>
      <div className="toolbar">
        <Search label={a.searchUnit} value={query} onChange={setQuery} />
        <Filters
          label={a.status} value={filter} onChange={setFilter}
          options={[
            { value: 'all', name: a.all },
            { value: 'dirty', name: `${a.filterDirty} · ${count('dirty')}` },
            { value: 'review', name: `${a.filterReview} · ${count('review')}` },
            { value: 'archive', name: `${a.archive} · ${count('archive')}` },
          ]}
        />
      </div>
      <div className="table">
        <table>
          <thead>
            <tr><th>{a.unit}</th><th>{a.layout}</th><th>{a.status}</th><th>{a.defaultChecklist}</th><th>{a.today}</th></tr>
          </thead>
          <tbody>
            {shown.map((unit) => (
              <tr key={unit.id}>
                <th scope="row">
                  <Link to={`/admin/units/${unit.id}`}>{unit.name}</Link>
                  {unit.address && <span className="muted">{unit.address}</span>}
                </th>
                <td>{unit.layout ? (t.layouts[unit.layout] ?? unit.layout) : '–'}</td>
                <td><UnitTag status={unit.status} /></td>
                <td>{unit.default_checklist_title ?? '–'}</td>
                <td><UnitToday tasks={today.filter((task) => task.unit_id === unit.id)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="empty">{units.length ? a.nothingFound : a.noUnits}</p>}
      </div>
    </>
  )
}

function UnitToday({ tasks }: { tasks: AdminTask[] }) {
  const { a } = useText()
  if (tasks.length === 0) return '–'
  return tasks.map((task) => (
    <Link key={task.task_id} to={`/admin/tasks/${task.task_id}`} className="task-line">
      {task.maid_name ?? a.unassigned} <TaskTime task={task} />
    </Link>
  ))
}

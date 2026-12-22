import { useState } from 'react'
import { Link, useParams } from 'react-router'
import type { ChecklistItem } from '../api/types.ts'
import { useI18n } from '../i18n/i18n.tsx'
import { localizeReason } from '../i18n/skipReasons.ts'
import { Button, Icon } from '../ui/ui.tsx'
import type { TaskReview } from './api.ts'
import { toLocalInput } from './days.ts'
import { TaskFieldset, toPatch, type TaskFields } from './NewTask.tsx'
import { Confirm, Failure, Labeled, Loaded, moment, roomTypeName, TaskTag } from './parts.tsx'
import { useAdminMutation, useAdminTask, useStaff } from './queries.ts'
import { useText } from './text/text.ts'

export function TaskScreen() {
  const { taskId = '' } = useParams()
  const task = useAdminTask(taskId)
  return <Loaded query={task}>{(data) => <Task key={taskId} task={data} />}</Loaded>
}

function Task({ task }: { task: TaskReview }) {
  const { a, t } = useText()
  const [redo, setRedo] = useState<string[]>([])
  const reviewing = task.status === 'COMPLETED'
  const editable = task.status === 'PENDING' || task.status === 'REWORK' || task.status === 'IN_PROGRESS'
  const toggle = (id: string) => setRedo(redo.includes(id) ? redo.filter((other) => other !== id) : [...redo, id])

  return (
    <>
      <Link to="/admin" className="crumb"><Icon name="back" size={16} />{a.today}</Link>
      <header>
        <div className="row wrap"><h1>{task.unit_name}</h1><TaskTag status={task.status} /></div>
        <p className="sub">{summary(task, a, t)}</p>
        <Link to={`/admin/units/${task.unit_id}`} className="link">{a.openUnit}</Link>
      </header>
      <div className="with-side">
        <div className="groups">
          {task.groups.map((group, index) => (
            <section key={index} className="card stack small">
              <h2>{group.room_name ?? roomTypeName(group.room_type, t, a.common)}</h2>
              <ul className="results">
                {group.items.map((item, position) => (
                  <Result
                    key={item.result_id ?? position} item={item}
                    redo={reviewing && item.result_id ? redo.includes(item.result_id) : undefined}
                    onToggle={() => toggle(item.result_id!)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {task.groups.length === 0 && <p className="muted">{t.emptyChecklist}</p>}
        </div>
        <aside className="stack">
          {task.status === 'APPROVED' && (
            <div role="status" className="success">
              <b>{a.acceptedText(task.unit_name)}</b>
              {task.reviewer_name && <span>{a.reviewedBy(task.reviewer_name, moment(task.reviewed_at, t))}</span>}
            </div>
          )}
          {task.status === 'CANCELLED' && <div className="notice">{a.cancelledText}</div>}
          {task.review_comment && task.status !== 'APPROVED' && (
            <div className="notice"><b>{a.returnedText}</b><p className="notes">{task.review_comment}</p></div>
          )}
          {reviewing && <Decision task={task} redo={redo} onReturned={() => setRedo([])} />}
          {editable && <Edit key={task.status} task={task} />}
          {!editable && task.admin_note && (
            <section className="card stack small"><h2>{a.noteForMaid}</h2><p className="notes">{task.admin_note}</p></section>
          )}
        </aside>
      </div>
    </>
  )
}

function summary(task: TaskReview, a: ReturnType<typeof useText>['a'], t: ReturnType<typeof useText>['t']) {
  const { started_at: from, finished_at: to } = task
  const finished = task.status === 'COMPLETED' || task.status === 'APPROVED'
  const minutes = from && to ? Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000) : 0
  return [
    task.maid_name ?? a.unassigned,
    task.checklist_title,
    from && (finished && to ? `${moment(from, t)} – ${moment(to, t)} (${a.minutes(minutes)})` : moment(from, t)),
    a.itemsOf(task.progress_done, task.progress_total),
  ].filter(Boolean).join(' · ')
}

function Result({ item, redo, onToggle }: { item: ChecklistItem; redo: boolean | undefined; onToggle: () => void }) {
  const { a } = useText()
  const { lang } = useI18n()
  const state = item.is_done ? 'done' : item.skip_reason ? 'skipped-item' : 'todo'
  return (
    <li className={state}>
      <span className="mark">
        {state === 'todo' ? <span className="dot" /> : <Icon name={item.is_done ? 'check' : 'alert'} size={18} width={3} />}
      </span>
      <span className="grow">
        {item.text}
        {!item.is_done && item.skip_reason && <small>{a.reason(localizeReason(item.skip_reason, lang))}</small>}
        {item.needs_rework && !item.is_done && <small className="red">{a.needsRework}</small>}
      </span>
      {redo !== undefined && (
        <label className={`chip ${redo ? 'on' : ''}`}>
          <input type="checkbox" checked={redo} onChange={onToggle} aria-label={`${a.redoItem}: ${item.text}`} />{a.redoItem}
        </label>
      )}
    </li>
  )
}

function Decision({ task, redo, onReturned }: { task: TaskReview; redo: string[]; onReturned: () => void }) {
  const { a } = useText()
  const [comment, setComment] = useState('')
  const [checked, setChecked] = useState(false)
  const approve = useAdminMutation((api) => api.approveTask(task.task_id))
  const giveBack = useAdminMutation((api) => api.returnTask(task.task_id, comment.trim(), redo), onReturned)
  const busy = approve.isPending || giveBack.isPending
  return (
    <section className="card stack">
      <h2>{a.decision}</h2>
      <Button className="button green" busy={approve.isPending} disabled={busy} onClick={() => approve.mutate()}>{a.accept}</Button>
      <Labeled label={a.returnComment} hint={a.redoHint} error={checked && !comment.trim() ? a.errorComment : undefined}>
        {(field) => (
          <textarea
            {...field} rows={3} maxLength={2000} placeholder={a.returnPlaceholder} value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        )}
      </Labeled>
      <Button
        className="button plain" busy={giveBack.isPending} disabled={busy}
        onClick={() => {
          setChecked(true)
          if (comment.trim()) giveBack.mutate()
        }}
      >
        {redo.length ? a.giveBackItems(redo.length) : a.giveBack}
      </Button>
      <Failure error={approve.error ?? giveBack.error} />
    </section>
  )
}

function Edit({ task }: { task: TaskReview }) {
  const { a } = useText()
  const { data: staff } = useStaff()
  const [base, setBase] = useState<TaskFields>({
    maid_id: task.maid_id ?? '', due: toLocalInput(task.due_at), note: task.admin_note ?? '',
  })
  const [fields, setFields] = useState(base)
  const [cancelling, setCancelling] = useState(false)
  const save = useAdminMutation((api) => {
    // Шлём только изменённое, чтобы не затереть чужую правку остальных полей
    const next = toPatch(fields)
    return api.updateTask(task.task_id, {
      ...(fields.maid_id !== base.maid_id && { maid_id: next.maid_id }),
      ...(fields.due !== base.due && { due_at: next.due_at }),
      ...(fields.note !== base.note && { admin_note: next.admin_note }),
    })
  }, () => setBase(fields))
  const cancel = useAdminMutation((api) => api.cancelTask(task.task_id), () => setCancelling(false))

  const left = !!staff && !!task.maid_id && !staff.some((person) => person.company_user_id === task.maid_id)
  const started = task.status === 'IN_PROGRESS'
  return (
    <section className="card stack">
      <h2>{a.taskSettings}</h2>
      <TaskFieldset
        value={fields} locked={started && !left}
        gone={left ? { id: task.maid_id!, name: task.maid_name ?? '' } : undefined}
        onChange={(patch) => {
          save.reset()
          setFields({ ...fields, ...patch })
        }}
      />
      <Failure error={save.error} />
      {save.isSuccess && <p role="status" className="success">{a.saved}</p>}
      <Button busy={save.isPending} onClick={() => save.mutate()}>{a.save}</Button>
      {!started && <Button className="button plain red" onClick={() => setCancelling(true)}>{a.cancelTask}</Button>}
      {cancelling && (
        <Confirm
          title={a.cancelTask} text={a.cancelTaskText(task.unit_name)} action={a.cancelTask}
          busy={cancel.isPending} error={cancel.error} onConfirm={() => cancel.mutate()} onClose={() => setCancelling(false)}
        />
      )}
    </section>
  )
}

import type { AdminTask } from './api.ts'

/** Дата по местному времени в виде 2026-12-22, как её ждёт API */
export function dayOf(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Полдень, чтобы перевод часов не сдвинул дату */
export const dayToDate = (day: string) => new Date(`${day}T12:00:00`)

export function shiftDay(day: string, by: number): string {
  const date = dayToDate(day)
  date.setDate(date.getDate() + by)
  return dayOf(date)
}

export const isDay = (value: string | null): value is string =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dayToDate(value).getTime())

/** Сервер относит задачу к дню срока, а без срока к дню создания */
export const taskDay = (task: Pick<AdminTask, 'due_at' | 'created_at'>) => dayOf(new Date(task.due_at ?? task.created_at))

/** Задачи дня и хвосты прошлых дней: в списке за сегодня сервер их не отдаёт */
export function mergeBoard(ofDay: AdminTask[], open: AdminTask[], day: string): AdminTask[] {
  const seen = new Set(ofDay.map((task) => task.task_id))
  const late = open.filter((task) => {
    if (seen.has(task.task_id) || taskDay(task) >= day) return false
    seen.add(task.task_id)
    return true
  })
  const time = (task: AdminTask) => (task.due_at ? new Date(task.due_at).getTime() : Infinity)
  return [...late, ...ofDay].filter((task) => task.status !== 'CANCELLED').sort((a, b) => time(a) - time(b) || 0)
}

/** Значение для input type="datetime-local" */
export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  return `${dayOf(date)}T${date.toTimeString().slice(0, 5)}`
}

export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null)

/** К 14:00 выбранного дня, а если это время прошло, то через три часа */
export function defaultDue(day: string, now = new Date()): string {
  const due = new Date(`${day}T14:00:00`)
  if (due <= now) {
    due.setTime(now.getTime() + 3 * 3_600_000)
    due.setMinutes(0, 0, 0)
  }
  return toLocalInput(due.toISOString())
}

/**
 * Очередь отметок. Каждая галочка сначала попадает сюда, потом уходит на сервер.
 * Если связи нет или приложение закрыли, отметка остаётся в localStorage и уйдёт позже.
 */
import { useSyncExternalStore } from 'react'
import { api } from '../api/api.ts'
import { isStatus, isTemporary } from '../api/client.ts'
import type { ChecklistGroup, ChecklistItem, ResultPatch } from '../api/types.ts'
import { session, type Session } from '../session/session.ts'

const KEY = 'hk.outbox'
const RETRY_MS = 10_000

interface Entry {
  userId: string
  companyId: string
  taskId: string
  resultId: string
  patch: ResultPatch
}

export type PendingResult = { result_id: string } & ResultPatch

type Entries = Readonly<Record<string, Entry>>

function load(): Entries {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

let entries = load()
/** Последняя отправка не удалась: показываем, что отметки пока только на телефоне */
let stalled = false
let snapshot = { entries, stalled }
const listeners = new Set<() => void>()

function notify() {
  snapshot = { entries, stalled }
  for (const listener of listeners) listener()
}

function save(next: Entries) {
  entries = next
  localStorage.setItem(KEY, JSON.stringify(entries))
  notify()
}

function setStalled(next: boolean) {
  if (stalled === next) return
  stalled = next
  notify()
}

function without(ids: string[]) {
  save(Object.fromEntries(Object.entries(entries).filter(([id]) => !ids.includes(id))))
}

addEventListener('storage', (event) => {
  if (event.key !== KEY && event.key !== null) return
  entries = load()
  notify()
})

const belongsTo = (entry: Entry, current: Session) =>
  entry.userId === current.userId && entry.companyId === current.companyId

interface Handlers {
  /** Отметка сохранена на сервере */
  onSaved(taskId: string, item: ChecklistItem): Promise<void> | void
  /** Сервер отказал насовсем: уборку сдали или передали другому */
  onRejected(taskId: string): void
}

let handlers: Handlers = { onSaved() {}, onRejected() {} }
let running: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | undefined

async function run() {
  for (;;) {
    const current = session.get()
    if (!current?.companyId || current.role !== 'MAID') return
    const next = Object.entries(entries).find(([, entry]) => belongsTo(entry, current))
    if (!next) return
    const [id, entry] = next

    try {
      const item = await api.updateResult(current.token, entry.taskId, entry.resultId, entry.patch)
      setStalled(false)
      await handlers.onSaved(entry.taskId, item)
      // Пока запрос шёл, пункт могли переключить ещё раз. Тогда новая отметка остаётся в очереди
      if (entries[id] === entry) without([id])
    } catch (error) {
      if (isStatus(error, 401)) {
        // Отметки дождутся повторного входа. Если сессию уже сменили, новую не трогаем
        if (session.get()?.token === current.token) session.clear()
        return
      }
      if (isTemporary(error)) {
        setStalled(true)
        retryTimer = setTimeout(() => void outbox.flush(), RETRY_MS)
        return
      }
      // Записи может уже не быть: её отправили вместе со сдачей номера
      if (entries[id] === entry) {
        without([id])
        handlers.onRejected(entry.taskId)
      }
    }
  }
}

export const outbox = {
  setHandlers(next: Handlers) {
    handlers = next
  },

  put(taskId: string, resultId: string, patch: ResultPatch) {
    const current = session.get()
    if (!current?.companyId) return
    const id = `${current.userId}:${resultId}`
    const merged = { ...entries[id]?.patch, ...patch }
    // Сервер стирает причину у выполненного пункта, повторяем это здесь
    if (merged.is_done) merged.skip_reason_id = null
    save({
      ...entries,
      [id]: { userId: current.userId, companyId: current.companyId, taskId, resultId, patch: merged },
    })
    void outbox.flush()
  },

  /** Отправляет очередь. Параллельно идёт не больше одного прохода, чтобы не перепутать порядок */
  flush(): Promise<void> {
    clearTimeout(retryTimer)
    running ??= run().finally(() => {
      running = null
    })
    return running
  },

  forTask(taskId: string): PendingResult[] {
    const current = session.get()
    if (!current) return []
    return Object.values(entries)
      .filter((entry) => entry.taskId === taskId && belongsTo(entry, current))
      .map((entry) => ({ result_id: entry.resultId, ...entry.patch }))
  },

  dropTask(taskId: string) {
    without(
      Object.entries(entries)
        .filter(([, entry]) => entry.taskId === taskId)
        .map(([id]) => id),
    )
  },

  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

/** Чек-лист с сервера, поверх которого наложены ещё не отправленные отметки */
export function applyPending(groups: ChecklistGroup[], pending: PendingResult[]) {
  const byId = new Map(
    pending.map(({ result_id, ...patch }) => [
      result_id,
      // Прежний текст относится к прежней причине
      patch.skip_reason_id === undefined ? patch : { ...patch, skip_reason: null },
    ]),
  )
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, ...(item.result_id ? byId.get(item.result_id) : undefined) })),
  }))
}

export const useOutbox = () => useSyncExternalStore(outbox.subscribe, () => snapshot)

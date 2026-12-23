import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '../api/api.ts'
import { queryClient } from '../api/queryClient.ts'
import type { ChecklistGroup, TaskCard, TaskStatus } from '../api/types.ts'
import { useActiveSession } from '../session/account.ts'
import { session, type Session } from '../session/session.ts'
import { applyPending, outbox, useOutbox } from './outbox.ts'

// Ключи включают пользователя и отель, поэтому после переключения старые уборки не мелькают
const scope = (current: Session | null) => [current?.userId, current?.companyId]
export const keys = {
  tasks: () => [...scope(session.get()), 'tasks'],
  task: (id: string) => [...scope(session.get()), 'task', id],
  skipReasons: () => [...scope(session.get()), 'skip-reasons'],
  checklist: (id: string) => [...scope(session.get()), 'checklist', id],
}

export function useTasks() {
  const { token } = useActiveSession()
  return useQuery({ queryKey: keys.tasks(), queryFn: () => api.myTasks(token), refetchInterval: 60_000 })
}

export function useTask(id: string) {
  const { token } = useActiveSession()
  return useQuery({ queryKey: keys.task(id), queryFn: () => api.task(token, id) })
}

/** Причины задаёт админ отеля. Чек-лист запрашивает их заранее, чтобы при сдаче они были и без связи */
export function useSkipReasons() {
  const { token } = useActiveSession()
  return useQuery({ queryKey: keys.skipReasons(), queryFn: () => api.skipReasons(token), gcTime: Infinity })
}

export function useChecklist(id: string) {
  const { token } = useActiveSession()
  const query = useQuery({ queryKey: keys.checklist(id), queryFn: () => api.checklist(token, id) })
  const { entries, stalled } = useOutbox()
  const { data } = query
  // entries в зависимостях: forTask читает ту же очередь
  const { groups, unsent } = useMemo(() => {
    const pending = outbox.forTask(id)
    return { groups: data && applyPending(data, pending), unsent: pending.length > 0 }
  }, [data, entries, id])
  return { ...query, groups, offline: stalled && unsent }
}

export const setTaskStatus = (id: string, status: TaskStatus) =>
  queryClient.setQueryData<TaskCard>(keys.task(id), (task) => task && { ...task, status })

export const refreshTask = (id: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.task(id) }),
    queryClient.invalidateQueries({ queryKey: keys.checklist(id) }),
  ])

outbox.setHandlers({
  async onSaved(taskId, item) {
    const queryKey = keys.checklist(taskId)
    if (!queryClient.getQueryData(queryKey)) return
    // Чтение, начатое до этой отметки, вернуло бы старое состояние
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<ChecklistGroup[]>(queryKey, (groups) =>
      groups?.map((group) => ({
        ...group,
        items: group.items.map((old) => (old.result_id === item.result_id ? item : old)),
      })),
    )
  },
  onRejected: (taskId) => void refreshTask(taskId),
})

addEventListener('online', () => void outbox.flush())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void outbox.flush()
})
session.subscribe(() => void outbox.flush())
void outbox.flush()

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { TaskStatus } from '../api/types.ts'
import { useActiveSession } from '../session/account.ts'
import { adminApi, type AdminApi } from './api.ts'
import { dayOf, mergeBoard } from './days.ts'

function useAdmin() {
  const { token, userId, companyId } = useActiveSession()
  // Ключ включает отель, поэтому после переключения чужие данные не мелькают
  return useMemo(() => ({ api: adminApi(token), scope: [userId, companyId, 'admin'] }), [token, userId, companyId])
}

function useAdminQuery<T>(
  key: string[], load: (api: AdminApi) => Promise<T>, options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  const { api, scope } = useAdmin()
  return useQuery({ queryKey: [...scope, ...key], queryFn: () => load(api), ...options })
}

/** После любого изменения (и после отказа: значит, данные на экране устарели) перечитывает всё, что открыто */
export function useAdminMutation<Result, Input = void>(
  run: (api: AdminApi, input: Input) => Promise<Result>,
  onSuccess?: (result: Result, input: Input) => unknown,
) {
  const { api, scope } = useAdmin()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Input) => run(api, input),
    onSuccess: (result, input) => void onSuccess?.(result, input),
    onSettled: () => void client.invalidateQueries({ queryKey: scope }),
  })
}

const LIVE = { refetchInterval: 30_000 }
const OPEN: TaskStatus[] = ['PENDING', 'IN_PROGRESS', 'REWORK', 'COMPLETED']

export function useBoard(day: string) {
  const isToday = day === dayOf(new Date())
  return useAdminQuery(['board', day, String(isToday)], async (api) => {
    const [ofDay, ...open] = await Promise.all([
      api.tasks({ date: day }),
      ...(isToday ? OPEN.map((status) => api.tasks({ status_filter: status })) : []),
    ])
    return mergeBoard(ofDay, open.flat(), day)
  }, LIVE)
}

export const useHotels = () => useAdminQuery(['hotels'], (api) => api.hotels())
export const useAdminTask = (id: string) => useAdminQuery(['task', id], (api) => api.task(id), LIVE)
export const useUnitTasks = (unit_id: string) => useAdminQuery(['unit-tasks', unit_id], (api) => api.tasks({ unit_id }))
export const useUnits = () => useAdminQuery(['units'], (api) => api.units(), LIVE)
export const useUnit = (id: string) => useAdminQuery(['unit', id], (api) => api.unit(id))
export const useChecklists = () => useAdminQuery(['checklists'], (api) => api.checklists())
export const useTemplate = (id: string | null) =>
  useAdminQuery(['checklist', id ?? ''], (api) => api.checklist(id!), { enabled: !!id })
export const useSkipReasons = () => useAdminQuery(['skip-reasons'], (api) => api.reasons())
export const useStaff = () => useAdminQuery(['staff'], (api) => api.staff())

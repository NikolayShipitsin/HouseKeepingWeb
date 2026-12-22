import { useQuery } from '@tanstack/react-query'
import { api } from '../api/api.ts'
import { queryClient } from '../api/queryClient.ts'
import type { Workplace } from '../api/types.ts'
import { outbox } from '../maid/outbox.ts'
import { lastPlace, session, useSession, type Session } from './session.ts'

/** Для экранов за проверкой входа: сессия там есть всегда */
export function useActiveSession(): Session {
  const current = useSession()
  if (!current) throw new Error('Экран открыт без сессии')
  return current
}

export function useMe() {
  const { token, userId } = useActiveSession()
  return useQuery({ queryKey: [userId, 'me'], queryFn: () => api.me(token), staleTime: Infinity })
}

export function useWorkplaces() {
  const { token, userId } = useActiveSession()
  return useQuery({
    queryKey: [userId, 'workplaces'],
    queryFn: () => api.workplaces(token),
    refetchInterval: 60_000,
  })
}

export const placeKey = (place: Pick<Workplace, 'company_id' | 'role'>) => `${place.company_id}:${place.role}`

export async function login(phone: string, password: string) {
  const { access_token } = await api.login(phone, password)
  session.set({ token: access_token, chosen: false })
}

export async function switchPlace(place: Workplace) {
  await flushBriefly()
  const current = session.get()
  if (!current) return
  const { access_token } = await api.switchWorkplace(current.token, place.company_id, place.role)
  lastPlace.set(placeKey(place))
  session.set({ token: access_token, chosen: true })
}

export async function logout() {
  await flushBriefly()
  session.clear()
}

/** Отправляем оставшиеся отметки, но не держим человека, если связи нет: они останутся в очереди */
const flushBriefly = () => Promise.race([outbox.flush(), new Promise<void>((resolve) => setTimeout(resolve, 3000))])

// Телефон может быть общим: следующий человек не должен увидеть чужие данные
session.subscribe(() => {
  if (!session.get()) queryClient.clear()
})

import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { session } from '../session/session.ts'
import { isStatus, isTemporary } from './client.ts'

// Токен живёт сутки. Когда он истёк, возвращаем на вход
const onError = (error: unknown) => {
  if (isStatus(error, 401)) session.clear()
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  // Неверный пароль при входе тоже 401, но сессии в этот момент ещё нет
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    // Без связи сразу показываем ошибку, а не бесконечную загрузку
    queries: {
      networkMode: 'always',
      refetchOnReconnect: true,
      retry: (count, error) => count < 2 && isTemporary(error),
    },
    mutations: { networkMode: 'always' },
  },
})

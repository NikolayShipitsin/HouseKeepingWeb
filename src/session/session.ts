import { useSyncExternalStore } from 'react'
import type { Role } from '../api/types.ts'

const KEY = 'hk.session'

interface Stored {
  token: string
  /** false сразу после входа: сервер сам подставляет первый отель, но выбрать место работы должен человек */
  chosen: boolean
}

export interface Session extends Stored {
  userId: string
  companyId: string | null
  role: Role | null
}

export function parseSession(raw: string | null): Session | null {
  if (!raw) return null
  try {
    const stored = JSON.parse(raw) as Stored
    const base64 = stored.token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(base64))
    return {
      token: stored.token,
      chosen: stored.chosen,
      userId: claims.sub,
      companyId: claims.company_id,
      role: claims.role,
    }
  } catch {
    return null
  }
}

let current = parseSession(localStorage.getItem(KEY))
const listeners = new Set<() => void>()

function update(raw: string | null) {
  current = parseSession(raw)
  for (const listener of listeners) listener()
}

// Вход, выход или смена отеля в другой вкладке
addEventListener('storage', (event) => {
  if (event.key === KEY || event.key === null) update(localStorage.getItem(KEY))
})

export const session = {
  get: () => current,
  set(stored: Stored) {
    const raw = JSON.stringify(stored)
    localStorage.setItem(KEY, raw)
    update(raw)
  },
  clear() {
    localStorage.removeItem(KEY)
    update(null)
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

export const useSession = () => useSyncExternalStore(session.subscribe, session.get)

const LAST_PLACE_KEY = 'hk.lastPlace'
export const lastPlace = {
  get: () => localStorage.getItem(LAST_PLACE_KEY),
  set: (key: string) => localStorage.setItem(LAST_PLACE_KEY, key),
}

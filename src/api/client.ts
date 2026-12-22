export class ApiError extends Error {
  /** 0 = сервер не ответил: нет связи или таймаут */
  readonly status: number
  readonly detail: unknown

  constructor(status: number, detail?: unknown) {
    super(`API ${status}`)
    this.status = status
    this.detail = detail
  }
}

const TIMEOUT_MS = 15_000

export async function request<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  let data: unknown
  try {
    const init: RequestInit = { method, headers, signal: AbortSignal.timeout(TIMEOUT_MS) }
    if (options.body !== undefined) init.body = JSON.stringify(options.body)
    response = await fetch(`/api/v1${path}`, init)
    const text = await response.text()
    data = text ? parseJson(text) : undefined
  } catch {
    throw new ApiError(0)
  }

  if (!response.ok) throw new ApiError(response.status, (data as { detail?: unknown } | undefined)?.detail)
  return data as T
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export const isStatus = (error: unknown, ...statuses: number[]) =>
  error instanceof ApiError && statuses.includes(error.status)

/** Временный сбой: тот же запрос стоит повторить позже */
export const isTemporary = (error: unknown) =>
  !(error instanceof ApiError) || error.status === 0 || error.status === 429 || error.status >= 500

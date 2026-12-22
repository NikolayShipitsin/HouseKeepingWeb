/**
 * Данные для локальной базы. Отель и первого админа через API создать нельзя, поэтому они пишутся в базу,
 * а всё остальное идёт через API, как это сделал бы настоящий админ.
 */
import pg from 'pg'

export const API = `${process.env.API_TARGET ?? 'http://localhost:8011'}/api/v1`
const DATABASE = 'postgres://postgres:postgres@localhost:9901/test_house_keeping'

export async function sql<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client(DATABASE)
  await client.connect()
  try {
    return (await client.query<T>(text, values)).rows
  } finally {
    await client.end()
  }
}

export async function call<T = unknown>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: { 'Content-Type': 'application/json' } }
  if (token) init.headers = { ...init.headers, Authorization: `Bearer ${token}` }
  if (body !== undefined) init.body = JSON.stringify(body)
  const response = await fetch(API + path, init)
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`)
  return (await response.json()) as T
}

export interface Person {
  phone: string
  password: string
  first_name: string
  last_name: string
}

export async function ensureUser(person: Person) {
  const [existing] = await sql('SELECT 1 FROM users WHERE phone = $1', [person.phone])
  if (!existing) await call('POST', '/auth/register', undefined, person)
}

/** Отель с админом. Возвращает токен админа именно в этом отеле */
export async function createHotel(id: string, name: string, admin: Person) {
  await sql('INSERT INTO companies (id, name) VALUES ($1, $2)', [id, name])
  await sql(
    `INSERT INTO company_users (user_id, company_id, role) SELECT id, $1, 'ADMIN' FROM users WHERE phone = $2`,
    [id, admin.phone],
  )
  const { access_token } = await call<{ access_token: string }>('POST', '/auth/admin/login', undefined, {
    phone: admin.phone, password: admin.password, company_id: id,
  })
  return access_token
}

export async function deleteHotels(ids: string[]) {
  // tasks.checklist_id стоит ON DELETE RESTRICT, поэтому уборки удаляются раньше отелей
  await sql('DELETE FROM tasks WHERE company_id = ANY($1::uuid[])', [ids])
  await sql('DELETE FROM companies WHERE id = ANY($1::uuid[])', [ids])
}

export const link = (admin: string, person: Person, role: 'MAID' | 'ADMIN' = 'MAID') =>
  call<{ company_user_id: string }>('POST', '/users/admin/staff/link', admin, { phone: person.phone, role })

type RoomType = 'BEDROOM' | 'LIVING' | 'KITCHEN' | 'BATHROOM' | 'HALLWAY' | 'BALCONY' | 'OTHER'

export async function createChecklist(admin: string, title: string, items: [RoomType | null, string][]) {
  const { id } = await call<{ id: string }>('POST', '/checklists/', admin, { title })
  for (const [room_type, text] of items) await call('POST', `/checklists/${id}/items`, admin, { room_type, text })
  return id
}

export async function createUnit(admin: string, unit: Record<string, string>, rooms: [RoomType, string][]) {
  const { id } = await call<{ id: string }>('POST', '/units/', admin, unit)
  await call('PUT', `/units/${id}/rooms`, admin, { rooms: rooms.map(([room_type, name]) => ({ room_type, name })) })
  return id
}

export const createTask = (admin: string, task: Record<string, string | null>) =>
  call<{ id: string }>('POST', '/tasks/admin/', admin, task)

export const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

import { request } from '../api/client.ts'
import type { ChecklistGroup, Role, TaskStatus } from '../api/types.ts'

export type RoomType = 'BEDROOM' | 'LIVING' | 'KITCHEN' | 'BATHROOM' | 'HALLWAY' | 'BALCONY' | 'OTHER'
export const roomTypes: RoomType[] = ['BEDROOM', 'LIVING', 'KITCHEN', 'BATHROOM', 'HALLWAY', 'BALCONY', 'OTHER']

/** CLEAN: горничная сдала уборку, админ её ещё не принял */
export type UnitStatus = 'DIRTY' | 'CLEANING' | 'CLEAN' | 'READY' | 'MAINTENANCE'

export interface Hotel {
  id: string
  name: string
  units_count: number
  staff_count: number
  tasks_today: number
}

export interface AdminTask {
  task_id: string
  unit_id: string
  unit_name: string
  unit_address: string | null
  checklist_title: string
  status: TaskStatus
  created_at: string
  maid_id: string | null
  maid_name: string | null
  due_at: string | null
  finished_at: string | null
  progress_done: number
  progress_total: number
  rework_count: number
}

export interface TaskReview extends AdminTask {
  admin_note: string | null
  started_at: string | null
  reviewed_at: string | null
  reviewer_name: string | null
  review_comment: string | null
  groups: ChecklistGroup[]
}

export interface TaskPatch {
  maid_id?: string | null
  due_at?: string | null
  admin_note?: string | null
}

export interface TaskInput extends TaskPatch {
  unit_id: string
  checklist_id: string
}

export interface UnitRow {
  id: string
  name: string
  address: string | null
  status: UnitStatus
  is_active: boolean
  layout: string | null
  default_checklist_id: string | null
  default_checklist_title: string | null
}

export interface UnitInput {
  name: string
  address: string | null
  layout: string | null
  access_info: string | null
  notes: string | null
}

export interface RoomInput {
  id?: string
  room_type: RoomType
  name: string
}

export type Room = RoomInput & { id: string }

export interface Unit extends UnitInput {
  id: string
  status: UnitStatus
  is_active: boolean
  rooms: Room[]
  checklists: { id: string; title: string; is_default: boolean }[]
}

export interface Checklist {
  id: string
  title: string
  is_active: boolean
  items_count: number
  units_count: number
}

export interface TemplateItem {
  id: string
  text: string
  room_type: RoomType | null
}

export interface ChecklistDetails extends Checklist {
  groups: { room_type: RoomType | null; items: TemplateItem[] }[]
}

export interface StaffMember {
  company_user_id: string
  user_id: string
  first_name: string | null
  last_name: string | null
  phone: string
  role: Role
}

export interface StaffLookup {
  found: boolean
  first_name: string | null
  last_name: string | null
  roles_here: Role[]
}

export interface SkipReason {
  id: string
  text: string
  is_active: boolean
}

export function adminApi(token: string) {
  const get = <T>(path: string) => request<T>('GET', path, { token })
  const send = <T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
    request<T>(method, path, { token, body })

  return {
    hotels: () => get<Hotel[]>('/companies/'),
    createHotel: (name: string) => send<Hotel>('POST', '/companies/', { name }),

    tasks: (filter: { date?: string; status_filter?: TaskStatus; unit_id?: string }) =>
      get<AdminTask[]>(`/tasks/admin/?${new URLSearchParams(filter)}`),
    task: (id: string) => get<TaskReview>(`/tasks/admin/${id}`),
    createTask: (input: TaskInput) => send<{ id: string }>('POST', '/tasks/admin/', input),
    updateTask: (id: string, patch: TaskPatch) => send<unknown>('PATCH', `/tasks/admin/${id}`, patch),
    approveTask: (id: string) => send<unknown>('POST', `/tasks/admin/${id}/approve`),
    returnTask: (id: string, comment: string, result_ids: string[]) =>
      send<unknown>('POST', `/tasks/admin/${id}/return`, { comment, result_ids }),
    cancelTask: (id: string) => send<unknown>('POST', `/tasks/admin/${id}/cancel`),

    units: () => get<UnitRow[]>('/units/?show_hidden=true'),
    unit: (id: string) => get<Unit>(`/units/${id}`),
    createUnit: (input: UnitInput) => send<{ id: string }>('POST', '/units/', input),
    updateUnit: (id: string, patch: Partial<UnitInput> & { status?: UnitStatus; is_active?: boolean }) =>
      send<unknown>('PATCH', `/units/${id}`, patch),
    saveRooms: (id: string, rooms: RoomInput[]) => send<Room[]>('PUT', `/units/${id}/rooms`, { rooms }),
    saveUnitChecklists: (id: string, checklist_ids: string[], default_id: string | null) =>
      send<unknown>('PUT', `/units/${id}/checklists`, { checklist_ids, default_id }),

    checklists: () => get<Checklist[]>('/checklists/?show_archived=true'),
    checklist: (id: string) => get<ChecklistDetails>(`/checklists/${id}`),
    createChecklist: (title: string) => send<Checklist>('POST', '/checklists/', { title }),
    updateChecklist: (id: string, patch: { title?: string; is_active?: boolean }) =>
      send<unknown>('PATCH', `/checklists/${id}`, patch),
    createItem: (id: string, item: { text: string; room_type: RoomType | null }) =>
      send<TemplateItem>('POST', `/checklists/${id}/items`, item),
    updateItem: (id: string, itemId: string, patch: { text: string }) =>
      send<unknown>('PATCH', `/checklists/${id}/items/${itemId}`, patch),
    deleteItem: (id: string, itemId: string) => send<unknown>('DELETE', `/checklists/${id}/items/${itemId}`),
    orderItems: (id: string, ids: string[]) => send<unknown>('PUT', `/checklists/${id}/items/order`, ids),

    reasons: () => get<SkipReason[]>('/skip-reasons/?show_archived=true'),
    createReason: (text: string) => send<SkipReason>('POST', '/skip-reasons/', { text }),
    updateReason: (id: string, patch: { text?: string; is_active?: boolean }) =>
      send<unknown>('PATCH', `/skip-reasons/${id}`, patch),
    orderReasons: (ids: string[]) => send<unknown>('PUT', '/skip-reasons/order', ids),

    staff: () => get<StaffMember[]>('/users/admin/staff'),
    findStaff: (phone: string) => send<StaffLookup>('POST', '/users/admin/staff/check', { phone }),
    linkStaff: (phone: string, role: Role) => send<StaffMember>('POST', '/users/admin/staff/link', { phone, role }),
    unlinkStaff: (id: string) => send<{ unassigned_tasks: number }>('DELETE', `/users/admin/staff/${id}`),
  }
}

export type AdminApi = ReturnType<typeof adminApi>

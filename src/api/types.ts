export type Role = 'MAID' | 'ADMIN'

export interface Workplace {
  company_id: string
  company_name: string
  role: Role
}

export interface Me {
  user_id: string
  phone: string
  first_name: string | null
  last_name: string | null
}

export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'REWORK' | 'COMPLETED' | 'APPROVED' | 'CANCELLED'

export interface TaskSummary {
  task_id: string
  unit_name: string
  unit_address: string | null
  checklist_title: string
  status: TaskStatus
  due_at: string | null
  progress_done: number
  progress_total: number
}

export interface TaskCard extends TaskSummary {
  unit_layout: string | null
  access_info: string | null
  admin_note: string | null
  /** Что переделать, если уборку возвращали */
  review_comment: string | null
}

export interface ChecklistItem {
  /** null, пока уборка не начата */
  result_id: string | null
  text: string
  require_photo: boolean
  is_done: boolean
  photo_url: string | null
  /** Текст причины, каким он был при выборе */
  skip_reason: string | null
  skip_reason_id: string | null
  /** Админ вернул этот пункт при последней проверке */
  needs_rework: boolean
}

export interface ChecklistGroup {
  room_name: string | null
  room_type: string | null
  items: ChecklistItem[]
}

export interface ResultPatch {
  is_done?: boolean
  skip_reason_id?: string | null
}

export interface SkipReason {
  id: string
  text: string
}

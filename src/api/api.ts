import { request } from './client.ts'
import type { ChecklistGroup, ChecklistItem, Company, Me, ResultPatch, SkipReason, TaskCard, TaskSummary } from './types.ts'

interface TokenResponse {
  access_token: string
}

export interface RegisterInput {
  first_name: string
  last_name: string
  phone: string
  password: string
  email?: string
}

export const api = {
  register: (input: RegisterInput) => request<unknown>('POST', '/auth/register', { body: input }),
  // Этот вход пускает любого пользователя, даже без отеля. Отель выбирается потом через switchCompany
  login: (phone: string, password: string) =>
    request<TokenResponse>('POST', '/auth/maid/login', { body: { phone, password } }),
  me: (token: string) => request<Me>('GET', '/auth/me', { token }),
  myCompanies: (token: string) => request<Company[]>('GET', '/auth/maid/my-companies', { token }),
  switchCompany: (token: string, company_id: string) =>
    request<TokenResponse>('POST', '/auth/maid/switch-company', { token, body: { company_id } }),

  myTasks: (token: string) => request<TaskSummary[]>('GET', '/tasks/mobile/my?include_today_done=true', { token }),
  task: (token: string, taskId: string) => request<TaskCard>('GET', `/tasks/mobile/${taskId}`, { token }),
  checklist: (token: string, taskId: string) =>
    request<ChecklistGroup[]>('GET', `/tasks/mobile/${taskId}/checklist`, { token }),
  skipReasons: (token: string) => request<SkipReason[]>('GET', '/skip-reasons/mobile', { token }),
  start: (token: string, taskId: string) => request<unknown>('POST', `/tasks/mobile/${taskId}/start`, { token }),
  updateResult: (token: string, taskId: string, resultId: string, patch: ResultPatch) =>
    request<ChecklistItem>('PATCH', `/tasks/mobile/${taskId}/results/${resultId}`, { token, body: patch }),
  complete: (token: string, taskId: string, results: ({ result_id: string } & ResultPatch)[]) =>
    request<unknown>('POST', `/tasks/mobile/${taskId}/complete`, { token, body: { results } }),
}

import { beforeEach, expect, test, vi } from 'vitest'
import { api } from '../api/api.ts'
import { ApiError } from '../api/client.ts'
import type { ChecklistItem } from '../api/types.ts'
import { session } from '../session/session.ts'
import { applyPending, outbox } from './outbox.ts'

const token = (companyId: string, exp = 4_000_000_000) =>
  `x.${btoa(JSON.stringify({ sub: 'user', company_id: companyId, role: 'MAID', exp }))}.x`

const item: ChecklistItem = {
  result_id: 'r1', text: 'Помыть пол', require_photo: false, is_done: false, photo_url: null, skip_reason: null,
  skip_reason_id: null,
  needs_rework: false,
}

const send = vi.spyOn(api, 'updateResult')
const onSaved = vi.fn()
const onRejected = vi.fn()

beforeEach(async () => {
  await outbox.flush()
  outbox.dropTask('t1')
  vi.resetAllMocks()
  outbox.setHandlers({ onSaved, onRejected })
  session.set({ token: token('hotel-1'), chosen: true })
})

test('сохранённая отметка уходит из очереди', async () => {
  send.mockResolvedValue({ ...item, is_done: true })
  outbox.put('t1', 'r1', { is_done: true })
  expect(outbox.forTask('t1')).toHaveLength(1)
  await outbox.flush()
  expect(outbox.forTask('t1')).toEqual([])
  expect(onSaved).toHaveBeenCalledOnce()
})

test('без связи отметка остаётся и уходит со следующей попытки', async () => {
  send.mockRejectedValueOnce(new ApiError(0))
  outbox.put('t1', 'r1', { is_done: true })
  await outbox.flush()
  expect(outbox.forTask('t1')).toEqual([{ result_id: 'r1', is_done: true, skip_reason_id: null }])
  expect(localStorage.getItem('hk.outbox')).toContain('r1')

  send.mockResolvedValue({ ...item, is_done: true })
  await outbox.flush()
  expect(outbox.forTask('t1')).toEqual([])
})

test('переключение во время отправки не теряется', async () => {
  let finishFirst!: (value: ChecklistItem) => void
  send.mockReturnValueOnce(new Promise((resolve) => { finishFirst = resolve }))
  send.mockResolvedValue(item)
  outbox.put('t1', 'r1', { is_done: true })
  outbox.put('t1', 'r1', { is_done: false })
  finishFirst({ ...item, is_done: true })
  await outbox.flush()
  expect(send.mock.calls.map((call) => call[3].is_done)).toEqual([true, false])
  expect(outbox.forTask('t1')).toEqual([])
})

test('отметки другого отеля ждут возвращения в него', async () => {
  send.mockRejectedValueOnce(new ApiError(0))
  outbox.put('t1', 'r1', { is_done: true })
  await outbox.flush()
  send.mockClear()

  session.set({ token: token('hotel-2'), chosen: true })
  await outbox.flush()
  expect(send).not.toHaveBeenCalled()

  send.mockResolvedValue(item)
  session.set({ token: token('hotel-1'), chosen: true })
  await outbox.flush()
  expect(send).toHaveBeenCalledOnce()
})

test('истёкшая сессия не стирает отметки', async () => {
  send.mockRejectedValueOnce(new ApiError(401))
  outbox.put('t1', 'r1', { is_done: true })
  await outbox.flush()
  expect(session.get()).toBeNull()
  session.set({ token: token('hotel-1'), chosen: true })
  expect(outbox.forTask('t1')).toHaveLength(1)
})

test('окончательный отказ убирает отметку и сообщает об этом', async () => {
  send.mockRejectedValueOnce(new ApiError(409))
  outbox.put('t1', 'r1', { is_done: true })
  await outbox.flush()
  expect(outbox.forTask('t1')).toEqual([])
  expect(onRejected).toHaveBeenCalledWith('t1')
})

test('applyPending накладывает отметки на чек-лист', () => {
  const groups = [{ room_name: null, room_type: null, items: [item, { ...item, result_id: 'r2' }] }]
  const [group] = applyPending(groups, [{ result_id: 'r2', is_done: true }])
  expect(group!.items.map((entry) => entry.is_done)).toEqual([false, true])
})

test('новая причина не показывается с текстом прежней', () => {
  const old = { ...item, skip_reason_id: 'old', skip_reason: 'Сломано' }
  const [group] = applyPending([{ room_name: null, room_type: null, items: [old] }], [{ result_id: 'r1', skip_reason_id: 'new' }])
  expect(group!.items[0]).toMatchObject({ skip_reason_id: 'new', skip_reason: null })
})

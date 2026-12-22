import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client.ts'
import type { AdminTask } from './api.ts'
import { dayOf, defaultDue, fromLocalInput, isDay, mergeBoard, shiftDay, toLocalInput } from './days.ts'
import { move, newRoomName, roomsValid } from './rooms.ts'
import { clean, isSame, saveTemplate, type DraftItem, type Template } from './template.ts'

const task = (task_id: string, due: string | null, status = 'PENDING') =>
  ({ task_id, status, due_at: due && new Date(due).toISOString(), created_at: new Date('2026-12-20T10:00').toISOString() }) as AdminTask

describe('дни', () => {
  it('переходит через границу месяца и года', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
    expect(isDay('2026-13-45')).toBe(false)
    expect(isDay(null)).toBe(false)
  })

  it('добавляет хвосты прошлых дней, но не будущие уборки и не дубли', () => {
    const today = [task('b', '2026-12-22T15:00'), task('x', '2026-12-22T10:00', 'CANCELLED'), task('a', '2026-12-22T12:00')]
    const open = [task('a', '2026-12-22T12:00'), task('old', '2026-12-21T12:00'), task('old', '2026-12-21T12:00'),
      task('future', '2026-12-23T12:00'), task('no-due', null)]
    expect(mergeBoard(today, open, '2026-12-22').map((item) => item.task_id)).toEqual(['old', 'a', 'b', 'no-due'])
  })

  it('предлагает срок, который ещё не прошёл', () => {
    expect(defaultDue('2026-12-22', new Date('2026-12-22T09:10'))).toBe('2026-12-22T14:00')
    expect(defaultDue('2026-12-22', new Date('2026-12-22T15:40'))).toBe('2026-12-22T18:00')
    expect(toLocalInput(fromLocalInput('2026-12-22T14:00'))).toBe('2026-12-22T14:00')
    expect(fromLocalInput('')).toBeNull()
    expect(dayOf(new Date('2026-01-05T00:30'))).toBe('2026-01-05')
  })
})

describe('комнаты', () => {
  it('даёт новой комнате свободное имя', () => {
    const rooms = [{ room_type: 'BEDROOM' as const, name: 'спальня ' }, { room_type: 'BEDROOM' as const, name: 'Спальня 2' }]
    expect(newRoomName(rooms, 'Спальня')).toBe('Спальня 3')
    expect(newRoomName(rooms, 'Кухня')).toBe('Кухня')
    expect(roomsValid(rooms)).toBe(true)
    expect(roomsValid([...rooms, { room_type: 'OTHER', name: 'СПАЛЬНЯ' }])).toBe(false)
    expect(roomsValid([{ room_type: 'OTHER', name: ' ' }])).toBe(false)
  })
  it('переставляет соседей', () => expect(move(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']))
})

describe('сохранение чек-листа', () => {
  const item = (id: string, text = id): DraftItem => ({ key: id, id, text, room_type: null })
  const fresh = (key: string): DraftItem => ({ key, text: key, room_type: null })
  const base: Template = { title: 'Выезд', items: [item('a'), item('b'), item('c')] }
  const fakeApi = () => {
    let next = 0
    return {
      updateChecklist: vi.fn(async () => {}),
      createItem: vi.fn(async (_: string, input: { text: string }) => ({ id: `s${(next += 1)}`, ...input, room_type: null })),
      updateItem: vi.fn(async () => {}),
      deleteItem: vi.fn(async (): Promise<unknown> => undefined),
      orderItems: vi.fn(async () => {}),
    }
  }

  it('отправляет только разницу', async () => {
    const api = fakeApi()
    const draft = { title: 'Выезд', items: [item('c'), fresh('new'), item('a', 'A!')] }
    const saved = await saveTemplate(api, 'id', base, draft, () => {})
    expect(api.updateChecklist).not.toHaveBeenCalled()
    expect(api.deleteItem.mock.calls).toEqual([['id', 'b']])
    expect(api.updateItem.mock.calls).toEqual([['id', 'a', { text: 'A!' }]])
    expect(api.orderItems.mock.calls).toEqual([['id', ['c', 's1', 'a']]])
    expect(saved.items.map(({ id }) => id)).toEqual(['c', 's1', 'a'])
  })

  it('без изменений ничего не шлёт', async () => {
    const api = fakeApi()
    await saveTemplate(api, 'id', base, base, () => {})
    for (const method of Object.values(api)) expect(method).not.toHaveBeenCalled()
  })

  it('после обрыва повтор не создаёт пункты дважды', async () => {
    const api = fakeApi()
    api.deleteItem.mockRejectedValueOnce(new ApiError(404))
    api.updateItem.mockRejectedValueOnce(new ApiError(0))
    let state = { saved: base, draft: { title: 'Новое', items: [fresh('new'), item('a', 'A!'), item('b')] } as Template }
    const save = () => saveTemplate(api, 'id', state.saved, state.draft, (saved, draft) => (state = { saved, draft }))
    await expect(save()).rejects.toThrow()
    const result = await save()
    expect(api.createItem).toHaveBeenCalledTimes(1)
    expect(api.updateChecklist).toHaveBeenCalledTimes(1)
    expect(api.deleteItem).toHaveBeenCalledTimes(1)
    expect(result.items.map(({ id }) => id)).toEqual(['s1', 'a', 'b'])
    expect(isSame(state.saved, state.draft)).toBe(true)
  })

  it('убирает пустые новые пункты, но не стёртые старые', () => {
    const cleaned = clean({ title: ' x ', items: [{ ...fresh(''), key: 'n' }, item('a', '  ')] })
    expect(cleaned).toEqual({ title: 'x', items: [item('a', '')] })
  })
})

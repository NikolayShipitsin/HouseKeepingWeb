import { isStatus } from '../api/client.ts'
import { roomTypes, type AdminApi, type ChecklistDetails, type RoomType } from './api.ts'

export interface DraftItem {
  /** Для React: у нового пункта ещё нет id */
  key: string
  id?: string
  text: string
  room_type: RoomType | null
}

export interface Template {
  title: string
  items: DraftItem[]
}

/** Общие пункты первыми, как у горничной */
export const groupOrder: (RoomType | null)[] = [null, ...roomTypes]

export const toTemplate = (details: ChecklistDetails): Template => ({
  title: details.title,
  items: groupOrder.flatMap((type) =>
    details.groups.filter((group) => group.room_type === type).flatMap((group) =>
      group.items.map(({ id, text, room_type }) => ({ key: id, id, text, room_type })))),
})

/** Порядок по комнатам, без лишних пробелов и без новых пунктов, которые так и не заполнили */
export function clean({ title, items }: Template): Template {
  const filled = items.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.id || item.text)
  return { title: title.trim(), items: groupOrder.flatMap((type) => filled.filter((item) => item.room_type === type)) }
}

export const isValid = ({ title, items }: Template) => !!title && items.every((item) => item.text)

const ids = (template: Template) => template.items.map((item) => item.id)
export const isSame = (one: Template, two: Template) =>
  one.title === two.title
  && JSON.stringify(one.items.map(({ id, text }) => [id, text])) === JSON.stringify(two.items.map(({ id, text }) => [id, text]))

type ItemsApi = Pick<AdminApi, 'updateChecklist' | 'createItem' | 'updateItem' | 'deleteItem' | 'orderItems'>

/**
 * Общего сохранения у API нет, поэтому отправляем разницу по одному изменению.
 * onStep получает то, что уже лежит на сервере, и черновик с новыми id: если связь оборвётся посередине,
 * повтор продолжит с этого места и ничего не создаст дважды.
 */
export async function saveTemplate(
  api: ItemsApi, checklistId: string, base: Template, draft: Template,
  onStep: (saved: Template, draft: Template) => void,
): Promise<Template> {
  let saved = base
  let target = draft
  const step = (nextSaved: Template, nextTarget = target) => {
    saved = nextSaved
    target = nextTarget
    onStep(saved, target)
  }

  if (target.title !== saved.title) {
    await api.updateChecklist(checklistId, { title: target.title })
    step({ ...saved, title: target.title })
  }
  const kept = new Set(ids(target))
  for (const item of base.items.filter((old) => !kept.has(old.id))) {
    await api.deleteItem(checklistId, item.id!).catch((error: unknown) => {
      if (!isStatus(error, 404)) throw error // уже удалили в другой вкладке
    })
    step({ ...saved, items: saved.items.filter((old) => old.id !== item.id) })
  }
  for (const item of draft.items) {
    if (!item.id) {
      const { id } = await api.createItem(checklistId, { text: item.text, room_type: item.room_type })
      const created = { ...item, id }
      step(
        { ...saved, items: [...saved.items, created] },
        { ...target, items: target.items.map((old) => (old.key === item.key ? created : old)) },
      )
    } else if (saved.items.some((old) => old.id === item.id && old.text !== item.text)) {
      await api.updateItem(checklistId, item.id, { text: item.text })
      step({ ...saved, items: saved.items.map((old) => (old.id === item.id ? item : old)) })
    }
  }
  if (JSON.stringify(ids(saved)) !== JSON.stringify(ids(target))) {
    await api.orderItems(checklistId, ids(target) as string[])
    step(target)
  }
  return target
}

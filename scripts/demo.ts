import { call, createTask, inHours, type Person } from './hotel.ts'

const password = 'demo123'
export const maid: Person = { phone: '+995500000001', password, first_name: 'Мия', last_name: 'Беридзе' }
export const admin: Person = { phone: '+995500000002', password, first_name: 'Нана', last_name: 'Админова' }

const hotelId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
export const hotels = { test: hotelId(1), sea: hotelId(2), old: hotelId(3) }

const plan = [
  { hotel: hotels.test, unit: 'Студия 12', checklist: 'Выезд гостя', hours: 3, note: 'Гость просил дополнительные полотенца' },
  { hotel: hotels.test, unit: 'Апартаменты 5', checklist: 'Выезд гостя', hours: 6, note: null },
  { hotel: hotels.sea, unit: 'Номер 301', checklist: 'Ежедневная', hours: null, note: null },
]

/** Новая уборка в каждых демо-апартаментах, где сейчас нет незаконченной. Ничего не удаляет и не меняет */
export async function addCleanings() {
  for (const { hotel, unit, checklist, hours, note } of plan) {
    const { access_token: token } = await call<{ access_token: string }>('POST', '/auth/admin/login', undefined, {
      phone: admin.phone, password, company_id: hotel,
    })
    const units = await call<{ id: string; name: string }[]>('GET', '/units/', token)
    const checklists = await call<{ id: string; title: string }[]>('GET', '/checklists/', token)
    const staff = await call<{ company_user_id: string; phone: string }[]>('GET', '/users/admin/staff?role=MAID', token)
    const unit_id = units.find(({ name }) => name === unit)?.id
    const checklist_id = checklists.find(({ title }) => title === checklist)?.id
    const maid_id = staff.find(({ phone }) => phone === maid.phone)?.company_user_id
    if (!unit_id || !checklist_id || !maid_id) {
      console.log(`${unit}: пропускаю, в отеле нет этих апартаментов, чек-листа «${checklist}» или горничной ${maid.phone}`)
      continue
    }
    const tasks = await call<{ status: string }[]>('GET', `/tasks/admin/?unit_id=${unit_id}`, token)
    if (tasks.some(({ status }) => ['PENDING', 'IN_PROGRESS', 'REWORK'].includes(status))) {
      console.log(`${unit}: уже есть незаконченная уборка`)
      continue
    }
    await createTask(token, { unit_id, checklist_id, maid_id, due_at: hours === null ? null : inHours(hours), admin_note: note })
    console.log(`${unit}: новая уборка`)
  }
}

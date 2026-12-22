/** Демо-данные: npm run seed. Повторный запуск пересоздаёт только три демо-отеля ниже */
import { createChecklist, createHotel, createTask, createUnit, deleteHotels, ensureUser, inHours, link } from './hotel.ts'

const password = 'demo123'
const maid = { phone: '+995500000001', password, first_name: 'Мия', last_name: 'Беридзе' }
const admin = { phone: '+995500000002', password, first_name: 'Нана', last_name: 'Админова' }
const [test, sea, old] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`) as [string, string, string]

await deleteHotels([test, sea, old])
await ensureUser(maid)
await ensureUser(admin)

const testAdmin = await createHotel(test, 'Test Hotel', admin)
const { company_user_id: maid_id } = await link(testAdmin, maid)
const checkout = await createChecklist(testAdmin, 'Выезд гостя', [
  ['BEDROOM', 'Сменить постельное бельё'], ['BEDROOM', 'Протереть пыль'], ['BEDROOM', 'Пропылесосить пол'],
  ['LIVING', 'Протереть пыль'], ['LIVING', 'Помыть пол'],
  ['KITCHEN', 'Помыть посуду'], ['KITCHEN', 'Протереть плиту и столешницу'], ['KITCHEN', 'Проверить холодильник'],
  ['BATHROOM', 'Помыть ванну и раковину'], ['BATHROOM', 'Помыть унитаз'], ['BATHROOM', 'Чистые полотенца'],
  ['BATHROOM', 'Пополнить мыло и бумагу'],
  ['BALCONY', 'Подмести балкон'],
  [null, 'Вынести мусор'], [null, 'Проветрить'],
])
const flat = await createUnit(
  testAdmin,
  { name: 'Апартаменты 5', address: 'ул. Руставели 1, кв. 14', layout: '2BR', access_info: 'Домофон 14, ключ у консьержа' },
  [['BEDROOM', 'Спальня 1'], ['BEDROOM', 'Спальня 2'], ['LIVING', 'Гостиная'], ['KITCHEN', 'Кухня'], ['BATHROOM', 'Санузел']],
)
const studio = await createUnit(
  testAdmin,
  {
    name: 'Студия 12', address: 'ул. Чавчавадзе 8, кв. 3', layout: 'STUDIO',
    access_info: 'Код подъезда 4821, ключ в сейфе у двери, код 0912',
  },
  [['LIVING', 'Комната'], ['KITCHEN', 'Мини-кухня'], ['BATHROOM', 'Санузел'], ['BALCONY', 'Балкон']],
)
const task = { maid_id, checklist_id: checkout }
await createTask(testAdmin, { ...task, unit_id: studio, due_at: inHours(3), admin_note: 'Гость просил дополнительные полотенца' })
await createTask(testAdmin, { ...task, unit_id: flat, due_at: inHours(6) })

const seaAdmin = await createHotel(sea, 'Sea View Apartments', admin)
const seaMaid = await link(seaAdmin, maid)
const quick = await createChecklist(seaAdmin, 'Ежедневная', [['BEDROOM', 'Заправить кровать'], ['BATHROOM', 'Заменить полотенца']])
const room = await createUnit(seaAdmin, { name: 'Номер 301', address: 'Батуми, ул. Гогебашвили 10' }, [
  ['BEDROOM', 'Спальня'], ['BATHROOM', 'Санузел'],
])
await createTask(seaAdmin, { maid_id: seaMaid.company_user_id, checklist_id: quick, unit_id: room })

const oldAdmin = await createHotel(old, 'Old Town Studios', admin)
await link(oldAdmin, maid, 'ADMIN')

console.log(`Горничная: ${maid.phone}\nАдмин:     ${admin.phone}\nПароль:    ${password}`)

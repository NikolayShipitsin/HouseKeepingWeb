/** Демо-данные: npm run seed. Повторный запуск пересоздаёт только три демо-отеля ниже */
import { addCleanings, admin, hotels, maid } from './demo.ts'
import { createChecklist, createHotel, createUnit, deleteHotels, ensureUser, link } from './hotel.ts'

const { test, sea, old } = hotels

await deleteHotels([test, sea, old])
await ensureUser(maid)
await ensureUser(admin)

const testAdmin = await createHotel(test, 'Test Hotel', admin)
await link(testAdmin, maid)
await createChecklist(testAdmin, 'Выезд гостя', [
  ['BEDROOM', 'Сменить постельное бельё'], ['BEDROOM', 'Протереть пыль'], ['BEDROOM', 'Пропылесосить пол'],
  ['LIVING', 'Протереть пыль'], ['LIVING', 'Помыть пол'],
  ['KITCHEN', 'Помыть посуду'], ['KITCHEN', 'Протереть плиту и столешницу'], ['KITCHEN', 'Проверить холодильник'],
  ['BATHROOM', 'Помыть ванну и раковину'], ['BATHROOM', 'Помыть унитаз'], ['BATHROOM', 'Чистые полотенца'],
  ['BATHROOM', 'Пополнить мыло и бумагу'],
  ['BALCONY', 'Подмести балкон'],
  [null, 'Вынести мусор'], [null, 'Проветрить'],
])
await createUnit(
  testAdmin,
  { name: 'Апартаменты 5', address: 'ул. Руставели 1, кв. 14', layout: '2BR', access_info: 'Домофон 14, ключ у консьержа' },
  [['BEDROOM', 'Спальня 1'], ['BEDROOM', 'Спальня 2'], ['LIVING', 'Гостиная'], ['KITCHEN', 'Кухня'], ['BATHROOM', 'Санузел']],
)
await createUnit(
  testAdmin,
  {
    name: 'Студия 12', address: 'ул. Чавчавадзе 8, кв. 3', layout: 'STUDIO',
    access_info: 'Код подъезда 4821, ключ в сейфе у двери, код 0912',
  },
  [['LIVING', 'Комната'], ['KITCHEN', 'Мини-кухня'], ['BATHROOM', 'Санузел'], ['BALCONY', 'Балкон']],
)

const seaAdmin = await createHotel(sea, 'Sea View Apartments', admin)
await link(seaAdmin, maid)
await createChecklist(seaAdmin, 'Ежедневная', [['BEDROOM', 'Заправить кровать'], ['BATHROOM', 'Заменить полотенца']])
await createUnit(seaAdmin, { name: 'Номер 301', address: 'Батуми, ул. Гогебашвили 10' }, [
  ['BEDROOM', 'Спальня'], ['BATHROOM', 'Санузел'],
])

const oldAdmin = await createHotel(old, 'Old Town Studios', admin)
await link(oldAdmin, maid, 'ADMIN')

await addCleanings()

console.log(`Горничная: ${maid.phone}\nАдмин:     ${admin.phone}\nПароль:    ${maid.password}`)

import { randomInt, randomUUID } from 'node:crypto'
import { test as base, expect, type Page } from '@playwright/test'
import {
  createChecklist, createHotel, createTask, createUnit, deleteHotels, ensureUser, inHours, link, sql, type Person,
} from '../scripts/hotel.ts'

const person = (first_name: string): Person => ({
  phone: `+99559${String(randomInt(1e7)).padStart(7, '0')}`, password: 'secret123', first_name, last_name: 'Тестовая',
})

/** Свой отель и свои люди у каждого теста. После теста удаляется только это */
class World {
  hotels: string[] = []
  people: Person[] = []

  async person(name: string, register = true) {
    const created = person(name)
    this.people.push(created)
    if (register) await ensureUser(created)
    return created
  }

  async hotel(name: string) {
    const id = randomUUID()
    this.hotels.push(id)
    return createHotel(id, name, await this.person('Нана'))
  }

  async cleaning(admin: string, maid: Person, unit: string, due: number) {
    const { company_user_id } = await link(admin, maid)
    const checklist = await createChecklist(admin, 'Выезд гостя', [
      ['BEDROOM', 'Сменить бельё'], ['BEDROOM', 'Протереть пыль'], ['BATHROOM', 'Помыть ванну'], ['BATHROOM', 'Пополнить мыло'],
    ])
    const unit_id = await createUnit(
      admin, { name: unit, address: 'ул. Руставели 1', layout: 'STUDIO', access_info: 'Код 4821' },
      [['BEDROOM', 'Спальня'], ['BATHROOM', 'Санузел']],
    )
    const { id } = await createTask(admin, {
      unit_id, checklist_id: checklist, maid_id: company_user_id, due_at: inHours(due), admin_note: 'Нужны полотенца',
    })
    return id
  }

  async cleanup() {
    await deleteHotels(this.hotels)
    await sql('DELETE FROM users WHERE phone = ANY($1::text[])', [this.people.map(({ phone }) => phone)])
  }
}

export const test = base.extend<{ world: World }>({
  // eslint-disable-next-line no-empty-pattern
  world: async ({}, use) => {
    const world = new World()
    await use(world)
    await world.cleanup()
  },
})

export async function login(page: Page, { phone, password }: Person) {
  await page.goto('/')
  await page.getByLabel('Номер телефона').fill(phone)
  await page.getByLabel('Пароль').fill(password)
  await page.getByRole('button', { name: 'Войти' }).click()
}

export { expect }

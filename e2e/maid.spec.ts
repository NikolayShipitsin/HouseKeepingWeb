import { call, link, sql } from '../scripts/hotel.ts'
import { expect, login, test } from './fixture.ts'

test('регистрация, ожидание отеля и автоматический вход в него', async ({ page, world }) => {
  const admin = await world.hotel('Отель Один')
  const maid = await world.person('Мия', false)

  await page.goto('/')
  await page.getByRole('link', { name: 'Зарегистрироваться' }).click()
  await page.getByRole('button', { name: 'Создать аккаунт' }).click()
  await expect(page.getByText('Укажите имя и фамилию')).toHaveCount(2)

  await page.getByLabel('Имя').fill(maid.first_name)
  await page.getByLabel('Фамилия').fill(maid.last_name)
  await page.getByLabel('Номер телефона').fill(maid.phone.replace('+995', ''))
  await page.getByLabel('Пароль').fill(maid.password)
  await page.getByRole('button', { name: 'Создать аккаунт' }).click()

  await expect(page.getByRole('heading', { name: 'Вы пока не привязаны к отелю' })).toBeVisible()
  await expect(page.getByText(/^\+995 \d{3} \d\d \d\d \d\d$/)).toBeVisible()

  await link(admin, maid)
  await page.getByRole('button', { name: 'Обновить' }).click()
  await expect(page.getByText('Сейчас уборок нет')).toBeVisible()
  await expect(page.getByText('Отель Один')).toBeVisible()
})

test('неверный пароль', async ({ page, world }) => {
  const maid = await world.person('Мия')
  await login(page, { ...maid, password: 'wrong-password' })
  await expect(page.getByRole('alert')).toHaveText('Неверный номер или пароль')
})

test('уборка от начала до сдачи, с обрывом связи и доработкой', async ({ page, context, world }) => {
  const admin = await world.hotel('Отель Один')
  const maid = await world.person('Мия')
  const taskId = await world.cleaning(admin, maid, 'Студия 12', 2)
  await world.cleaning(admin, maid, 'Номер 301', 5)
  const ownReasons = ['Нет расходников', 'Гость ещё в номере', 'Сломано', 'Не хватило времени', 'Не требуется', 'Ключ не подошёл']
  await call('POST', '/skip-reasons/', admin, { text: 'Ключ не подошёл' })
  const saved = async () =>
    (await sql<{ n: number }>('SELECT count(*)::int AS n FROM task_results WHERE task_id = $1 AND is_done', [taskId]))[0]!.n

  await login(page, maid)
  await page.getByRole('link', { name: /Студия 12/ }).click()
  await expect(page.getByText('Код 4821')).toBeVisible()
  await expect(page.getByText('Нужны полотенца')).toBeVisible()
  await page.getByRole('button', { name: 'Я на месте, начать уборку' }).click()

  await page.getByRole('checkbox', { name: 'Сменить бельё' }).click()
  await expect.poll(saved).toBe(1)

  // Связь пропала: отметка держится на телефоне, переживает перезагрузку и уходит сама
  await context.setOffline(true)
  await page.getByRole('checkbox', { name: 'Протереть пыль' }).click()
  await expect(page.getByText('Нет связи. Отметки сохранены')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Протереть пыль' })).toBeChecked()
  expect(await saved()).toBe(1)
  await page.reload()
  await expect(page.getByText('Нет связи с сервером')).toBeVisible()
  await context.setOffline(false)
  await expect.poll(saved).toBe(2)
  await page.reload()

  // Открывается первая незаконченная комната
  await expect(page.getByRole('heading', { name: 'Санузел' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Помыть ванну' }).click()
  await page.getByRole('link', { name: 'Завершить уборку' }).click()

  await expect(page.getByText('3 из 4')).toBeVisible()
  await page.getByRole('button', { name: 'Сдать номер' }).click()
  const reason = page.getByLabel('Почему не сделано?')
  await expect(reason).toHaveAttribute('aria-invalid', 'true')
  // Список задаёт админ этого отеля
  await expect(reason.getByRole('option')).toHaveText(['Выберите причину', ...ownReasons])
  await reason.selectOption('Нет расходников')
  await expect(reason).toHaveAttribute('aria-invalid', 'false')
  // Выбор сохраняется сразу, до сдачи номера
  const savedReason = async () =>
    (await sql('SELECT skip_reason FROM task_results WHERE task_id = $1 AND NOT is_done AND skip_reason_id IS NOT NULL', [taskId]))[0]?.skip_reason
  await expect.poll(savedReason).toBe('Нет расходников')
  await page.getByRole('button', { name: 'Сдать номер' }).click()
  await expect(page.getByRole('heading', { name: 'Номер сдан' })).toBeVisible()
  await expect(page.getByText(/Следующая уборка: Номер 301/)).toBeVisible()

  await page.getByRole('link', { name: 'Все уборки' }).click()
  await expect(page.getByText('Ждёт проверки')).toBeVisible()

  // Админ возвращает один пункт
  const review = await call<{ groups: { items: { result_id: string; text: string }[] }[] }>('GET', `/tasks/admin/${taskId}`, admin)
  const bath = review.groups.flatMap((group) => group.items).find((item) => item.text === 'Помыть ванну')!
  await call('POST', `/tasks/admin/${taskId}/return`, admin, { comment: 'На ванне разводы', result_ids: [bath.result_id] })

  await page.getByRole('button', { name: /Обновлено/ }).click()
  await expect(page.getByText('Вернули на доработку')).toBeVisible()
  await page.getByRole('link', { name: /Студия 12/ }).click()
  await expect(page.getByText('На ванне разводы')).toBeVisible()
  await expect(page.getByText('Санузел · Помыть ванну')).toBeVisible()
  await page.getByRole('button', { name: 'Начать доработку' }).click()
  await page.getByRole('checkbox', { name: /Помыть ванну.*Переделать/ }).click()
  await page.getByRole('link', { name: 'Завершить уборку' }).click()
  // Причина с прошлого раза сохранилась
  await expect(reason.locator('option:checked')).toHaveText('Нет расходников')
  await reason.selectOption('Ключ не подошёл')
  await page.getByRole('button', { name: 'Сдать номер' }).click()
  await expect(page.getByRole('heading', { name: 'Номер сдан' })).toBeVisible()
})

test('разные отели, роли и языки в одном аккаунте', async ({ page, world }) => {
  const [first, second, third] = [await world.hotel('Отель Один'), await world.hotel('Отель Два'), await world.hotel('Отель Три')]
  const maid = await world.person('Мия')
  await world.cleaning(first, maid, 'Студия 12', 2)
  await world.cleaning(second, maid, 'Номер 301', 2)
  await link(third, maid, 'ADMIN')

  await login(page, maid)
  await page.getByText('Отель Один').click()
  await page.getByRole('button', { name: 'Перейти к уборкам' }).click()
  await expect(page.getByText('Студия 12')).toBeVisible()
  await expect(page.getByText('ещё 2 места работы')).toBeVisible()

  // Список раскрывается поверх уборок, а не уводит на другой экран
  const list = page.getByRole('group', { name: 'Один аккаунт, разные отели и роли' })
  await page.getByRole('button', { name: /Отель Один/ }).click()
  await expect(list.getByRole('button', { name: /Отель Один/ })).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(/:4173\/$/)
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()

  await page.getByRole('button', { name: /Отель Один/ }).click()
  await list.getByRole('button', { name: /Отель Два/ }).click()
  await expect(page.getByText('Номер 301')).toBeVisible()
  await expect(page.getByText('Студия 12')).toBeHidden()
  await expect(list).toBeHidden()

  await page.getByRole('button', { name: /Отель Два/ }).click()
  await list.getByRole('button', { name: /Отель Три.*Админ/ }).click()
  await expect(page.getByRole('heading', { name: 'Сегодня' })).toBeVisible()
  await page.goto('/tasks/anything')
  await expect(page).toHaveURL(/\/admin$/)

  await page.goto('/places')
  await page.getByRole('button', { name: 'KA' }).click()
  await expect(page.getByRole('heading', { name: 'სად მუშაობთ დღეს?' })).toBeVisible()
  await page.getByRole('button', { name: 'EN' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('уборку передали другому, а доступ к отелю закрыли', async ({ page, world }) => {
  const admin = await world.hotel('Отель Один')
  const maid = await world.person('Мия')
  const taskId = await world.cleaning(admin, maid, 'Студия 12', 2)
  await login(page, maid)
  await page.getByRole('link', { name: /Студия 12/ }).click()
  await expect(page.getByText('Код 4821')).toBeVisible()

  await call('PATCH', `/tasks/admin/${taskId}`, admin, { maid_id: null })
  await page.getByRole('button', { name: 'Я на месте, начать уборку' }).click()
  await expect(page.getByRole('heading', { name: 'Эта уборка вам больше не назначена' })).toBeVisible()

  const [member] = await sql<{ id: string }>(
    `SELECT cu.id FROM company_users cu JOIN users u ON u.id = cu.user_id WHERE u.phone = $1`, [maid.phone],
  )
  await call('DELETE', `/users/admin/staff/${member!.id}`, admin)
  await page.getByRole('link', { name: 'Все уборки' }).click()
  await expect(page.getByRole('heading', { name: 'Вы больше не работаете в этом отеле' })).toBeVisible()
  await page.getByRole('link', { name: 'Выбрать другое место работы' }).click()
  await expect(page.getByRole('heading', { name: 'Вы пока не привязаны к отелю' })).toBeVisible()
})

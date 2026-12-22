import { devices } from '@playwright/test'
import { call, createChecklist, createUnit, link, sql } from '../scripts/hotel.ts'
import { expect, login, test } from './fixture.ts'

test.use({ ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } })

test('с пустого отеля до принятой уборки', async ({ page, world }) => {
  await world.hotel('Отель Один')
  const [admin] = world.people
  const maid = await world.person('Мия')
  await login(page, admin!)

  // Уборку назначать ещё не на что
  await expect(page.getByRole('heading', { name: 'С чего начать' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Новая уборка' })).toBeDisabled()

  await page.getByRole('link', { name: 'Чек-листы' }).first().click()
  await page.getByRole('button', { name: 'Новый чек-лист' }).click()
  await page.getByLabel('Название', { exact: true }).fill('Выезд гостя')
  await page.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(page.getByLabel('Название чек-листа')).toHaveValue('Выезд гостя')
  await page.getByRole('button', { name: 'Добавить тип комнаты' }).click()
  await page.getByRole('button', { name: 'Спальня' }).click()
  const bedroom = page.getByRole('region', { name: 'Спальня' })
  await bedroom.getByLabel('Пункт', { exact: true }).fill('Сменить бельё')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Протереть пыль')
  await bedroom.getByRole('button', { name: 'Поднять выше: Протереть пыль' }).click()
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('Сохранено')).toBeVisible()
  await page.reload()
  await expect(bedroom.getByLabel('Пункт', { exact: true }).first()).toHaveValue('Протереть пыль')
  await expect(page.getByText('2 пункта · 0 апарт.')).toBeVisible()

  await page.getByRole('link', { name: 'Апартаменты' }).click()
  await page.getByRole('link', { name: 'Добавить апартамент' }).click()
  await page.getByLabel('Название', { exact: true }).fill('Студия 12')
  await page.getByLabel('Адрес').fill('ул. Чавчавадзе 8')
  await page.getByLabel('Как попасть').fill('Код 4821')
  for (const _ of [1, 2]) {
    await page.getByRole('button', { name: 'Добавить комнату' }).click()
    await page.getByRole('button', { name: 'Спальня', exact: true }).click()
  }
  await page.getByRole('radio', { name: /Выезд гостя/ }).check()
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('heading', { name: 'Студия 12' })).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Название комнаты: Спальня').nth(1)).toHaveValue('Спальня 2')
  await expect(page.getByRole('radio', { name: /Выезд гостя/ })).toBeChecked()

  await page.getByRole('link', { name: 'Персонал' }).click()
  await page.getByLabel('Номер телефона').fill('+995 500 11')
  await page.getByRole('button', { name: 'Найти' }).click()
  await expect(page.getByText('Проверьте номер')).toBeVisible()
  await page.getByLabel('Номер телефона').fill(maid.phone)
  await page.getByRole('button', { name: 'Найти' }).click()
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(page.getByText('Мия Тестовая: добавлено, роль «Горничная»')).toBeVisible()
  await expect(page.getByRole('row', { name: /Мия Тестовая.*Горничная.*нет уборок/ })).toBeVisible()

  await page.getByRole('link', { name: 'Сегодня' }).click()
  await page.getByRole('button', { name: 'Новая уборка' }).click()
  const drawer = page.getByRole('dialog', { name: 'Новая уборка' })
  await drawer.getByRole('button', { name: 'Создать уборку' }).click()
  await expect(drawer.getByText('Заполните это поле')).toHaveCount(2)
  await drawer.getByLabel('Апартамент').selectOption({ label: 'Студия 12 · ул. Чавчавадзе 8' })
  await expect(drawer.getByLabel('Чек-лист').locator('option:checked')).toHaveText('Выезд гостя (по умолчанию)')
  await drawer.getByLabel('Горничная', { exact: true }).selectOption({ label: 'Мия Тестовая · сегодня нет уборок' })
  await drawer.getByLabel('Заметка для горничной').fill('Нужны полотенца')
  // Срок сегодня: иначе вечером предложенное время попало бы на завтра
  await drawer.getByLabel('Сдать до').fill(`${new Date().toLocaleDateString('sv', { timeZone: 'Asia/Tbilisi' })}T23:59`)
  await drawer.getByRole('button', { name: 'Создать уборку' }).click()
  await expect(drawer).toBeHidden()
  const waiting = page.getByRole('region', { name: 'Ждёт проверки' })
  await expect(page.getByRole('region', { name: 'Не начата' }).getByText('Студия 12')).toBeVisible()

  // Горничная убирает через API
  const { access_token } = await call<{ access_token: string }>('POST', '/auth/maid/login', undefined, maid)
  const [mine] = await call<{ task_id: string }[]>('GET', '/tasks/mobile/my', access_token)
  const reasons = await call<{ id: string; text: string }[]>('GET', '/skip-reasons/mobile', access_token)
  const skip_reason_id = reasons.find(({ text }) => text === 'Сломано')!.id
  const finish = async () => {
    await call('POST', `/tasks/mobile/${mine!.task_id}/start`, access_token)
    const groups = await call<{ items: { result_id: string }[] }[]>('GET', `/tasks/mobile/${mine!.task_id}/checklist`, access_token)
    const results = groups.flatMap((group) => group.items)
      .map(({ result_id }, i) => (i ? { result_id, is_done: true } : { result_id, is_done: false, skip_reason_id }))
    expect(results).toHaveLength(4)
    await call('POST', `/tasks/mobile/${mine!.task_id}/complete`, access_token, { results })
  }
  await finish()
  await page.reload()
  await waiting.getByRole('link', { name: /Студия 12/ }).click()
  await expect(page.getByText('3 из 4 пунктов')).toBeVisible()
  await expect(page.getByText('Причина: Сломано')).toBeVisible()
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click()
  await expect(page.getByText('Напишите, что нужно переделать')).toBeVisible()
  await page.getByLabel('Комментарий для горничной').fill('Пыль осталась')
  await page.getByRole('checkbox', { name: 'Переделать: Сменить бельё' }).first().check()
  await page.getByRole('button', { name: 'Вернуть на доработку · 1 пункт' }).click()
  await expect(page.getByText('Пыль осталась')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Отменить уборку' })).toBeVisible()

  await finish()
  await page.reload()
  await page.getByRole('button', { name: 'Принять: номер готов к заселению' }).click()
  await expect(page.getByText('Принято. Студия 12: готов к заселению.')).toBeVisible()
  await page.getByRole('link', { name: 'Апартаменты' }).click()
  await expect(page.getByRole('row', { name: /Студия 12.*Готов/ })).toBeVisible()
})

test('свой отель, переключение на месте и три языка', async ({ page, world }) => {
  await world.hotel('Отель Один')
  const [admin] = world.people
  await login(page, admin!)
  await page.getByRole('button', { name: /Отель Один/ }).click()
  await page.getByRole('link', { name: 'Мои отели' }).click()
  await page.getByLabel('Название').fill('Вейк Лофт')
  await page.getByRole('button', { name: 'Создать отель' }).click()
  await expect(page.getByText('Отель «Вейк Лофт» создан')).toBeVisible()
  const [created] = await sql<{ company_id: string }>(
    `SELECT cu.company_id FROM company_users cu JOIN companies c ON c.id = cu.company_id JOIN users u ON u.id = cu.user_id
     WHERE u.phone = $1 AND c.name = 'Вейк Лофт'`, [admin!.phone],
  )
  world.hotels.push(created!.company_id)

  await page.getByRole('article').filter({ hasText: 'Вейк Лофт' }).getByRole('button', { name: 'Открыть админку' }).click()
  await page.getByRole('link', { name: 'Персонал' }).click()
  await expect(page.getByRole('heading', { name: 'Персонал отеля Вейк Лофт' })).toBeVisible()
  await expect(page.getByText('это вы')).toBeVisible()

  await page.getByRole('button', { name: /Вейк Лофт/ }).click()
  await expect(page).toHaveURL(/\/admin\/staff$/)
  await page.getByRole('group', { name: 'Один аккаунт, разные отели и роли' }).getByRole('button', { name: /Отель Один/ }).click()
  await expect(page.getByRole('heading', { name: 'Сегодня' })).toBeVisible()

  await page.getByRole('button', { name: 'KA' }).click()
  await expect(page.getByRole('heading', { name: 'დღეს' })).toBeVisible()
  await page.getByRole('button', { name: 'EN' }).click()
  await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page).toHaveURL(/day=/)
  await page.getByRole('button', { name: 'Today' }).click()
  await expect(page).toHaveURL(/\/admin$/)
})

test('правка уборки, увольнение и несохранённые изменения', async ({ page, world }) => {
  const token = await world.hotel('Отель Один')
  const [admin] = world.people
  const maid = await world.person('Мия')
  const taskId = await world.cleaning(token, maid, 'Студия 12', -48)
  await createUnit(token, { name: 'Номер 7' }, [])
  await createChecklist(token, 'Пустой', [])
  const second = await world.person('Лика')
  await link(token, second)
  await login(page, admin!)

  // Просроченная уборка с прошлых дней не теряется
  await page.getByRole('link', { name: /Студия 12/ }).click()
  await page.getByLabel('Горничная', { exact: true }).selectOption({ label: 'Лика Тестовая · сегодня нет уборок' })
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('Сохранено')).toBeVisible()
  await expect(page.getByText(/^Лика Тестовая · Выезд гостя/)).toBeVisible()

  await page.getByRole('link', { name: 'Персонал' }).click()
  await page.getByLabel('Имя или телефон').fill('лика')
  await expect(page.getByRole('row', { name: /Мия/ })).toBeHidden()
  await page.getByRole('button', { name: 'Убрать из отеля: Лика Тестовая' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Убрать из отеля' }).click()
  await expect(page.getByText('Лика Тестовая: доступ к отелю закрыт. Без исполнителя: 1 уборка.')).toBeVisible()

  await page.goto(`/admin/tasks/${taskId}`)
  await page.getByRole('button', { name: 'Отменить уборку' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Отменить уборку' }).click()
  await expect(page.getByText('Уборка отменена')).toBeVisible()

  await page.getByRole('link', { name: 'Карточка апартамента' }).click()
  await page.getByLabel('Название', { exact: true }).fill('Студия 13')
  page.once('dialog', (dialog) => void dialog.dismiss())
  await page.getByRole('link', { name: 'Персонал' }).click()
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue('Студия 13')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('heading', { name: 'Студия 13' })).toBeVisible()
  await page.getByRole('button', { name: 'В архив' }).click()
  await expect(page.getByRole('button', { name: 'Вернуть из архива' })).toBeVisible()
  await page.getByRole('link', { name: 'Апартаменты', exact: true }).click()
  await expect(page.getByText('1 активных · 1 в архиве')).toBeVisible()
  await expect(page.getByRole('row', { name: /Студия 13/ })).toBeHidden()
})

test('причины пропуска', async ({ page, world }) => {
  const token = await world.hotel('Отель Один')
  const active = async () => (await call<{ text: string }[]>('GET', '/skip-reasons/', token)).map(({ text }) => text)
  await login(page, world.people[0]!)
  await page.getByRole('link', { name: 'Чек-листы' }).first().click()
  await page.getByRole('link', { name: /Причины пропуска/ }).click()
  const reasons = page.getByLabel('Причина', { exact: true })
  await expect(reasons).toHaveCount(5)

  await page.getByLabel('Новая причина').fill('сломано')
  await expect(page.getByText('Такая причина уже есть')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Добавить', exact: true })).toBeDisabled()
  await page.getByLabel('Новая причина').fill('Нет воды')
  await page.keyboard.press('Enter')
  await expect(reasons).toHaveCount(6)
  await page.getByRole('button', { name: 'Поднять выше: Нет воды' }).click()
  await expect(reasons.nth(4)).toHaveValue('Нет воды')
  await reasons.nth(0).fill('Кончились расходники')
  await page.keyboard.press('Enter')
  await expect.poll(active).toContain('Кончились расходники')
  await page.getByRole('button', { name: 'Убрать в архив: Сломано' }).click()
  await expect(reasons).toHaveCount(5)
  await expect.poll(active).toEqual(
    ['Кончились расходники', 'Гость ещё в номере', 'Не хватило времени', 'Нет воды', 'Не требуется'],
  )
  await page.getByRole('button', { name: 'Вернуть: Сломано' }).click()
  await expect(reasons).toHaveCount(6)
})

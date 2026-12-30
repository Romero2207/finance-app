import { currentMonth, shiftMonth } from '../lib/analysis'
import { applyImport } from '../lib/importer'
import type { ParsedRow } from '../lib/rows'
import type { AppData } from '../types'
import { createSeedData } from './seed'

/** Пример данных для знакомства. Хранится только в памяти. */
export function createDemoData(): AppData {
  let data = createSeedData()
  const [tinkoff, yandex] = data.accounts
  const a: ParsedRow[] = []
  const b: ParsedRow[] = []
  const now = currentMonth()
  // [множитель еды, кафе, покупок]
  const scales = [
    [0.9, 0.8, 1.1],
    [1.0, 1.1, 0.8],
    [0.95, 0.9, 1.3],
    [1.0, 1.0, 1.0],
    [1.25, 1.35, 0.7],
  ]
  scales.forEach(([food, cafe, shop], i) => {
    const m = shiftMonth(now, i - scales.length + 1)
    const add = (list: ParsedRow[], day: number, amount: number, payee: string) =>
      list.push({ date: `${m}-${String(day).padStart(2, '0')}T12:00:00`, amount: Math.round(amount), payee })

    add(a, 5, 95000, 'Заработная плата')
    add(a, 20, 85000, 'Аванс по заработной плате')
    add(a, 6, -42000, 'Аренда квартиры')
    add(a, 10, -6400, 'Оплата ЖКХ')
    add(a, 7, -20000, 'Пополнение брокерского счёта')
    add(a, 6, -30000, 'Перевод по номеру телефона')
    add(b, 6, 30000, 'Перевод через СБП')
    add(a, 3, -399, 'Яндекс Плюс')
    add(a, 12, -299, 'Okko')
    add(a, 14, -149, 'iCloud')
    add(a, 8, -750, 'МТС')
    add(a, 9, -650, 'Ростелеком')
    add(a, 11, -7800 * shop, 'Ozon')
    add(a, 18, -5400 * shop, 'Wildberries')
    add(a, 15, -1800, 'Аптека Ригла')
    add(a, 22, -3500, 'Кинотеатр')
    add(a, 24, -3000, 'Перевод Иван И.')
    add(a, 26, -2200, 'ИП Смирнов А.В.')
    for (let d = 0; d < 8; d++) {
      add(b, 2 + d * 3, -(1900 + ((d * 370) % 900)) * food, d % 2 ? 'Пятёрочка' : 'ВкусВилл')
    }
    for (let d = 0; d < 6; d++) {
      add(b, 3 + d * 4, -(900 + d * 120) * cafe, d % 2 ? 'Додо Пицца' : 'Кофейня Surf Coffee')
      add(a, 4 + d * 4, -(450 + d * 60), 'Яндекс Go')
    }
    add(b, 27, 1450, 'Кэшбэк')
    add(b, 28, 2100, 'Проценты на остаток')
  })
  data = applyImport(data, tinkoff.id, a, 'csv').data
  data = applyImport(data, yandex.id, b, 'csv').data
  return data
}

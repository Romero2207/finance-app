import { ensureCategories } from '../lib/categories'
import { newId } from '../lib/id'
import type { AppData } from '../types'

export function createSeedData(): AppData {
  const tinkoffId = newId()
  const yandexId = newId()
  const brokerId = newId()

  return {
    version: 1,
    accounts: [
      {
        id: tinkoffId,
        name: 'Тинькофф',
        kind: 'card',
        bank: 'tinkoff',
        currency: 'RUB',
        balance: 0,
        includeInNetWorth: true,
        reminderDays: 7,
      },
      {
        id: yandexId,
        name: 'Яндекс',
        kind: 'card',
        bank: 'yandex',
        currency: 'RUB',
        balance: 0,
        includeInNetWorth: true,
        reminderDays: 7,
      },
      {
        id: brokerId,
        name: 'Т-Инвестиции',
        kind: 'broker',
        bank: 'tinkoff',
        currency: 'RUB',
        balance: 0,
        includeInNetWorth: true,
        reminderDays: 14,
      },
    ],
    categories: ensureCategories([]),
    transactions: [],
    rules: [],
    securities: [],
    trades: [],
    settings: {
      reminderHour: 20,
      reminderEnabled: true,
      currency: 'RUB',
    },
  }
}

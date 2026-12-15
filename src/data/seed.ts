import { newId } from '../lib/id'
import type { AppData } from '../types'

export function createSeedData(): AppData {
  const tinkoffId = newId()
  const yandexId = newId()
  const brokerId = newId()

  const cats = [
    { name: 'Еда', kind: 'expense' as const, color: '#ffb400' },
    { name: 'Транспорт', kind: 'expense' as const, color: '#e8a100' },
    { name: 'Жильё', kind: 'expense' as const, color: '#c9b07a' },
    { name: 'Подписки', kind: 'expense' as const, color: '#ffd060' },
    { name: 'Покупки', kind: 'expense' as const, color: '#f0c040' },
    { name: 'Здоровье', kind: 'expense' as const, color: '#d4a017' },
    { name: 'Прочее', kind: 'expense' as const, color: '#8a8a8a' },
    { name: 'Зарплата', kind: 'income' as const, color: '#3d9b6e' },
    { name: 'Другой доход', kind: 'income' as const, color: '#2f7d58' },
  ]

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
    categories: cats.map((c) => ({ ...c, id: newId() })),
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

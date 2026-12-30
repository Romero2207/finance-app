import { ensureCategories, guessCategory } from '../lib/categories'
import { reclassifyTransaction } from '../lib/classify'
import { native } from '../lib/native'
import { dropLegacyAuth, legacyProfile } from '../lib/profile'
import type { AppData } from '../types'
import { createSeedData } from './seed'

const KEY = 'svodka-data-v1'
const BROKEN_KEY = 'svodka-data-broken'

function migrate(data: AppData): AppData {
  const categories = ensureCategories(data.categories || [])
  const rules = data.rules || []
  return {
    ...data,
    categories,
    rules,
    securities: data.securities || [],
    trades: data.trades || [],
    transactions: data.transactions.map((tx) => {
      const fixed = reclassifyTransaction(tx)
      let categoryId = fixed.type === 'transfer' ? undefined : tx.categoryId
      if (!categoryId && !tx.monthlyTotal && !tx.typeLocked) {
        categoryId = guessCategory(tx.payee, fixed.type, categories, rules, tx.note)
      }
      if (
        fixed.type === tx.type &&
        fixed.transferKind === tx.transferKind &&
        categoryId === tx.categoryId
      ) {
        return tx
      }
      return { ...tx, type: fixed.type, transferKind: fixed.transferKind, categoryId }
    }),
  }
}

function tryParse(raw: string | null): AppData | null {
  if (!raw) return null
  try {
    return migrate(JSON.parse(raw) as AppData)
  } catch {
    // Повреждённую запись откладываем в сторону, а не стираем молча.
    try {
      localStorage.setItem(BROKEN_KEY, raw)
    } catch {
      /* нет места */
    }
    return null
  }
}

export function loadData(): AppData {
  // В Android-приложении основной копией служит файл в памяти приложения.
  const data = tryParse(native()?.readData() ?? null) ?? tryParse(localStorage.getItem(KEY)) ?? createSeedData()
  if (!data.profile) {
    const legacy = legacyProfile()
    if (legacy) data.profile = legacy
  }
  if (saveData(data)) dropLegacyAuth()
  void navigator.storage?.persist?.().catch(() => undefined)
  return data
}

export function saveData(data: AppData): boolean {
  const raw = JSON.stringify(data)
  let ok = false
  try {
    ok = native()?.writeData(raw) ?? false
  } catch {
    /* останется копия в localStorage */
  }
  try {
    localStorage.setItem(KEY, raw)
    ok = true
  } catch {
    /* хранилище переполнено или недоступно */
  }
  return ok
}

export function resetData(profile: AppData['profile']): AppData {
  const data = { ...createSeedData(), profile }
  saveData(data)
  return data
}

export function exportBackup(data: AppData): string {
  return JSON.stringify(data, null, 2)
}

export function parseBackup(raw: string): AppData {
  let data: AppData
  try {
    data = JSON.parse(raw) as AppData
  } catch {
    throw new Error('Это не файл копии «Сводки»')
  }
  if (!data || data.version !== 1 || !Array.isArray(data.accounts) || !Array.isArray(data.transactions)) {
    throw new Error('Это не файл копии «Сводки»')
  }
  return migrate(data)
}

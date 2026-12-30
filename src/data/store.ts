import { ensureCategories, guessCategory } from '../lib/categories'
import { reclassifyTransaction } from '../lib/classify'
import type { AppData } from '../types'
import { createSeedData } from './seed'

const KEY = 'svodka-data-v1'

function migrate(data: AppData): AppData {
  const categories = ensureCategories(data.categories || [])
  const rules = data.rules || []
  return {
    ...data,
    categories,
    rules,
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

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) {
      const seed = createSeedData()
      saveData(seed)
      return seed
    }
    return migrate(JSON.parse(raw) as AppData)
  } catch {
    const seed = createSeedData()
    saveData(seed)
    return seed
  }
}

export function saveData(data: AppData): void {
  localStorage.setItem(KEY, JSON.stringify(data))
}

export function exportBackup(data: AppData): string {
  return JSON.stringify(data, null, 2)
}

export function parseBackup(raw: string): AppData {
  const data = JSON.parse(raw) as AppData
  if (!data || data.version !== 1 || !Array.isArray(data.accounts)) {
    throw new Error('Неверный файл бэкапа')
  }
  return migrate(data)
}

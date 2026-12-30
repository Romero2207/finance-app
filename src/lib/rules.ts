import type { CategoryRule } from '../types'
import { newId } from './id'

export function matchCategory(payee: string, rules: CategoryRule[]): string | undefined {
  const text = payee.trim().toLowerCase()
  if (!text) return undefined
  const key = extractPattern(payee)

  const sorted = [...rules].sort((a, b) => b.pattern.length - a.pattern.length || b.hits - a.hits)
  for (const rule of sorted) {
    const p = rule.pattern.toLowerCase()
    if (p && (p === key || text.includes(p))) return rule.categoryId
  }
  return undefined
}

/** Запоминает выбор пользователя. Новый выбор заменяет прежний для того же места. */
export function learnRule(
  rules: CategoryRule[],
  payee: string,
  categoryId: string,
  sameKind?: Set<string>,
): CategoryRule[] {
  const token = extractPattern(payee)
  if (!token || !categoryId) return rules

  const isSame = (r: CategoryRule) =>
    r.pattern.toLowerCase() === token && (!sameKind || sameKind.has(r.categoryId))
  const hits = rules.filter(isSame).reduce((s, r) => s + r.hits, 0)
  return [...rules.filter((r) => !isSame(r)), { id: newId(), pattern: token, categoryId, hits: hits + 1 }]
}

/** Ключ места без номеров магазинов и служебных слов. */
export function extractPattern(payee: string): string {
  const cleaned = payee
    .toLowerCase()
    .replace(/^(оплата( товаров и услуг)?( в)?|покупка( в)?)\s+/, '')
    .replace(/\d{3,}/g, ' ')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return ''
  const words = cleaned.split(' ').filter((w) => w.length > 2)
  // У переводов важен получатель, поэтому берём больше слов.
  const take = /перевод|perevod/.test(cleaned) ? 5 : 2
  return (words.slice(0, take).join(' ') || cleaned).slice(0, 60)
}

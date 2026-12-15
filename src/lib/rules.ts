import type { CategoryRule } from '../types'
import { newId } from './id'

export function matchCategory(
  payee: string,
  rules: CategoryRule[],
): string | undefined {
  const text = payee.trim().toLowerCase()
  if (!text) return undefined

  const sorted = [...rules].sort((a, b) => b.hits - a.hits || b.pattern.length - a.pattern.length)
  for (const rule of sorted) {
    if (text.includes(rule.pattern.toLowerCase())) {
      return rule.categoryId
    }
  }
  return undefined
}

export function learnRule(
  rules: CategoryRule[],
  payee: string,
  categoryId: string,
): CategoryRule[] {
  const token = extractPattern(payee)
  if (!token || !categoryId) return rules

  const existing = rules.find(
    (r) => r.pattern.toLowerCase() === token.toLowerCase() && r.categoryId === categoryId,
  )
  if (existing) {
    return rules.map((r) =>
      r.id === existing.id ? { ...r, hits: r.hits + 1 } : r,
    )
  }

  return [
    ...rules,
    {
      id: newId(),
      pattern: token,
      categoryId,
      hits: 1,
    },
  ]
}

function extractPattern(payee: string): string {
  const cleaned = payee
    .replace(/\d{4,}/g, ' ')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return ''
  const words = cleaned.split(' ').filter((w) => w.length > 2)
  return (words.slice(0, 2).join(' ') || cleaned).slice(0, 40)
}

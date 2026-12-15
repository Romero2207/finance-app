import type { AccountKind } from '../types'

export function accountKindLabel(kind: AccountKind): string {
  switch (kind) {
    case 'broker':
      return 'Брокер'
    case 'deposit':
      return 'Вклад'
    case 'cash':
      return 'Наличные'
    default:
      return 'Карта'
  }
}

export function initials(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '•'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

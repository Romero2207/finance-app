const rub = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})

const rubExact = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatMoney(value: number, exact = false): string {
  return (exact ? rubExact : rub).format(value)
}

export function formatSigned(value: number): string {
  const sign = value > 0 ? '+' : ''
  return `${sign}${formatMoney(value)}`
}

export function parseAmount(raw: string): number {
  const normalized = raw
    .replace(/\s/g, '')
    .replace(',', '.')
    .replace(/[^\d.-]/g, '')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : 0
}

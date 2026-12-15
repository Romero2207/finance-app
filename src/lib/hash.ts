export function importHash(parts: {
  date: string
  amount: number
  payee: string
  accountId: string
}): string {
  const raw = [
    parts.date.slice(0, 10),
    parts.amount.toFixed(2),
    parts.payee.trim().toLowerCase(),
    parts.accountId,
  ].join('|')
  let h = 0
  for (let i = 0; i < raw.length; i++) {
    h = (Math.imul(31, h) + raw.charCodeAt(i)) | 0
  }
  return `h${h}`
}

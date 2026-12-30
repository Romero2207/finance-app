export const APP_VERSION = '0.6.1'

/** Кратко для баннера «что нового» после обновления */
export const WHATS_NEW = 'Читает справку Т-Банка и выписку Яндекс Банка'

/** Полный список для диалога обновления / update.json */
export const UPDATE_NOTES: string[] = [
  'Справка о движении средств Т-Банка загружается в операции',
  'Выписка по договору Яндекс Банка тоже читается',
]

export function parseVersion(v: string): number[] {
  return v
    .replace(/^v/i, '')
    .split('.')
    .map((x) => Number(x.replace(/\D/g, '')) || 0)
}

/** true если remote новее local */
export function isNewerVersion(remote: string, local: string): boolean {
  const a = parseVersion(remote)
  const b = parseVersion(local)
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const x = a[i] || 0
    const y = b[i] || 0
    if (x > y) return true
    if (x < y) return false
  }
  return false
}

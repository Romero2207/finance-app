export const APP_VERSION = '0.3.0'

/** Кратко для баннера «что нового» после обновления */
export const WHATS_NEW =
  'APK + обновление по кнопке: уведомление, список изменений, «Обновить» или «Позже»'

/** Полный список для диалога обновления / update.json */
export const UPDATE_NOTES: string[] = [
  'Установка как Android‑приложение (APK)',
  'Уведомление, когда вышла новая версия',
  'Окно обновления: что изменилось, «Обновить» или «Позже»',
  'APK собирается на GitHub и лежит в Releases',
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

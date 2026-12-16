export const APP_VERSION = '0.4.0'

/** Кратко для баннера «что нового» после обновления */
export const WHATS_NEW =
  'APK как приложение на телефоне; данные только локально на устройстве'

/** Полный список для диалога обновления / update.json */
export const UPDATE_NOTES: string[] = [
  'APK через TWA — иконка «Сводка» на телефоне',
  'Данные только на устройстве (localStorage), без сервера',
  'Уведомление об обновлении: «Обновить» или «Позже»',
  'Скачать: download.html или Releases → apk-latest',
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

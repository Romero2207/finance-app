const FLAG = 'svodka-notify-on'
const LAST = 'svodka-notify-last'

export function notificationsEnabled(): boolean {
  return localStorage.getItem(FLAG) === '1'
}

export async function enableNotifications(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!('Notification' in window)) return 'unsupported'
  const perm = await Notification.requestPermission()
  if (perm === 'granted') {
    localStorage.setItem(FLAG, '1')
    new Notification('Сводка', {
      body: 'Напоминания включены. Подскажем, когда пора обновить выписку.',
      tag: 'svodka-enabled',
    })
  }
  return perm === 'granted' ? 'granted' : 'denied'
}

export function maybeNotifyImportDue(names: string[]) {
  if (!notificationsEnabled() || !names.length) return
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const day = new Date().toISOString().slice(0, 10)
  if (localStorage.getItem(LAST) === day) return
  localStorage.setItem(LAST, day)
  new Notification('Сводка', {
    body: `Пора обновить: ${names.join(', ')}`,
    tag: 'svodka-import-due',
  })
}

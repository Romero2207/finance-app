const FLAG = 'svodka-notify-on'
const LAST = 'svodka-notify-last'
const LAST_UPDATE = 'svodka-notify-update'

export function notificationsEnabled(): boolean {
  return localStorage.getItem(FLAG) === '1'
}

export async function enableNotifications(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!('Notification' in window)) return 'unsupported'
  const perm = await Notification.requestPermission()
  if (perm === 'granted') {
    localStorage.setItem(FLAG, '1')
    new Notification('Сводка', {
      body: 'Напоминания включены. Подскажем про выписку и обновления приложения.',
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

export function maybeNotifyAppUpdate(version: string, summary: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  localStorage.setItem(FLAG, '1')
  if (localStorage.getItem(LAST_UPDATE) === version) return
  localStorage.setItem(LAST_UPDATE, version)
  const n = new Notification('Сводка — обновление', {
    body: `v${version}: ${summary}. Открой приложение → «Установить».`,
    tag: 'svodka-app-update',
    requireInteraction: true,
  })
  n.onclick = () => {
    window.focus()
    window.dispatchEvent(
      new CustomEvent('svodka-show-update', {
        detail: { version, notes: [summary] },
      }),
    )
    n.close()
  }
}

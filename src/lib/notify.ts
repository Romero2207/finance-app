import { native, onNative } from './native'

const FLAG = 'svodka-notify-on'
const LAST = 'svodka-notify-last'

export function notificationsEnabled(): boolean {
  return localStorage.getItem(FLAG) === '1'
}

function show(title: string, body: string, tag: string): boolean {
  const bridge = native()
  if (bridge) {
    bridge.showNotice(title, body)
    return true
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  try {
    new Notification(title, { body, tag })
  } catch {
    // На Android уведомления показываются только через service worker.
    void navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body, tag })).catch(() => undefined)
  }
  return true
}

export async function enableNotifications(): Promise<'granted' | 'denied' | 'unsupported'> {
  let result: 'granted' | 'denied' | 'unsupported'
  const bridge = native()
  if (bridge) {
    result = await new Promise((resolve) => {
      const off = onNative('notify', (e) => {
        off()
        resolve(e.state === 'granted' ? 'granted' : 'denied')
      })
      bridge.requestNotifications()
    })
  } else if (!('Notification' in window)) {
    return 'unsupported'
  } else {
    result = (await Notification.requestPermission()) === 'granted' ? 'granted' : 'denied'
  }
  if (result === 'granted') {
    localStorage.setItem(FLAG, '1')
    show('Сводка', 'Напоминания включены.', 'svodka-enabled')
  }
  return result
}

export function maybeNotifyImportDue(names: string[]) {
  if (!notificationsEnabled() || !names.length) return
  const day = new Date().toISOString().slice(0, 10)
  if (localStorage.getItem(LAST) === day) return
  if (show('Сводка', `Пора обновить: ${names.join(', ')}`, 'svodka-import-due')) {
    localStorage.setItem(LAST, day)
  }
}

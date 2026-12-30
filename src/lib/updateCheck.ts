import { isLegacyShell, native, onNative } from './native'
import { APP_VERSION, isNewerVersion } from './version'

export type AppUpdate =
  | { kind: 'web'; version: string; notes: string[] }
  | { kind: 'shell'; version: string; notes: string[] }
  | { kind: 'legacy'; version: string; notes: string[] }

// Новый ключ: отсрочка из прежней версии не должна скрывать переход на новую оболочку.
const SNOOZE_KEY = 'svodka-update-later'
const AUTO_KEY = 'svodka-auto-update'

export const APK_URL = 'https://github.com/Romero2207/finance-app/releases/download/apk-latest/svodka.apk'

export function snoozeUpdate(hours = 24) {
  localStorage.setItem(SNOOZE_KEY, String(Date.now() + hours * 3600 * 1000))
}

export function isUpdateSnoozed(): boolean {
  return Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now()
}

const UPDATE_FEED_URL =
  (import.meta.env.VITE_UPDATE_URL as string | undefined) ||
  'https://romero2207.github.io/finance-app/update.json'

async function checkWeb(): Promise<AppUpdate | null> {
  for (const url of [UPDATE_FEED_URL, `${import.meta.env.BASE_URL}update.json`]) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) continue
      const d = (await res.json()) as { version?: string; notes?: string[] }
      if (!d?.version) continue
      return isNewerVersion(String(d.version), APP_VERSION)
        ? { kind: 'web', version: String(d.version), notes: (d.notes || []).map(String) }
        : null
    } catch {
      /* пробуем запасной адрес */
    }
  }
  return null
}

/** Новая оболочка выложена, только когда в релизе появился apk.json. */
async function shellPublished(): Promise<boolean> {
  try {
    const res = await fetch('https://api.github.com/repos/Romero2207/finance-app/releases/tags/apk-latest')
    if (!res.ok) return false
    const r = (await res.json()) as { assets?: { name: string }[] }
    return Boolean(r.assets?.some((a) => a.name === 'apk.json'))
  } catch {
    return false
  }
}

async function checkShell(): Promise<AppUpdate | null> {
  const bridge = native()
  if (!bridge) {
    return isLegacyShell() && (await shellPublished())
        ? {
            kind: 'legacy',
            version: '',
            notes: [
              'Дальше обновления будут ставиться прямо в приложении',
              'Заработает выбор файлов выписок',
              'Данные и профиль будут храниться надёжнее',
            ],
          }
        : null
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => done(null), 15000)
    const off = onNative('shell', (e) => {
      if (e.state !== 'available') return done(null)
      try {
        const o = JSON.parse(e.value) as { versionName?: string; notes?: string[] }
        done({ kind: 'shell', version: o.versionName || '', notes: o.notes || [] })
      } catch {
        done(null)
      }
    })
    function done(u: AppUpdate | null) {
      clearTimeout(timer)
      off()
      resolve(u)
    }
    bridge!.checkUpdate()
  })
}

export async function checkForAppUpdate(): Promise<AppUpdate | null> {
  const [shell, web] = await Promise.all([checkShell(), checkWeb()])
  return shell || web
}

export { checkWeb, checkShell }

/** Автоматически применяем каждую версию один раз, чтобы не зациклить перезагрузку. */
export function canAutoApply(version: string): boolean {
  if (import.meta.env.DEV) return false
  if (localStorage.getItem(AUTO_KEY) === version) return false
  localStorage.setItem(AUTO_KEY, version)
  return true
}

/** Сбрасывает кэш кода приложения и перезагружает его. Данные пользователя не трогаются. */
export async function applyWebUpdate(): Promise<void> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}index.html?t=${Date.now()}`, { cache: 'reload' })
    if (!res.ok) throw new Error('offline')
    await Promise.all(
      [import.meta.env.BASE_URL, window.location.href].map((u) =>
        fetch(u, { cache: 'reload' }).catch(() => undefined),
      ),
    )
  } catch {
    throw new Error('Нет связи с сервером обновлений')
  }
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) || []
    await Promise.all(regs.map((r) => r.unregister()))
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
  } catch {
    /* всё равно перезагружаем */
  }
  window.location.reload()
}

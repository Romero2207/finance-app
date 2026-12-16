import { APP_VERSION, isNewerVersion } from './version'

export type RemoteUpdate = {
  version: string
  notes: string[]
  apkUrl?: string
  publishedAt?: string
}

const SNOOZE_KEY = 'svodka-update-snooze'
const NOTIFIED_KEY = 'svodka-update-notified'

export function snoozeUpdate(hours = 24) {
  const until = Date.now() + hours * 60 * 60 * 1000
  localStorage.setItem(SNOOZE_KEY, String(until))
}

export function isUpdateSnoozed(): boolean {
  const raw = localStorage.getItem(SNOOZE_KEY)
  if (!raw) return false
  const until = Number(raw)
  if (!Number.isFinite(until) || until <= Date.now()) {
    localStorage.removeItem(SNOOZE_KEY)
    return false
  }
  return true
}

export function markUpdateNotified(version: string) {
  localStorage.setItem(NOTIFIED_KEY, version)
}

export function wasUpdateNotified(version: string): boolean {
  return localStorage.getItem(NOTIFIED_KEY) === version
}

/** Живой манифест на GitHub Pages (не из кэша APK) */
export const UPDATE_FEED_URL =
  (import.meta.env.VITE_UPDATE_URL as string | undefined) ||
  'https://romero2207.github.io/finance-app/update.json'

export async function fetchRemoteUpdate(): Promise<RemoteUpdate | null> {
  const urls = [
    `${UPDATE_FEED_URL}?t=${Date.now()}`,
    // запасной путь: рядом с приложением (PWA / Pages)
    `${import.meta.env.BASE_URL || '/'}update.json?t=${Date.now()}`,
  ]
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) continue
      const data = (await res.json()) as RemoteUpdate
      if (!data?.version) continue
      return {
        version: String(data.version),
        notes: Array.isArray(data.notes) ? data.notes.map(String) : [],
        apkUrl: data.apkUrl ? String(data.apkUrl) : undefined,
        publishedAt: data.publishedAt,
      }
    } catch {
      /* try next */
    }
  }
  return null
}

export async function checkForAppUpdate(): Promise<RemoteUpdate | null> {
  if (isUpdateSnoozed()) return null
  const remote = await fetchRemoteUpdate()
  if (!remote) return null
  if (!isNewerVersion(remote.version, APP_VERSION)) return null
  return remote
}

export function isNativeApp(): boolean {
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }
  return Boolean(w.Capacitor?.isNativePlatform?.())
}

export async function openUpdateLink(apkUrl: string) {
  // Prefer same-tab navigation so Android WebView / system can download the APK
  // and offer install. Avoid Capacitor Browser / window.open (browser chrome).
  const a = document.createElement('a')
  a.href = apkUrl
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Fallback if click was ignored
  window.setTimeout(() => {
    if (document.visibilityState === 'visible') {
      window.location.assign(apkUrl)
    }
  }, 400)
}

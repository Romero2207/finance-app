import { useCallback, useEffect, useState } from 'react'
import { maybeNotifyAppUpdate } from '../lib/notify'
import {
  checkForAppUpdate,
  openUpdateLink,
  snoozeUpdate,
  type RemoteUpdate,
} from '../lib/updateCheck'
import { APP_VERSION } from '../lib/version'

export function UpdateModal() {
  const [update, setUpdate] = useState<RemoteUpdate | null>(null)
  const [busy, setBusy] = useState(false)

  const runCheck = useCallback(async () => {
    const remote = await checkForAppUpdate()
    if (!remote) return
    setUpdate(remote)
    const summary = remote.notes[0] || 'Доступна новая версия'
    // Ask once when an update appears, then show system notification
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          localStorage.setItem('svodka-notify-on', '1')
          maybeNotifyAppUpdate(remote.version, summary)
        }
      })
    } else {
      maybeNotifyAppUpdate(remote.version, summary)
    }
  }, [])

  useEffect(() => {
    const t = window.setTimeout(() => void runCheck(), 1200)
    const onVis = () => {
      if (document.visibilityState === 'visible') void runCheck()
    }
    const onShow = (e: Event) => {
      const detail = (e as CustomEvent<RemoteUpdate>).detail
      if (detail?.version) setUpdate(detail)
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('svodka-show-update', onShow)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('svodka-show-update', onShow)
    }
  }, [runCheck])

  if (!update) return null

  async function onUpdate() {
    setBusy(true)
    try {
      if (update?.apkUrl) {
        await openUpdateLink(update.apkUrl)
        snoozeUpdate(2)
        setUpdate(null)
        return
      }
      window.location.reload()
    } finally {
      setBusy(false)
    }
  }

  function onLater() {
    snoozeUpdate(24)
    setUpdate(null)
  }

  return (
    <div className="update-overlay" role="dialog" aria-modal="true" aria-labelledby="update-title">
      <div className="update-card">
        <div className="update-kicker">Обновление приложения</div>
        <h2 id="update-title">
          v{update.version}{' '}
          <span className="update-from">← у вас v{APP_VERSION}</span>
        </h2>
        <p className="hint" style={{ marginTop: 0 }}>
          Нажми «Установить» — скачается APK, потом открой файл и подтверди установку поверх
          текущей. Данные на телефоне не пропадут.
        </p>
        {update.notes.length > 0 && (
          <ul className="update-notes">
            {update.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <div className="btn-stack" style={{ marginTop: 16 }}>
          <button type="button" className="btn" disabled={busy} onClick={() => void onUpdate()}>
            {busy ? 'Скачиваю…' : update.apkUrl ? 'Установить обновление' : 'Обновить'}
          </button>
          <button type="button" className="btn secondary" disabled={busy} onClick={onLater}>
            Позже
          </button>
        </div>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { native, onNative } from '../lib/native'
import {
  APK_URL,
  applyWebUpdate,
  canAutoApply,
  checkShell,
  checkWeb,
  isUpdateSnoozed,
  snoozeUpdate,
  type AppUpdate,
} from '../lib/updateCheck'

type Phase = 'idle' | 'progress' | 'permission' | 'installing'

export function UpdateModal() {
  const [update, setUpdate] = useState<AppUpdate | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [pct, setPct] = useState(0)
  const [error, setError] = useState('')
  const busy = useRef(false)

  const runCheck = useCallback(async (startup: boolean) => {
    if (busy.current) return
    const web = await checkWeb()
    if (web && startup && canAutoApply(web.version)) {
      try {
        await applyWebUpdate()
        return
      } catch {
        /* покажем окно */
      }
    }
    if (isUpdateSnoozed()) return
    const next = (await checkShell()) || web
    if (next) setUpdate(next)
  }, [])

  useEffect(() => {
    void runCheck(true)
    const onVis = () => {
      if (document.visibilityState === 'visible') void runCheck(false)
    }
    const onShow = (e: Event) => {
      const d = (e as CustomEvent<AppUpdate>).detail
      if (d?.kind) {
        setError('')
        setPhase('idle')
        setUpdate(d)
      }
    }
    const off = onNative('update', (e) => {
      if (e.state === 'progress') {
        setPhase('progress')
        setPct(Number(e.value) || 0)
      } else if (e.state === 'permission' || e.state === 'installing') {
        setPhase(e.state)
      } else {
        busy.current = false
        setPhase('idle')
        if (e.state === 'error') setError(e.value)
      }
    })
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('svodka-show-update', onShow)
    return () => {
      off()
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('svodka-show-update', onShow)
    }
  }, [runCheck])

  if (!update) return null

  function onUpdate() {
    if (!update) return
    setError('')
    if (update.kind === 'legacy') {
      window.location.assign(APK_URL)
      return
    }
    busy.current = true
    setPct(0)
    setPhase('progress')
    if (update.kind === 'shell') {
      native()?.installUpdate()
    } else {
      applyWebUpdate().catch((err: Error) => {
        busy.current = false
        setPhase('idle')
        setError(err.message)
      })
    }
  }

  function onLater() {
    snoozeUpdate(update?.kind === 'legacy' ? 72 : 24)
    setUpdate(null)
    setPhase('idle')
    setError('')
  }

  const status =
    phase === 'progress'
      ? update.kind === 'shell'
        ? `Скачиваю обновление… ${pct}%`
        : 'Обновляю…'
      : phase === 'permission'
        ? 'Один раз разрешите «Сводке» устанавливать обновления и вернитесь назад.'
        : phase === 'installing'
          ? 'Устанавливаю. Если телефон спросит, подтвердите. После установки приложение закроется, откройте его снова.'
          : ''

  return (
    <div className="update-overlay" role="dialog" aria-modal="true" aria-labelledby="update-title">
      <div className="update-card">
        <h2 id="update-title">
          Доступно обновление {update.version && <span className="update-from">{update.version}</span>}
        </h2>
        {update.notes.length > 0 && (
          <ul className="update-notes">
            {update.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <p className="hint">
          {update.kind === 'legacy'
            ? 'Один раз нужно скачать файл и открыть его. Устанавливайте поверх, не удаляя приложение, тогда данные сохранятся.'
            : 'Ваши данные останутся на месте.'}
        </p>
        {status && (
          <div role="status">
            <p className="hint">{status}</p>
            {phase === 'progress' && update.kind === 'shell' && (
              <div className="track" style={{ marginTop: 8 }}>
                <div className="fill" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
              </div>
            )}
          </div>
        )}
        {error && <p className="hint neg" role="alert">{error}</p>}
        <div className="btn-stack" style={{ marginTop: 16 }}>
          <button type="button" className="btn" disabled={phase !== 'idle'} onClick={onUpdate}>
            {update.kind === 'legacy' ? 'Скачать' : error ? 'Попробовать ещё раз' : 'Обновить'}
          </button>
          {phase !== 'progress' && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                busy.current = false
                onLater()
              }}
            >
              Позже
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

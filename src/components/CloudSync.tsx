import { useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useApp } from '../context/AppContext'

/** Автосохранение в облако после входа */
export function CloudSync() {
  const { user, pushCloud, pullCloud, ready } = useAuth()
  const { data, restoreBackup } = useApp()
  const booted = useRef(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (!ready || !user || booted.current) return
    booted.current = true
    void (async () => {
      try {
        const cloud = await pullCloud()
        if (cloud?.version === 1) {
          restoreBackup(JSON.stringify(cloud))
        } else {
          await pushCloud(data)
        }
      } catch {
        /* сеть / правила firestore */
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- только при логине
  }, [ready, user])

  useEffect(() => {
    if (!user) return
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      void pushCloud(data).catch(() => undefined)
    }, 1200)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [data, user, pushCloud])

  return null
}

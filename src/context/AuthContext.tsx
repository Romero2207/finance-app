import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { AppData } from '../types'
import { getFirebase } from '../lib/firebase'

function phoneToEmail(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return `${digits}@svodka.local`
}

type AuthCtx = {
  user: User | null
  ready: boolean
  configured: boolean
  error: string
  register: (phone: string, password: string, smsCode: string) => Promise<void>
  login: (phone: string, password: string) => Promise<void>
  logout: () => Promise<void>
  pullCloud: () => Promise<AppData | null>
  pushCloud: (data: AppData) => Promise<void>
}

const Ctx = createContext<AuthCtx | null>(null)

/** Демо-код SMS до подключения Firebase Phone Auth */
export const DEMO_SMS_CODE = '1234'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const configured = getFirebase().configured

  useEffect(() => {
    const { auth, configured: ok } = getFirebase()
    if (!ok) {
      setReady(true)
      return
    }
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      setReady(true)
    })
  }, [configured])

  const register = useCallback(async (phone: string, password: string, smsCode: string) => {
    setError('')
    if (smsCode.trim() !== DEMO_SMS_CODE) {
      throw new Error(`Неверный код. Пока демо-код: ${DEMO_SMS_CODE}`)
    }
    const { auth, configured: ok } = getFirebase()
    if (!ok) throw new Error('Сначала сохраните конфиг Firebase в Ещё → Аккаунт')
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10) throw new Error('Введите телефон полностью')
    if (password.length < 6) throw new Error('Пароль от 6 символов')
    await createUserWithEmailAndPassword(auth, phoneToEmail(phone), password)
  }, [])

  const login = useCallback(async (phone: string, password: string) => {
    setError('')
    const { auth, configured: ok } = getFirebase()
    if (!ok) throw new Error('Сначала сохраните конфиг Firebase в Ещё → Аккаунт')
    await signInWithEmailAndPassword(auth, phoneToEmail(phone), password)
  }, [])

  const logout = useCallback(async () => {
    const { auth, configured: ok } = getFirebase()
    if (!ok) return
    await signOut(auth)
  }, [])

  const pullCloud = useCallback(async () => {
    const { db, configured: ok } = getFirebase()
    if (!ok || !user) return null
    const snap = await getDoc(doc(db, 'users', user.uid))
    if (!snap.exists()) return null
    return snap.data().appData as AppData
  }, [user])

  const pushCloud = useCallback(
    async (data: AppData) => {
      const { db, configured: ok } = getFirebase()
      if (!ok || !user) return
      await setDoc(
        doc(db, 'users', user.uid),
        { appData: data, updatedAt: new Date().toISOString(), phone: user.email },
        { merge: true },
      )
    },
    [user],
  )

  const value = useMemo(
    () => ({
      user,
      ready,
      configured,
      error,
      register,
      login,
      logout,
      pullCloud,
      pushCloud,
    }),
    [user, ready, configured, error, register, login, logout, pullCloud, pushCloud],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth outside provider')
  return ctx
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  formatPhoneDisplay,
  getSession,
  localLogin,
  localLogout,
  localRegister,
  type LocalSession,
} from '../lib/localAuth'

/** Пока SMS демо; настоящие SMS подключим позже без возни с Firebase для вас */
export const DEMO_SMS_CODE = '1234'

type AuthCtx = {
  session: LocalSession | null
  ready: boolean
  phoneLabel: string
  register: (phone: string, password: string, smsCode: string) => Promise<void>
  login: (phone: string, password: string) => Promise<void>
  logout: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<LocalSession | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setSessionState(getSession())
    setReady(true)
  }, [])

  const register = useCallback(async (phone: string, password: string, smsCode: string) => {
    localRegister(phone, password, smsCode, DEMO_SMS_CODE)
    setSessionState(getSession())
  }, [])

  const login = useCallback(async (phone: string, password: string) => {
    localLogin(phone, password)
    setSessionState(getSession())
  }, [])

  const logout = useCallback(() => {
    localLogout()
    setSessionState(null)
  }, [])

  const value = useMemo(
    () => ({
      session,
      ready,
      phoneLabel: session ? formatPhoneDisplay(session.phone) : '',
      register,
      login,
      logout,
    }),
    [session, ready, register, login, logout],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth outside provider')
  return ctx
}

const USERS_KEY = 'svodka-users-v1'
const SESSION_KEY = 'svodka-session-v1'

export type LocalSession = {
  phone: string
}

type StoredUser = {
  phone: string
  /** простой хеш, не для банка — только чтобы отсечь случайный вход */
  pass: string
}

function loadUsers(): StoredUser[] {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]') as StoredUser[]
  } catch {
    return []
  }
}

function saveUsers(users: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

function normPhone(phone: string) {
  return phone.replace(/\D/g, '')
}

function hash(pass: string) {
  let h = 0
  for (let i = 0; i < pass.length; i++) h = (Math.imul(31, h) + pass.charCodeAt(i)) | 0
  return `p${h}`
}

export function getSession(): LocalSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as LocalSession
  } catch {
    return null
  }
}

export function setSession(session: LocalSession | null) {
  if (!session) localStorage.removeItem(SESSION_KEY)
  else localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function localRegister(phone: string, password: string, smsCode: string, demoCode: string) {
  if (smsCode.trim() !== demoCode) throw new Error(`Неверный код. Демо-код: ${demoCode}`)
  const p = normPhone(phone)
  if (p.length < 10) throw new Error('Введите телефон полностью')
  if (password.length < 6) throw new Error('Пароль от 6 символов')
  const users = loadUsers()
  if (users.some((u) => u.phone === p)) throw new Error('Такой телефон уже зарегистрирован')
  users.push({ phone: p, pass: hash(password) })
  saveUsers(users)
  setSession({ phone: p })
}

export function localLogin(phone: string, password: string) {
  const p = normPhone(phone)
  const user = loadUsers().find((u) => u.phone === p)
  if (!user || user.pass !== hash(password)) throw new Error('Неверный телефон или пароль')
  setSession({ phone: p })
}

export function localLogout() {
  setSession(null)
}

export function formatPhoneDisplay(phone: string) {
  const d = normPhone(phone)
  if (d.length === 11) return `+${d[0]} (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}`
  return phone
}

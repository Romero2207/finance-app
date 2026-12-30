import type { Profile } from '../types'

const LEGACY_USERS = 'svodka-users-v1'
const LEGACY_SESSION = 'svodka-session-v1'

export function normalizePhone(raw: string): string {
  let d = raw.replace(/\D/g, '')
  // Раньше поле начиналось с «+7», и номер с восьмёркой превращался в «78…».
  if (d.length === 12 && /^7[78]/.test(d)) d = d.slice(1)
  if (d.length === 11 && d.startsWith('8')) d = `7${d.slice(1)}`
  if (d.length === 10) d = `7${d}`
  return d
}

export function formatPhone(raw: string): string {
  const d = normalizePhone(raw)
  if (d.length === 11 && d.startsWith('7')) {
    return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9)}`
  }
  return raw.trim()
}

/** Переносит номер из прежнего локального входа, даже если пользователь вышел. */
export function legacyProfile(): Profile | undefined {
  try {
    const session = JSON.parse(localStorage.getItem(LEGACY_SESSION) || 'null') as { phone?: string } | null
    const users = JSON.parse(localStorage.getItem(LEGACY_USERS) || '[]') as { phone?: string }[]
    const phone = session?.phone || users[users.length - 1]?.phone
    return phone ? { name: '', phone: formatPhone(phone) } : undefined
  } catch {
    return undefined
  }
}

export function dropLegacyAuth() {
  localStorage.removeItem(LEGACY_USERS)
  localStorage.removeItem(LEGACY_SESSION)
}

import { nanoid } from 'nanoid'

/** Работает и по HTTP в локальной сети (в отличие от crypto.randomUUID). */
export function newId(): string {
  return nanoid()
}

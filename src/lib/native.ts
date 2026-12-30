/** Мост к Android-оболочке (twa/overlays/LauncherActivity.java). */
interface NativeBridge {
  readData(): string | null
  writeData(json: string): boolean
  saveFile(name: string, content: string): void
  checkUpdate(): void
  installUpdate(): void
  requestNotifications(): void
  showNotice(title: string, body: string): void
}

export interface NativeEvent {
  type: 'shell' | 'update' | 'notify'
  state: string
  value: string
}

export function native(): NativeBridge | undefined {
  return (window as unknown as { SvodkaNative?: NativeBridge }).SvodkaNative
}

/** Старая оболочка без моста: обычный Android WebView. */
export function isLegacyShell(): boolean {
  const ua = navigator.userAgent
  return !native() && /Android/.test(ua) && /; wv\)/.test(ua) && !/Telegram|FBAN|FBAV|Instagram|GSA\//i.test(ua)
}

export function onNative(type: NativeEvent['type'], fn: (e: NativeEvent) => void): () => void {
  const handler = (e: Event) => {
    const d = (e as CustomEvent<NativeEvent>).detail
    if (d?.type === type) fn(d)
  }
  window.addEventListener('svodka-native', handler)
  return () => window.removeEventListener('svodka-native', handler)
}

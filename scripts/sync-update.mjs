import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const require = createRequire(import.meta.url)
const pkg = require(join(root, 'package.json'))

const version = pkg.version
const notes = [
  'Полноэкранный режим без «Поделиться / Открыть в браузере»',
  'Уведомление о новой версии + кнопка «Установить» в приложении',
  'Данные по-прежнему только на телефоне',
  'Установка поверх текущей APK — счета не пропадут',
]

const apkUrl =
  process.env.APK_DOWNLOAD_URL ||
  'https://github.com/Romero2207/finance-app/releases/download/apk-latest/svodka.apk'

const payload = {
  version,
  notes,
  apkUrl,
  publishedAt: new Date().toISOString(),
}

const out = join(root, 'public', 'update.json')
writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
console.log('wrote', out, 'v' + version)

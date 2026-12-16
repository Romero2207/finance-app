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
  'Установка как Android‑приложение (APK)',
  'Уведомление, когда вышла новая версия',
  'Окно обновления: что изменилось, «Обновить» или «Позже»',
  'APK собирается на GitHub и лежит в Releases',
]

const repoName = (process.env.GITHUB_REPOSITORY || 'Romero2207/finance-app').split('/')[1]
const apkUrl =
  process.env.APK_DOWNLOAD_URL ||
  `https://romero2207.github.io/${repoName}/svodka.apk`

const payload = {
  version,
  notes,
  apkUrl,
  publishedAt: new Date().toISOString(),
}

const out = join(root, 'public', 'update.json')
writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
console.log('wrote', out, 'v' + version)

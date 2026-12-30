/**
 * Generates the Bubblewrap Android TWA project into twa/ (non-interactive).
 * Serves local icons over HTTP so generation works before Pages deploy.
 */
import http from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { TwaGenerator, TwaManifest, ConsoleLog, fetchUtils } from '@bubblewrap/core'

// fetch-h2 can hang on plain HTTP localhost; node-fetch works for local icon serve
fetchUtils.setFetchEngine('node-fetch')

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const twaDir = path.join(root, 'twa')
const publicDir = path.join(root, 'public')
const iconPath = path.join(publicDir, 'icons', 'icon-512.png')

if (!fs.existsSync(iconPath)) {
  console.error('Missing', iconPath, '— run: node scripts/gen-twa-assets.mjs')
  process.exit(1)
}

const mime = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  const file = path.join(publicDir, urlPath.replace(/^\//, ''))
  if (!file.startsWith(publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404)
    res.end('not found')
    return
  }
  const ext = path.extname(file)
  res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

await new Promise((resolve, reject) => {
  server.listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve()))
})
const { port } = server.address()
const iconUrl = `http://127.0.0.1:${port}/icons/icon-512.png`

const base = JSON.parse(fs.readFileSync(path.join(twaDir, 'twa-manifest.json'), 'utf8'))
base.iconUrl = iconUrl
base.maskableIconUrl = iconUrl
delete base.webManifestUrl

const shell = JSON.parse(fs.readFileSync(path.join(twaDir, 'shell.json'), 'utf8'))
base.appVersionCode = shell.versionCode
base.appVersionName = shell.versionName
base.appVersion = shell.versionName

const manifest = new TwaManifest(base)
const err = manifest.validate()
if (err) {
  server.close()
  console.error('Invalid TWA manifest:', err)
  process.exit(1)
}

// Keep keystore + signing.json; wipe generated Android project files
const keep = new Set([
  'android.keystore',
  'signing.json',
  'twa-manifest.json',
  'icon-512.png',
  '.gitignore',
  'overlays',
  'shell.json',
])
for (const name of fs.readdirSync(twaDir)) {
  if (keep.has(name)) continue
  fs.rmSync(path.join(twaDir, name), { recursive: true, force: true })
}

const log = new ConsoleLog('generate-twa')
const generator = new TwaGenerator()
await generator.createTwaProject(twaDir, manifest, log)

// Persist stable remote icon URLs in committed manifest (generation used localhost)
await manifest.saveToFile(path.join(twaDir, 'twa-manifest.json'))
const saved = JSON.parse(fs.readFileSync(path.join(twaDir, 'twa-manifest.json'), 'utf8'))
saved.iconUrl = 'https://romero2207.github.io/finance-app/icons/icon-512.png'
saved.maskableIconUrl = saved.iconUrl
saved.enableSiteSettingsShortcut = false
fs.writeFileSync(path.join(twaDir, 'twa-manifest.json'), JSON.stringify(saved, null, 2) + '\n')

// Fullscreen WebView launcher (no share / open-in-browser Chrome toolbar)
const overlaySrc = path.join(twaDir, 'overlays', 'LauncherActivity.java')
const overlayDest = path.join(
  twaDir,
  'app',
  'src',
  'main',
  'java',
  'ru',
  'svodka',
  'app',
  'LauncherActivity.java',
)
if (!fs.existsSync(overlaySrc)) {
  server.close()
  console.error('Missing overlay', overlaySrc)
  process.exit(1)
}
fs.copyFileSync(overlaySrc, overlayDest)

// Android 13+ notifications + allow installing downloaded APKs
const manifestXmlPath = path.join(twaDir, 'app', 'src', 'main', 'AndroidManifest.xml')
let manifestXml = fs.readFileSync(manifestXmlPath, 'utf8')
if (!manifestXml.includes('POST_NOTIFICATIONS')) {
  manifestXml = manifestXml.replace(
    '<uses-permission android:name="android.permission.INTERNET"/>',
    `<uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>
    <uses-permission android:name="android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION"/>`,
  )
}
manifestXml = manifestXml.replace(
  /android:manageSpaceActivity="com\.google\.androidbrowserhelper\.trusted\.ManageDataLauncherActivity"/,
  '',
)
function patch(xml, from, to) {
  if (!xml.includes(from)) throw new Error('AndroidManifest changed, not found: ' + from)
  return xml.replace(from, to)
}
manifestXml = patch(
  manifestXml,
  'android:theme="@android:style/Theme.Translucent.NoTitleBar"',
  'android:theme="@android:style/Theme.Material.Light.NoActionBar"',
)
manifestXml = patch(
  manifestXml,
  '<activity android:name="LauncherActivity"',
  `<activity android:name="LauncherActivity"
            android:launchMode="singleTask"
            android:screenOrientation="portrait"
            android:windowSoftInputMode="adjustResize"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden|uiMode|density"`,
)
fs.writeFileSync(manifestXmlPath, manifestXml)

// Методы моста вызываются из JavaScript, сжатие кода их бы удалило.
const gradlePath = path.join(twaDir, 'app', 'build.gradle')
fs.writeFileSync(gradlePath, patch(fs.readFileSync(gradlePath, 'utf8'), 'minifyEnabled true', 'minifyEnabled false'))

// Checksum so `bubblewrap build` does not prompt to regenerate
const crypto = await import('crypto')
const manifestPath = path.join(twaDir, 'twa-manifest.json')
const sum = crypto.createHash('sha1').update(fs.readFileSync(manifestPath)).digest('hex')
fs.writeFileSync(path.join(twaDir, 'manifest-checksum.txt'), sum)

server.close()
console.log('TWA project generated in', twaDir, '(WebView launcher overlay applied)')

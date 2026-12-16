import fs from 'fs'
import path from 'path'
import forge from 'node-forge'
import { Resvg } from '@resvg/resvg-js'

const root = process.cwd()
const svg = fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8')

fs.mkdirSync(path.join(root, 'public/icons'), { recursive: true })
fs.mkdirSync(path.join(root, 'public/.well-known'), { recursive: true })
fs.mkdirSync(path.join(root, 'twa'), { recursive: true })

for (const size of [192, 512]) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
  })
  const png = resvg.render().asPng()
  const out = path.join(root, 'public/icons', `icon-${size}.png`)
  fs.writeFileSync(out, png)
  console.log('wrote', out, png.length)
}

fs.copyFileSync(
  path.join(root, 'public/icons/icon-512.png'),
  path.join(root, 'twa/icon-512.png'),
)

const keystorePath = path.join(root, 'twa/android.keystore')
const signingPath = path.join(root, 'twa/signing.json')
const password = 'svodka-twa-local'

let fingerprint
if (fs.existsSync(keystorePath) && fs.existsSync(signingPath)) {
  fingerprint = JSON.parse(fs.readFileSync(signingPath, 'utf8')).sha256
  console.log('Keeping existing keystore, SHA256:', fingerprint)
} else {
  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = '01'
  cert.validity.notBefore = new Date()
  cert.validity.notAfter = new Date()
  cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 25)
  const attrs = [
    { name: 'commonName', value: 'Svodka TWA' },
    { name: 'organizationName', value: 'Svodka' },
    { name: 'countryName', value: 'RU' },
  ]
  cert.setSubject(attrs)
  cert.setIssuer(attrs)
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
  ])
  cert.sign(keys.privateKey, forge.md.sha256.create())

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, {
    algorithm: '3des',
    generateLocalKeyId: true,
    friendlyName: 'android',
  })
  const p12Der = forge.asn1.toDer(p12Asn1).getBytes()
  fs.writeFileSync(keystorePath, Buffer.from(p12Der, 'binary'))

  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  const md = forge.md.sha256.create()
  md.update(der)
  fingerprint = md
    .digest()
    .toHex()
    .toUpperCase()
    .match(/.{2}/g)
    .join(':')
  console.log('SHA256:', fingerprint)

  fs.writeFileSync(
    signingPath,
    JSON.stringify(
      {
        storePassword: password,
        keyPassword: password,
        keyAlias: 'android',
        keystorePath: 'android.keystore',
        sha256: fingerprint,
      },
      null,
      2,
    ) + '\n',
  )
}

const assetlinks = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'ru.svodka.app',
      sha256_cert_fingerprints: [fingerprint],
    },
  },
]
fs.writeFileSync(
  path.join(root, 'public/.well-known/assetlinks.json'),
  JSON.stringify(assetlinks, null, 2) + '\n',
)
console.log('assetlinks + keystore ready')

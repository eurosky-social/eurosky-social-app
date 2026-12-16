/**
 * Emits the static `.well-known/assetlinks.json` into the web build output.
 *
 * Runs at build time (chained off `build-web`). Android opens a link to one of
 * our hosts in the app only once it has checked the app's claim on that host
 * (the autoVerify intent filter in app.config.js) against this file: it must
 * name the app's package and the certificate the installed app is signed
 * with. Both come from `android` in src/config/brand.json, the same place
 * app.config.js reads the package from, so the two cannot drift.
 *
 * With no fingerprints configured nothing is written, and a stale file from an
 * earlier build is removed: a web-only brand must not vouch for the app.
 *
 * Android fetches the file over HTTPS without following redirects and wants
 * `Content-Type: application/json`; a static host gives that from the
 * extension. Check a deploy with Google's own reader:
 *   https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://<host>&relation=delegate_permission/common.handle_all_urls
 */
/* eslint-disable import-x/no-nodejs-modules, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- Node build script, not app source */
const fs = require('node:fs')
const path = require('node:path')

const projectRoot = path.join(__dirname, '..')
const {android} = require(path.join(projectRoot, 'src', 'config', 'brand.json'))

/** Colon-separated upper-case hex, as Play Console and keytool print it. */
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/

const outDir = path.join(projectRoot, 'web-build')
if (!fs.existsSync(outDir)) {
  console.error(
    `gen-assetlinks: ${outDir} does not exist (run after build-web)`,
  )
  process.exit(1)
}
const outFile = path.join(outDir, '.well-known', 'assetlinks.json')

const fingerprints = android?.sha256CertFingerprints ?? []
if (!android?.package || fingerprints.length === 0) {
  fs.rmSync(outFile, {force: true})
  console.log(
    'gen-assetlinks: no android.sha256CertFingerprints in brand.json - not writing assetlinks.json (Android will not open links in the app)',
  )
  process.exit(0)
}

const malformed = fingerprints.filter(f => !FINGERPRINT.test(f))
if (malformed.length > 0) {
  console.error(
    `gen-assetlinks: not SHA-256 certificate fingerprints (want 32 upper-case hex pairs separated by colons): ${malformed.join(', ')}`,
  )
  process.exit(1)
}

const statements = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: android.package,
      sha256_cert_fingerprints: fingerprints,
    },
  },
]

fs.mkdirSync(path.dirname(outFile), {recursive: true})
fs.writeFileSync(outFile, JSON.stringify(statements, null, 2) + '\n')
console.log(
  `gen-assetlinks: wrote ${outFile} (${android.package}, ${fingerprints.length} certificate${fingerprints.length === 1 ? '' : 's'})`,
)

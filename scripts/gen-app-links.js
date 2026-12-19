/**
 * Emits the files that let the native apps open links to our hosts into the
 * web build output:
 *
 *   .well-known/assetlinks.json              Android App Links
 *   .well-known/apple-app-site-association   iOS universal links
 *
 * Runs at build time (chained off `build-web`). Each system opens a link in
 * the app only once it has checked the app's claim on the host (the autoVerify
 * intent filter and the associated domains in app.config.js) against the
 * host's file, which must name the app. The names come from `android` and
 * `ios` in src/config/brand.json, the same place app.config.js reads them
 * from, so the two cannot drift.
 *
 * A file is only written for an app that is configured to take links (see the
 * two functions), and a stale one from an earlier build is removed otherwise:
 * a web-only brand must not vouch for the apps.
 *
 * Both are fetched over HTTPS without following redirects and are expected as
 * `Content-Type: application/json`. A static host gives that to
 * assetlinks.json from its extension; apple-app-site-association has none, so
 * the host has to be told (scripts/bunny_edge_setup.sh). Check a deploy with
 * the systems' own readers:
 *   https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://<host>&relation=delegate_permission/common.handle_all_urls
 *   https://app-site-association.cdn-apple.com/a/v1/<host>
 */
/* eslint-disable import-x/no-nodejs-modules, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- Node build script, not app source */
const fs = require('node:fs')
const path = require('node:path')

const projectRoot = path.join(__dirname, '..')
const {android, ios} = require(
  path.join(projectRoot, 'src', 'config', 'brand.json'),
)

/** Colon-separated upper-case hex, as Play Console and keytool print it. */
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/

/**
 * Android: the app's package and the certificates its installs are signed
 * with. Nothing without fingerprints, since a statement that names no
 * certificate verifies no install.
 */
function assetLinks() {
  const fingerprints = android?.sha256CertFingerprints ?? []
  if (!android?.package || fingerprints.length === 0) {
    return {
      skipped:
        'no android.sha256CertFingerprints in brand.json (Android will not open links in the app)',
    }
  }
  const malformed = fingerprints.filter(f => !FINGERPRINT.test(f))
  if (malformed.length > 0) {
    throw new Error(
      `not SHA-256 certificate fingerprints (want 32 upper-case hex pairs separated by colons): ${malformed.join(', ')}`,
    )
  }
  return {
    summary: `${android.package}, ${fingerprints.length} certificate${fingerprints.length === 1 ? '' : 's'}`,
    json: [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: android.package,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
  }
}

/**
 * iOS: the app's id and the paths it takes. The first component that matches
 * decides, so the root's exclusion comes before the catch-all. The root stays
 * in the browser for the same reason as on Android (see app.config.js): web
 * sign-in comes back to it.
 */
function appleAppSiteAssociation() {
  if (!ios?.universalLinks) {
    return {
      skipped:
        'ios.universalLinks is off in brand.json (iOS will not open links in the app)',
    }
  }
  const teamId = process.env.EXPO_APPLE_TEAM_ID || ios.teamId
  if (!teamId || !ios.bundleIdentifier) {
    throw new Error('ios.teamId and ios.bundleIdentifier are both needed')
  }
  const appId = `${teamId}.${ios.bundleIdentifier}`
  return {
    summary: appId,
    json: {
      applinks: {
        details: [
          {
            appIDs: [appId],
            components: [
              {
                '/': '/',
                exclude: true,
                comment:
                  'The root stays in the browser: web sign-in comes back to it',
              },
              {'/': '/*', comment: 'Everything else opens in the app'},
            ],
          },
        ],
      },
    },
  }
}

const outDir = path.join(projectRoot, 'web-build')
if (!fs.existsSync(outDir)) {
  console.error(`gen-app-links: ${outDir} does not exist (run after build-web)`)
  process.exit(1)
}

const files = {
  'assetlinks.json': assetLinks,
  'apple-app-site-association': appleAppSiteAssociation,
}
for (const [name, build] of Object.entries(files)) {
  const outFile = path.join(outDir, '.well-known', name)
  let result
  try {
    result = build()
  } catch (err) {
    console.error(`gen-app-links: ${name}: ${err.message}`)
    process.exit(1)
  }
  if (result.skipped) {
    fs.rmSync(outFile, {force: true})
    console.log(`gen-app-links: not writing ${name} - ${result.skipped}`)
    continue
  }
  fs.mkdirSync(path.dirname(outFile), {recursive: true})
  fs.writeFileSync(outFile, JSON.stringify(result.json, null, 2) + '\n')
  console.log(`gen-app-links: wrote ${outFile} (${result.summary})`)
}

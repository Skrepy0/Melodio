import { readFile, writeFile, copyFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { parseBadging, createManifest } from './lib.mjs'

const [apk, tools] = process.argv.slice(2)
if (!apk || !tools)
  throw new Error('Usage: artifacts.mjs <signed.apk> <Android build-tools directory>')
function run(tool, args) {
  const result = spawnSync(tool, args, { encoding: 'utf8' })
  if (result.error || result.status !== 0)
    throw new Error(`${tool} failed: ${result.stderr ?? result.error}`)
  return result.stdout
}
const signing = run('java', [
  '-jar',
  join(tools, 'lib', 'apksigner.jar'),
  'verify',
  '--verbose',
  '--print-certs',
  apk,
]).replace(/\r/g, '')
const expectedCert = process.env.RELEASE_CERT_SHA256?.replace(/:/g, '').toLowerCase()
if (!expectedCert || !/^[a-f0-9]{64}$/.test(expectedCert))
  throw new Error('RELEASE_CERT_SHA256 is required')
const certs = [...signing.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]+)$/gm)]
if (certs.length !== 1 || certs[0][1].toLowerCase() !== expectedCert)
  throw new Error('Release signing certificate mismatch')
const facts = parseBadging(
  run(join(tools, process.platform === 'win32' ? 'aapt.exe' : 'aapt'), ['dump', 'badging', apk])
)
const expected = JSON.parse(await readFile('build/release/expected.json', 'utf8'))
const fileName = `Melodio-${expected.version}.apk`
const size = (await stat(apk)).size
if (size > 536870912) throw new Error('APK exceeds updater size limit')
const bytes = await readFile(apk)
const sha256 = createHash('sha256').update(bytes).digest('hex')
const notes = await readFile('build/release/notes.md', 'utf8')
const manifest = createManifest(facts, expected, fileName, size, sha256, notes)
await copyFile(apk, `build/release/${fileName}`)
await writeFile('build/release/update.json', JSON.stringify(manifest, null, 2) + '\n')
await writeFile('build/release/SHA256SUMS', `${sha256}  ${fileName}\n`)
console.log(`Verified and packaged ${fileName}`)

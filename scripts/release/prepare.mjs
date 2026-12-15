import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { extractNotes, validateVersion } from './lib.mjs'

const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const tag = process.argv[2] ?? `v${pkg.version}`
const code = validateVersion(tag, pkg.version, await readFile('android/version.properties', 'utf8'))
const notes = extractNotes(await readFile('CHANGELOG.md', 'utf8'), pkg.version)
await mkdir('build/release', { recursive: true })
await writeFile('build/release/notes.md', notes + '\n')
await writeFile(
  'build/release/expected.json',
  JSON.stringify({ version: pkg.version, versionCode: code })
)
console.log(`Validated ${tag} (versionCode ${code}); release notes prepared`)

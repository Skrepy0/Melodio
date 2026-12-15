import { readFile } from 'node:fs/promises'

const { versionCode } = JSON.parse(await readFile('build/release/expected.json', 'utf8'))
const legacy = Number(process.env.LEGACY_VERSION_CODE)
if (!Number.isSafeInteger(legacy) || legacy < 1 || versionCode <= legacy) {
  throw new Error(
    'Set LEGACY_VERSION_CODE to the maximum code of previously distributed APKs; new code must be higher'
  )
}
const repo = process.env.GH_REPO
const tag = process.env.RELEASE_TAG
if (repo !== 'Skrepy0/Melodio' || !/^v\d+\.\d+\.\d+$/.test(tag ?? ''))
  throw new Error('Unexpected repository/tag')
const headers = {
  Authorization: `Bearer ${process.env.GH_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
}
const existing = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, {
  headers,
  signal: AbortSignal.timeout(15000),
})
if (existing.status !== 404)
  throw new Error(
    'Release already exists or cannot be checked; inspect it manually before retrying'
  )
// Check every existing stable release, rather than relying on GitHub's manually selected "latest".
for (let page = 1; ; page++) {
  const response = await fetch(
    `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`,
    { headers, signal: AbortSignal.timeout(15000) }
  )
  if (!response.ok) throw new Error(`Cannot check previous releases: HTTP ${response.status}`)
  const releases = await response.json()
  for (const release of releases.filter((r) => !r.draft && !r.prerelease)) {
    const asset = release.assets.find((a) => a.name === 'update.json')
    if (!asset) continue // Legacy releases are covered by the explicit legacy baseline.
    const assetUrl = new URL(asset.browser_download_url)
    if (
      assetUrl.origin !== 'https://github.com' ||
      !assetUrl.pathname.startsWith(`/${repo}/releases/download/`)
    )
      throw new Error('Unexpected previous manifest URL')
    const manifestResponse = await fetch(assetUrl, { signal: AbortSignal.timeout(15000) })
    if (!manifestResponse.ok) throw new Error('Cannot read previous update manifest')
    const text = await manifestResponse.text()
    if (text.length > 65536) throw new Error('Previous manifest too large')
    const manifest = JSON.parse(text)
    if (!Number.isSafeInteger(manifest.versionCode) || manifest.versionCode >= versionCode)
      throw new Error('VERSION_CODE must exceed all published stable releases')
  }
  if (releases.length < 100) break
  if (page >= 100) throw new Error('Too many releases to validate safely')
}
console.log('Release does not exist and versionCode exceeds the distributed baseline')

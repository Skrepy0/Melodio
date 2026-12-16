export function extractNotes(changelog, version) {
  const sections = [
    ...changelog
      .replace(/\r/g, '')
      .matchAll(/^## \[([^\]]+)\][^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm),
  ]
  const matches = sections.filter((section) => section[1] === version)
  if (matches.length !== 1) throw new Error('CHANGELOG version missing or duplicate')
  const notes = matches[0][2].trim()
  if (!notes || !/^\s*[-*] .+\S/m.test(notes)) throw new Error('CHANGELOG version is empty')
  return notes
}

export function validateVersion(tag, version, properties) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) || tag !== `v${version}`) {
    throw new Error('Expected stable tag v<package.version>')
  }
  const codes = [...properties.matchAll(/^VERSION_CODE=(\d+)\s*$/gm)]
  const code = Number(codes[0]?.[1])
  if (codes.length !== 1 || !Number.isSafeInteger(code) || code < 1 || code > 2100000000) {
    throw new Error('Invalid VERSION_CODE')
  }
  return code
}

export function parseBadging(text) {
  const pkg = text.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m)
  const sdk = text.match(/^sdkVersion:'(\d+)'/m)
  if (!pkg || !sdk) throw new Error('Cannot parse APK badging')
  return {
    applicationId: pkg[1],
    versionCode: Number(pkg[2]),
    version: pkg[3],
    minSdkVersion: Number(sdk[1]),
  }
}

export function createManifest(facts, expected, fileName, size, sha256, notes = '') {
  if (
    facts.applicationId !== 'com.skrepy.melodio' ||
    facts.version !== expected.version ||
    facts.versionCode !== expected.versionCode ||
    facts.minSdkVersion !== 24 ||
    !/^Melodio-\d+\.\d+\.\d+\.apk$/.test(fileName) ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > 536870912 ||
    !/^[a-f0-9]{64}$/.test(sha256)
  ) {
    throw new Error('APK identity/version/size/hash does not match release')
  }
  const manifest = { schemaVersion: 1, ...facts, apk: { fileName, size, sha256 }, notes }
  if (
    typeof notes !== 'string' ||
    Buffer.byteLength(JSON.stringify(manifest, null, 2) + '\n') > 65536
  )
    throw new Error('Update manifest exceeds the native UTF-8 size limit')
  return manifest
}

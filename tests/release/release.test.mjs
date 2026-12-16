import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractNotes,
  validateVersion,
  parseBadging,
  createManifest,
} from '../../scripts/release/lib.mjs'

test('extracts exact release notes without next version or Unreleased', () => {
  const text =
    '# Changelog\n\n## [Unreleased]\n- future\n\n## [0.1.3] - 2026-12-15\n### Added\n- updater\n\n## [0.1.2]\n- old'
  assert.equal(extractNotes(text, '0.1.3'), '### Added\n- updater')
  assert.throws(() => extractNotes(text, '0.1.4'), /CHANGELOG/)
  assert.throws(() => extractNotes('## [0.1.3]\n\n## [0.1.2]\n- old', '0.1.3'), /empty/)
  assert.throws(() => extractNotes('## [0.1.3]\n- a\n## [0.1.3]\n- b', '0.1.3'), /duplicate/)
})
test('requires matching stable tag and valid explicit Android code', () => {
  assert.equal(validateVersion('v0.1.3', '0.1.3', 'VERSION_CODE=2'), 2)
  for (const tag of ['v0.1.4', 'v0.1.3-beta.1', '0.1.3'])
    assert.throws(() => validateVersion(tag, '0.1.3', 'VERSION_CODE=2'))
  for (const code of ['0', '-1', '1.5', '2100000001', 'abc'])
    assert.throws(() => validateVersion('v0.1.3', '0.1.3', `VERSION_CODE=${code}`))
})
test('parses facts from actual APK badging and verifies expected identity', () => {
  const facts = parseBadging(
    "package: name='com.skrepy.melodio' versionCode='2' versionName='0.1.3'\nsdkVersion:'24'\n"
  )
  const manifest = createManifest(
    facts,
    { version: '0.1.3', versionCode: 2 },
    'Melodio-0.1.3.apk',
    123,
    'a'.repeat(64)
  )
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.apk.size, 123)
  assert.equal(manifest.applicationId, 'com.skrepy.melodio')
  assert.throws(() =>
    createManifest(
      { ...facts, applicationId: 'other' },
      { version: '0.1.3', versionCode: 2 },
      'x.apk',
      123,
      'a'.repeat(64)
    )
  )
  assert.throws(() =>
    createManifest(facts, { version: '0.1.4', versionCode: 2 }, 'x.apk', 123, 'a'.repeat(64))
  )
  assert.throws(() =>
    createManifest(facts, { version: '0.1.3', versionCode: 3 }, 'x.apk', 123, 'a'.repeat(64))
  )
})

test('ships changelog notes in the manifest without exceeding the native UTF-8 limit', () => {
  const facts = {
    applicationId: 'com.skrepy.melodio',
    version: '0.1.4',
    versionCode: 3,
    minSdkVersion: 24,
  }
  const create = (notes) =>
    createManifest(
      facts,
      { version: '0.1.4', versionCode: 3 },
      'Melodio-0.1.4.apk',
      123,
      'a'.repeat(64),
      notes
    )
  assert.equal(create('### Added\n- 中文更新').notes, '### Added\n- 中文更新')
  assert.throws(() => create('中'.repeat(30000)), /limit/)
})

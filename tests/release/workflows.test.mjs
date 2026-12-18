import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

for (const [workflow, job] of [
  ['ci', 'android'],
  ['release', 'checks'],
  ['release', 'release'],
]) {
  test(`${workflow}/${job} provides Python 3.11 to every Gradle build`, () => {
    const source = readFileSync(
      new URL(`../../.github/workflows/${workflow}.yml`, import.meta.url),
      'utf8'
    ).replaceAll('\r', '')
    const jobs = source.split(/^ {2}(?=[a-z][a-z-]*:\s*$)/m)
    const body = jobs.find((section) => section.startsWith(`${job}:`))
    assert.ok(body, `Missing job ${job}`)
    const setup = body.match(
      /- uses: actions\/setup-python@[a-f0-9]{40}[^\n]*\n\s+id: build-python\n\s+with:\n\s+python-version: '3\.11'/
    )
    assert.ok(setup, 'Install Python 3.11 explicitly before building Android')
    const builds = [...body.matchAll(/ {6}- [\s\S]*?(?=\n {6}- |$)/g)].filter(([step]) =>
      /run:.*gradlew/.test(step)
    )
    assert.ok(builds.length > 0, 'Expected an Android Gradle build')
    for (const build of builds) {
      assert.ok(setup.index < build.index, 'Set up Python before invoking Gradle')
      assert.ok(
        build[0].includes('CHAQUOPY_BUILD_PYTHON: ${{ steps.build-python.outputs.python-path }}')
      )
    }
  })
}

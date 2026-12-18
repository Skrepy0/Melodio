import { describe, expect, it } from 'vitest'
import { createSearchSession } from '@/services/search/session'
import { makeOnlineSong } from '../helpers/factories'

describe('search sessions', () => {
  it('keeps partial results when another source fails', () => {
    const session = createSearchSession('one', ['a', 'b'])
    session.add('one', 'a', [makeOnlineSong({ source: 'a' })])
    session.setSource('one', 'a', 'succeeded')
    session.setSource('one', 'b', 'failed')
    expect(session.finish('completed').outcome).toBe('partial')
    expect(session.items).toHaveLength(1)
  })

  it('deduplicates within and across batches but keeps other sources', () => {
    const session = createSearchSession('one', ['a', 'b'])
    const song = makeOnlineSong({ source: 'a', identifier: 'same' })
    session.add('one', 'a', [song, song])
    session.add('one', 'a', [song])
    session.add('one', 'b', [{ ...song, source: 'b' }])
    expect(session.items.map((s) => s.source)).toEqual(['a', 'b'])
  })

  it('ignores other requests, unknown sources and events after termination', () => {
    const session = createSearchSession('one', ['a'])
    const song = makeOnlineSong({ source: 'a' })
    session.add('old', 'a', [song])
    session.add('one', 'unknown', [song])
    expect(session.items).toEqual([])
    session.finish('cancelled')
    session.add('one', 'a', [song])
    session.setSource('one', 'a', 'succeeded')
    expect(session.items).toEqual([])
    expect(session.finish('completed').outcome).toBe('cancelled')
  })

  it.each(['failed', 'timed-out', 'skipped'] as const)('does not report %s as empty', (state) => {
    const session = createSearchSession('one', ['a'])
    session.setSource('one', 'a', state)
    expect(session.finish('completed').outcome).toBe('failed')
  })

  it('distinguishes healthy empty and completed results', () => {
    const empty = createSearchSession('empty', ['a'])
    empty.setSource('empty', 'a', 'empty')
    expect(empty.finish('completed').outcome).toBe('empty')
    const success = createSearchSession('success', ['a'])
    success.add('success', 'a', [makeOnlineSong({ source: 'a' })])
    success.setSource('success', 'a', 'succeeded')
    expect(success.finish('completed').outcome).toBe('completed')
    const remoteEmpty = createSearchSession('remote-empty', ['a'])
    expect(remoteEmpty.finish('completed', 'empty').outcome).toBe('empty')
  })

  it('preserves timeout and cancellation semantics', () => {
    expect(createSearchSession('one', ['a']).finish('timed-out').outcome).toBe('timed-out')
    const session = createSearchSession('two', ['a'])
    session.add('two', 'a', [makeOnlineSong({ source: 'a' })])
    expect(session.finish('timed-out').outcome).toBe('partial')
    expect(session.finish('cancelled').outcome).toBe('partial')
    expect(session.sources.a).toBe('timed-out')
  })

  it('skips malformed songs without losing valid songs', () => {
    const session = createSearchSession('one', ['a'])
    const song = makeOnlineSong({ source: 'a' })
    session.add('one', 'a', [null, {}, { ...song, identifier: '' }, song])
    expect(session.items).toEqual([song])
  })
})

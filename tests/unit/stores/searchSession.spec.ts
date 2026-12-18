import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useSearchStore } from '@/stores/search'
import { setSearchMode } from '@/services/search/provider'
import { emitNative, mockMethod, resetPlugins } from '../helpers/capacitor'
import { clearStorage, freshPinia } from '../helpers/store'
import { makeOnlineSong } from '../helpers/factories'

const translate = (key: string) => key
const pending = () => {
  let resolve!: (value: { status: string }) => void
  const promise = new Promise<{ status: string }>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
let store: ReturnType<typeof useSearchStore>
beforeEach(() => {
  resetPlugins()
  clearStorage()
  localStorage.setItem('searchMode', 'official')
  freshPinia()
  store = useSearchStore()
})
afterEach(() => {
  store.$dispose()
  vi.useRealTimers()
})

describe('search store request isolation', () => {
  it('dispatches embedded mode to the Python provider without official fallback', async () => {
    localStorage.setItem('searchMode', 'embedded')
    const official = mockMethod('MusicSigner', 'search')
    const embedded = mockMethod('EmbeddedPython', 'search', async ({ requestId }) => {
      emitNative('EmbeddedPython', 'searchPartial', {
        requestId,
        source: 'MiguMusicClient',
        items: [makeOnlineSong({ source: 'MiguMusicClient' })],
      })
      return { requestId, status: 'done' as const }
    })
    await store.search('song', ['MiguMusicClient'], 5, 10, 30, translate)
    expect(embedded).toHaveBeenCalledOnce()
    expect(official).not.toHaveBeenCalled()
    expect(store.searchResults).toHaveLength(1)
  })

  it('freezes custom backend config into the remote request', async () => {
    localStorage.setItem('searchMode', 'custom')
    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://custom.example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const search = mockMethod('MusicSigner', 'search', async (options) => {
      expect(options).toMatchObject({
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://custom.example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
      emitNative('MusicSigner', 'searchPartial', {
        requestId: options.requestId,
        source: 'a',
        items: [makeOnlineSong({ source: 'a' })],
      })
      return { requestId: options.requestId, status: 'done' as const }
    })

    await store.search('song', ['a'], 5, 10, 30, translate)

    expect(search).toHaveBeenCalledOnce()
    expect(store.searchResults).toHaveLength(1)
    expect(store.searchOutcome).toBe('partial')
  })

  it('does not dispatch custom mode when its stored adapter is unknown', async () => {
    localStorage.setItem('searchMode', 'custom')
    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'unknown',
          baseUrl: 'https://custom.example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const search = mockMethod('MusicSigner', 'search')

    await store.search('song', ['a'], 5, 10, 30, translate)

    expect(search).not.toHaveBeenCalled()
    expect(store.isLoading).toBe(false)
    expect(store.searchOutcome).toBe('failed')
  })

  it('freezes source selection before listener registration finishes', async () => {
    const sources = ['a', 'a']
    const search = mockMethod('MusicSigner', 'search', async () => ({ status: 'done' }))
    const task = store.search('song', sources, 5, 10, 30, translate)
    sources.push('b')
    await task
    const options = (search.mock.calls[0] as unknown as [{ clients: string[] }])[0]
    expect(options.clients).toEqual(['a'])
  })

  it('freezes the provider mode before listener registration yields', async () => {
    const officialSearch = mockMethod('MusicSigner', 'search', async () => ({ status: 'done' }))
    const embeddedSearch = mockMethod('EmbeddedPython', 'search', async () => ({ status: 'done' }))

    const task = store.search('song', ['MiguMusicClient'], 5, 10, 30, translate)
    setSearchMode('embedded')
    await task

    expect(officialSearch).toHaveBeenCalledOnce()
    expect(embeddedSearch).not.toHaveBeenCalled()
    expect((officialSearch.mock.calls[0] as unknown as [{ clients: string[] }])[0]).toMatchObject({
      clients: ['MiguMusicClient'],
    })
  })

  it('uses an immutable source snapshot for mode and provider names', async () => {
    const officialSearch = mockMethod('MusicSigner', 'search', async () => ({ status: 'done' }))
    const embeddedSearch = mockMethod('EmbeddedPython', 'search', async () => ({ status: 'done' }))
    const snapshot = {
      mode: 'embedded',
      targetVersion: 1,
      sources: [{ sourceId: 'Migu', name: 'MiguMusicClient' }],
      enabledSourceIds: ['Migu'],
    }
    const search = store.search as unknown as (...args: any[]) => Promise<void>

    const task = search('song', ['LegacyMusicClient'], 5, 10, 30, translate, snapshot)
    snapshot.mode = 'official'
    snapshot.sources[0].name = 'ChangedMusicClient'
    snapshot.enabledSourceIds.push('changed')
    await task

    expect(officialSearch).not.toHaveBeenCalled()
    expect(embeddedSearch).toHaveBeenCalledOnce()
    expect((embeddedSearch.mock.calls[0] as unknown as [{ clients: string[] }])[0]).toMatchObject({
      clients: ['MiguMusicClient'],
    })
  })

  it('treats legacy cancellation errors as cancellation', async () => {
    mockMethod('MusicSigner', 'search', async () => {
      throw new Error('stream was reset: CANCEL')
    })
    await store.search('song', ['a'], 5, 10, 30, translate)
    expect(store.searchOutcome).toBe('cancelled')
    expect(store.searchError).toBeNull()
  })

  it('ignores stale events and completion without changing the new search', async () => {
    const first = pending()
    const second = pending()
    const search = mockMethod('MusicSigner', 'search')
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const cancel = mockMethod('MusicSigner', 'cancelSearch')
    const old = store.search('old', ['a'], 5, 10, 30, translate)
    await flushPromises()
    const oldId = search.mock.calls[0][0].requestId
    const current = store.search('new', ['a'], 5, 10, 30, translate)
    await flushPromises()
    const newId = search.mock.calls[1][0].requestId
    expect(newId).toEqual(expect.any(String))
    expect(newId).not.toBe(oldId)
    emitNative('MusicSigner', 'searchPartial', {
      requestId: oldId,
      source: 'a',
      items: [makeOnlineSong({ source: 'a' })],
    })
    first.resolve({ status: 'cancelled' })
    await old
    expect(store.isLoading).toBe(true)
    expect(store.searchResults).toEqual([])
    emitNative('MusicSigner', 'searchPartial', {
      requestId: newId,
      source: 'a',
      items: [makeOnlineSong({ source: 'a' })],
    })
    second.resolve({ status: 'done' })
    await current
    expect(store.searchResults).toHaveLength(1)
    expect(cancel).toHaveBeenCalledWith({ requestId: oldId })
  })

  it('retains received songs after a transport failure', async () => {
    const search = mockMethod('MusicSigner', 'search', async (options) => {
      emitNative('MusicSigner', 'searchPartial', {
        requestId: options.requestId,
        source: 'a',
        items: [makeOnlineSong({ source: 'a' })],
      })
      throw new Error('Network error')
    })
    await store.search('song', ['a'], 5, 10, 30, translate)
    expect(search).toHaveBeenCalledOnce()
    expect(store.searchResults).toHaveLength(1)
    expect(store.searchOutcome).toBe('partial')
  })

  it('reset cancels and settles a provider which never resolves', async () => {
    mockMethod('MusicSigner', 'search', () => new Promise(() => {}))
    const cancel = mockMethod('MusicSigner', 'cancelSearch')
    const task = store.search('song', ['a'], 5, 10, 30, translate)
    await flushPromises()
    store.resetSearch()
    await task
    expect(cancel).toHaveBeenCalledOnce()
    expect(store.isLoading).toBe(false)
    expect(store.hasSearched).toBe(false)
  })

  it('bounds the visible search lifetime and requests native cancellation', async () => {
    vi.useFakeTimers()
    mockMethod('MusicSigner', 'search', () => new Promise(() => {}))
    const cancel = mockMethod('MusicSigner', 'cancelSearch')
    const task = store.search('song', ['a'], 5, 10, 1, translate)
    await vi.advanceTimersByTimeAsync(1000)
    await task
    expect(store.isLoading).toBe(false)
    expect(store.searchOutcome).toBe('timed-out')
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('cancels the provider captured at search start after the mode changes', async () => {
    const officialSearch = mockMethod('MusicSigner', 'search', () => new Promise(() => {}))
    const officialCancel = mockMethod('MusicSigner', 'cancelSearch')
    const embeddedCancel = mockMethod('EmbeddedPython', 'cancelSearch')

    const task = store.search('song', ['a'], 5, 10, 30, translate)
    await flushPromises()
    const requestId = (officialSearch.mock.calls[0] as unknown as [{ requestId: string }])[0]
      .requestId

    setSearchMode('embedded')
    store.resetSearch()
    await task

    expect(officialCancel).toHaveBeenCalledWith({ requestId })
    expect(embeddedCancel).not.toHaveBeenCalled()
  })
})

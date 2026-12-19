import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SOURCE_CATALOG_STORAGE_KEY,
  createDefaultSourceCatalogState,
  loadSourceCatalogState,
  saveSourceCatalogState,
} from '@/stores/sourceCatalog'
import type { MusicSourceDefinition } from '@/services/search/sourceCatalog'
import type { SearchMode } from '@/services/search/session'

const source = (sourceId: string, name = `${sourceId}MusicClient`): MusicSourceDefinition => ({
  sourceId,
  name,
  icon: '',
  displayName: {
    'zh-CN': sourceId,
    'en-US': sourceId,
  },
})

const modes: SearchMode[] = ['embedded', 'official', 'custom']

beforeEach(() => {
  localStorage.clear()
})

describe('source catalog persistence', () => {
  it('keeps catalog and enabled source ids isolated for each mode', () => {
    const state = createDefaultSourceCatalogState()
    state.modes.embedded = {
      sources: [source('Migu')],
      enabledSourceIds: ['Migu'],
    }
    state.modes.official = {
      sources: [source('Kuwo')],
      enabledSourceIds: ['Kuwo'],
    }
    state.modes.custom = {
      sources: [source('Manual')],
      enabledSourceIds: [],
    }

    saveSourceCatalogState(state)
    const restored = loadSourceCatalogState()

    expect(restored.modes.embedded.enabledSourceIds).toEqual(['Migu'])
    expect(restored.modes.official.enabledSourceIds).toEqual(['Kuwo'])
    expect(restored.modes.custom.sources).toEqual([source('Manual')])
    expect(restored.modes.embedded.sources).not.toBe(restored.modes.official.sources)
  })

  it('migrates legacy music client status into embedded only', () => {
    localStorage.setItem(
      'music_client_status',
      JSON.stringify({
        Migu: true,
        Kuwo: false,
        Unknown: true,
      })
    )

    const restored = loadSourceCatalogState()

    expect(restored.schemaVersion).toBe(2)
    expect(restored.modes.embedded.enabledSourceIds).toEqual(['Migu'])
    expect(restored.modes.official.enabledSourceIds).toEqual(['Migu'])
    expect(restored.modes.custom.enabledSourceIds).toEqual([])
    expect(localStorage.getItem(SOURCE_CATALOG_STORAGE_KEY)).toBeTruthy()
  })

  it('preserves default selection when a legacy source key is missing', () => {
    localStorage.setItem('music_client_status', JSON.stringify({ Kuwo: false }))

    const restored = loadSourceCatalogState()

    expect(restored.modes.embedded.enabledSourceIds).toEqual(['Migu'])
  })

  it('does not overwrite a new state or migrate legacy status twice', () => {
    const state = createDefaultSourceCatalogState()
    state.modes.embedded.enabledSourceIds = ['Kuwo']
    saveSourceCatalogState(state)
    localStorage.setItem('music_client_status', JSON.stringify({ Migu: true }))

    const restored = loadSourceCatalogState()

    expect(restored.modes.embedded.enabledSourceIds).toEqual(['Kuwo'])
  })

  it('accepts only a versioned state and falls back safely for malformed data', () => {
    localStorage.setItem(
      SOURCE_CATALOG_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 999, modes: {} })
    )

    const restored = loadSourceCatalogState()

    expect(restored.schemaVersion).toBe(2)
    expect(Object.keys(restored.modes)).toEqual(modes)
  })

  it('offers only official-backend sources in the official catalog and cleans old selections', () => {
    const defaults = createDefaultSourceCatalogState()
    expect(defaults.modes.official.sources.map((item) => item.sourceId)).toContain('Migu')
    expect(defaults.modes.official.sources.map((item) => item.sourceId)).not.toContain('FiveSing')
    expect(defaults.modes.embedded.sources.map((item) => item.sourceId)).toContain('FiveSing')

    defaults.modes.official.sources.push(source('FiveSing', 'FiveSingMusicClient'))
    defaults.modes.official.enabledSourceIds.push('FiveSing')
    defaults.modes.custom.sources.push(source('RemoteFiveSing', 'FiveSingMusicClient'))
    saveSourceCatalogState(defaults)

    const restored = loadSourceCatalogState()
    expect(restored.modes.official.sources.map((item) => item.sourceId)).not.toContain('FiveSing')
    expect(restored.modes.official.enabledSourceIds).not.toContain('FiveSing')
    expect(restored.modes.official.enabledSourceIds).toContain('Migu')
    // Other modes and custom metadata remain independent.
    expect(restored.modes.embedded.sources.map((item) => item.sourceId)).toContain('FiveSing')
    expect(restored.modes.custom.sources).toEqual([source('RemoteFiveSing', 'FiveSingMusicClient')])
    const persisted = JSON.parse(localStorage.getItem(SOURCE_CATALOG_STORAGE_KEY)!)
    expect(
      persisted.modes.official.sources.map((item: { sourceId: string }) => item.sourceId)
    ).not.toContain('FiveSing')
  })
})

describe('unified custom source migration', () => {
  it('keeps a valid legacy catalog readable when persisting its migration fails', () => {
    const state = createDefaultSourceCatalogState()
    state.modes.custom = { sources: [source('saved')], enabledSourceIds: ['saved'] }
    const original = JSON.stringify({ ...state, schemaVersion: 1 })
    localStorage.setItem(SOURCE_CATALOG_STORAGE_KEY, original)
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota')
    })
    try {
      expect(loadSourceCatalogState().modes.custom.sources).toEqual([source('saved')])
      expect(localStorage.getItem(SOURCE_CATALOG_STORAGE_KEY)).toBe(original)
    } finally {
      write.mockRestore()
    }
  })

  it('migrates version 1 sources without losing edits, selections or standalone legacy entries', () => {
    const state = createDefaultSourceCatalogState()
    const edited = { ...source('remote'), displayName: { 'zh-CN': '已编辑', 'en-US': 'Edited' } }
    const old = {
      ...state,
      schemaVersion: 1,
      migrationCompleted: true,
      modes: {
        ...state.modes,
        custom: {
          sources: [edited, source('local')],
          enabledSourceIds: ['remote'],
          remoteSnapshot: [source('remote')],
          manualSources: [source('local'), source('extra')],
        },
      },
    }
    localStorage.setItem(SOURCE_CATALOG_STORAGE_KEY, JSON.stringify(old))
    const restored = loadSourceCatalogState()
    expect(restored.schemaVersion).toBe(2)
    expect(restored.modes.custom.sources).toEqual([edited, source('local'), source('extra')])
    expect(restored.modes.custom.enabledSourceIds).toEqual(['remote'])
    const saved = JSON.parse(localStorage.getItem(SOURCE_CATALOG_STORAGE_KEY)!)
    expect(saved.schemaVersion).toBe(2)
    expect(saved.modes.custom).not.toHaveProperty('manualSources')
    expect(saved.modes.custom).not.toHaveProperty('remoteSnapshot')
  })

  it('persists custom sources directly and never resurrects a removed entry', () => {
    const state = createDefaultSourceCatalogState()
    state.modes.custom.sources = [source('from-server'), source('from-form')]
    state.modes.custom.enabledSourceIds = ['from-server']
    saveSourceCatalogState(state)
    const next = loadSourceCatalogState()
    expect(next.modes.custom.sources).toEqual(state.modes.custom.sources)
    next.modes.custom.sources = [source('from-form')]
    next.modes.custom.enabledSourceIds = []
    saveSourceCatalogState(next)
    expect(loadSourceCatalogState().modes.custom.sources).toEqual([source('from-form')])
  })
})

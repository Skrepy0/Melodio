import { beforeEach, describe, expect, it } from 'vitest'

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
      remoteSnapshot: [],
      manualSources: [],
    }
    state.modes.official = {
      sources: [source('Kuwo')],
      enabledSourceIds: ['Kuwo'],
      remoteSnapshot: [],
      manualSources: [],
    }
    state.modes.custom = {
      sources: [],
      enabledSourceIds: [],
      remoteSnapshot: [],
      manualSources: [source('Manual')],
    }

    saveSourceCatalogState(state)
    const restored = loadSourceCatalogState()

    expect(restored.modes.embedded.enabledSourceIds).toEqual(['Migu'])
    expect(restored.modes.official.enabledSourceIds).toEqual(['Kuwo'])
    expect(restored.modes.custom.manualSources).toEqual([source('Manual')])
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

    expect(restored.schemaVersion).toBe(1)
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

    expect(restored.schemaVersion).toBe(1)
    expect(Object.keys(restored.modes)).toEqual(modes)
  })

  it('offers only official-backend sources in the official catalog and cleans old selections', () => {
    const defaults = createDefaultSourceCatalogState()
    expect(defaults.modes.official.sources.map((item) => item.sourceId)).toContain('Migu')
    expect(defaults.modes.official.sources.map((item) => item.sourceId)).not.toContain('FiveSing')
    expect(defaults.modes.embedded.sources.map((item) => item.sourceId)).toContain('FiveSing')

    defaults.modes.official.sources.push(source('FiveSing', 'FiveSingMusicClient'))
    defaults.modes.official.enabledSourceIds.push('FiveSing')
    defaults.modes.custom.manualSources.push(source('RemoteFiveSing', 'FiveSingMusicClient'))
    saveSourceCatalogState(defaults)

    const restored = loadSourceCatalogState()
    expect(restored.modes.official.sources.map((item) => item.sourceId)).not.toContain('FiveSing')
    expect(restored.modes.official.enabledSourceIds).not.toContain('FiveSing')
    expect(restored.modes.official.enabledSourceIds).toContain('Migu')
    // Other modes and custom metadata remain independent.
    expect(restored.modes.embedded.sources.map((item) => item.sourceId)).toContain('FiveSing')
    expect(restored.modes.custom.manualSources).toEqual([
      source('RemoteFiveSing', 'FiveSingMusicClient'),
    ])
    const persisted = JSON.parse(localStorage.getItem(SOURCE_CATALOG_STORAGE_KEY)!)
    expect(
      persisted.modes.official.sources.map((item: { sourceId: string }) => item.sourceId)
    ).not.toContain('FiveSing')
  })
})

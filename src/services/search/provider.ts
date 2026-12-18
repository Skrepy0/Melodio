import type { EmbeddedPythonPlugin } from '@/plugins/embedded-python/definitions'
import type { MusicSignerPlugin } from '@/plugins/music-signer/definitions'
import { EmbeddedPython, MusicSigner } from '@/stores/native'
import { getCustomSearchConfig } from '@/services/search/customConfig'

export type SearchMode = 'embedded' | 'official' | 'custom'
export type SearchProvider = MusicSignerPlugin | EmbeddedPythonPlugin
export type SearchProviderSelection = {
  mode: SearchMode
  provider: SearchProvider
  custom?: NonNullable<ReturnType<typeof getCustomSearchConfig>>['custom']
}

const STORAGE_KEY = 'searchMode'

export function getSearchMode(): SearchMode {
  const value = localStorage.getItem(STORAGE_KEY)
  return value === 'official' || value === 'custom' ? value : 'embedded'
}

export function setSearchMode(mode: SearchMode): void {
  localStorage.setItem(STORAGE_KEY, mode)
}

export function getSearchProvider(mode = getSearchMode()): SearchProvider {
  if (mode === 'embedded') return EmbeddedPython
  if (mode === 'official') return MusicSigner
  if (!getCustomSearchConfig()) throw new Error('Custom search provider is not configured')
  return MusicSigner
}

export function getSearchProviderSelection(mode = getSearchMode()): SearchProviderSelection {
  const provider = getSearchProvider(mode)
  if (mode !== 'custom') return { mode, provider }

  const config = getCustomSearchConfig()
  if (!config) throw new Error('Custom search provider is not configured')
  return {
    mode,
    provider,
    custom: Object.freeze({ ...config.custom }),
  }
}

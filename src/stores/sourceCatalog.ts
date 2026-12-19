import { musicClientsConfig } from '@/config'
import {
  createSearchSourceSnapshot,
  isOfficialBackendSourceSupported,
  mergeSourceDefinitions,
  type MusicSourceDefinition,
  type SearchSourceSnapshot,
  validateSourceDefinitions,
} from '@/services/search/sourceCatalog'
import type { SearchMode } from '@/services/search/session'

export const SOURCE_CATALOG_STORAGE_KEY = 'music_source_catalog'
export const SOURCE_CATALOG_SCHEMA_VERSION = 2
const LEGACY_MUSIC_CLIENT_STATUS_KEY = 'music_client_status'

export interface SourceCatalogModeState {
  sources: MusicSourceDefinition[]
  enabledSourceIds: string[]
}

export interface SourceCatalogState {
  schemaVersion: number
  migrationCompleted: boolean
  modes: Record<SearchMode, SourceCatalogModeState>
}

const cloneDefinitions = (values: MusicSourceDefinition[]) =>
  values.map((value) => ({
    ...value,
    displayName: { ...value.displayName },
  }))

const cloneModeState = (state: SourceCatalogModeState): SourceCatalogModeState => ({
  sources: cloneDefinitions(state.sources),
  enabledSourceIds: [...state.enabledSourceIds],
})

const cloneState = (state: SourceCatalogState): SourceCatalogState => ({
  schemaVersion: state.schemaVersion,
  migrationCompleted: state.migrationCompleted,
  modes: {
    embedded: cloneModeState(state.modes.embedded),
    official: cloneModeState(state.modes.official),
    custom: cloneModeState(state.modes.custom),
  },
})

const definitionsFromConfig = (): MusicSourceDefinition[] =>
  Object.entries(musicClientsConfig).map(([sourceId, definition]) => ({
    sourceId,
    name: definition.name,
    icon: definition.icon,
    displayName: { ...definition.displayName },
  }))

const normalizeOfficialModeState = (state: SourceCatalogModeState): SourceCatalogModeState => {
  const sources = state.sources.filter((source) => isOfficialBackendSourceSupported(source.name))
  const supportedIds = new Set(sources.map((source) => source.sourceId))
  return {
    ...state,
    sources,
    enabledSourceIds: state.enabledSourceIds.filter((sourceId) => supportedIds.has(sourceId)),
  }
}

const createModeState = (
  sources: MusicSourceDefinition[],
  enabledSourceIds: string[] = []
): SourceCatalogModeState => ({
  sources: cloneDefinitions(sources),
  enabledSourceIds: [...new Set(enabledSourceIds)],
})

export const createDefaultSourceCatalogState = (): SourceCatalogState => {
  const defaults = definitionsFromConfig()
  const officialDefaults = defaults.filter((source) =>
    isOfficialBackendSourceSupported(source.name)
  )
  return {
    schemaVersion: SOURCE_CATALOG_SCHEMA_VERSION,
    migrationCompleted: false,
    modes: {
      embedded: createModeState(defaults, ['Migu']),
      official: createModeState(officialDefaults, ['Migu']),
      custom: createModeState([]),
    },
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value))

const readStringArray = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) return null
  const result = value.filter(
    (item): item is string => typeof item === 'string' && item.trim() !== ''
  )
  return [...new Set(result.map((item) => item.trim()))]
}

const readModeState = (value: unknown, legacyCustom = false): SourceCatalogModeState | null => {
  if (!isObject(value)) return null
  let sources = validateSourceDefinitions(value.sources)
  if (legacyCustom) {
    sources = mergeSourceDefinitions(
      mergeSourceDefinitions(sources, value.remoteSnapshot ?? []),
      value.manualSources ?? []
    )
  }
  const enabledSourceIds = readStringArray(value.enabledSourceIds)
  if (!enabledSourceIds) return null
  return {
    sources,
    enabledSourceIds,
  }
}

const readPersistedState = (value: unknown): SourceCatalogState | null => {
  if (
    !isObject(value) ||
    (value.schemaVersion !== 1 && value.schemaVersion !== SOURCE_CATALOG_SCHEMA_VERSION)
  )
    return null
  if (!isObject(value.modes)) return null

  const embedded = readModeState(value.modes.embedded)
  const official = readModeState(value.modes.official)
  const custom = readModeState(value.modes.custom, value.schemaVersion === 1)
  if (!embedded || !official || !custom) return null

  return {
    schemaVersion: SOURCE_CATALOG_SCHEMA_VERSION,
    migrationCompleted: value.migrationCompleted === true,
    modes: { embedded, official: normalizeOfficialModeState(official), custom },
  }
}

const migrateLegacyEmbeddedSelection = (state: SourceCatalogState): SourceCatalogState => {
  const stored = localStorage.getItem(LEGACY_MUSIC_CLIENT_STATUS_KEY)
  if (!stored) return state

  try {
    const parsed: unknown = JSON.parse(stored)
    if (!isObject(parsed)) return state

    const enabledSourceIds = new Set(state.modes.embedded.enabledSourceIds)
    for (const source of state.modes.embedded.sources) {
      const value = parsed[source.sourceId]
      if (typeof value !== 'boolean') continue
      if (value) enabledSourceIds.add(source.sourceId)
      else enabledSourceIds.delete(source.sourceId)
    }

    return {
      ...state,
      modes: {
        ...state.modes,
        embedded: {
          ...state.modes.embedded,
          enabledSourceIds: [...enabledSourceIds],
        },
      },
    }
  } catch {
    return state
  }
}

export const loadSourceCatalogState = (): SourceCatalogState => {
  const stored = localStorage.getItem(SOURCE_CATALOG_STORAGE_KEY)
  if (stored) {
    try {
      const raw: unknown = JSON.parse(stored)
      const parsed = readPersistedState(raw)
      if (parsed) {
        const restored = cloneState(parsed)
        const rawOfficial =
          isObject(raw) && isObject(raw.modes) && isObject(raw.modes.official)
            ? raw.modes.official
            : {}
        const needsOfficialCleanup =
          (Array.isArray(rawOfficial.sources) &&
            rawOfficial.sources.length !== parsed.modes.official.sources.length) ||
          (Array.isArray(rawOfficial.enabledSourceIds) &&
            rawOfficial.enabledSourceIds.length !== parsed.modes.official.enabledSourceIds.length)
        if (
          !restored.migrationCompleted ||
          needsOfficialCleanup ||
          (isObject(raw) && raw.schemaVersion !== SOURCE_CATALOG_SCHEMA_VERSION)
        ) {
          restored.migrationCompleted = true
          try {
            saveSourceCatalogState(restored)
          } catch {
            // A failed write must not replace a valid catalog with defaults.
          }
        }
        return restored
      }
    } catch {
      // Fall through to defaults and legacy migration.
    }
  }

  const migrated = migrateLegacyEmbeddedSelection(createDefaultSourceCatalogState())
  const next = {
    ...migrated,
    migrationCompleted: true,
  }
  saveSourceCatalogState(next)
  return cloneState(next)
}

export const saveSourceCatalogState = (state: SourceCatalogState): void => {
  const next = cloneState(state)
  next.schemaVersion = SOURCE_CATALOG_SCHEMA_VERSION
  next.migrationCompleted = true
  next.modes.custom.sources = validateSourceDefinitions(next.modes.custom.sources)
  localStorage.setItem(SOURCE_CATALOG_STORAGE_KEY, JSON.stringify(next))
}

export const loadSearchSourceSnapshot = (mode: SearchMode): SearchSourceSnapshot => {
  const state = loadSourceCatalogState()
  const modeState = state.modes[mode]
  return createSearchSourceSnapshot(mode, modeState.sources, modeState.enabledSourceIds)
}

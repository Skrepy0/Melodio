import { musicClientsConfig } from '@/config'
import type { SearchMode } from '@/services/search/session'

export interface MusicSourceDefinition {
  sourceId: string
  name: string
  icon: string
  displayName: {
    'zh-CN': string
    'en-US': string
  }
}

export interface SearchSourceSnapshot {
  mode: SearchMode
  targetVersion: number
  sources: ReadonlyArray<{
    sourceId: string
    name: string
  }>
  enabledSourceIds: ReadonlyArray<string>
}

export type EmbeddedSourceStatus =
  | 'declared'
  | 'adapted'
  | 'verified-search'
  | 'verified-media'
  | 'unavailable'

export interface EmbeddedSourceCapability {
  status: EmbeddedSourceStatus
  reason: string
}

const VERIFIED_MEDIA_REASONS: Record<string, string> = {
  Migu: 'Embedded Migu verified on the Android production APK: search, full media download, and MediaPlayer playback.',
  FiveSing:
    'Embedded FiveSing verified on the Android production APK: search, full media download, and MediaPlayer playback.',
}

// Mirrors Melodio-Backend app/schemas/client.py MusicClient for building the
// official settings catalog. Search requests are not checked against this list:
// the official provider receives the selected names directly.
const OFFICIAL_BACKEND_MUSIC_CLIENTS = new Set([
  'BilibiliMusicClient',
  'BodianMusicClient',
  'KugouMusicClient',
  'KuwoMusicClient',
  'MiguMusicClient',
  'NeteaseMusicClient',
  'QianqianMusicClient',
  'QQMusicClient',
  'AppleMusicClient',
  'JooxMusicClient',
  'QobuzMusicClient',
  'SunoMusicClient',
  'MyFreeMP3MusicClient',
  'TuneHubMusicClient',
  'XiaoBaiMusicClient',
  'FangpiMusicClient',
  'GequbaoMusicClient',
  'GequhaiMusicClient',
  'MituMusicClient',
  'ZhuolinMusicClient',
  'TwoT58MusicClient',
])

export const isOfficialBackendSourceSupported = (name: string): boolean =>
  OFFICIAL_BACKEND_MUSIC_CLIENTS.has(name)

// Every source declared in src/config.ts is routed through the pinned musicdl
// 2.13.4 generic runtime. Only Migu and FiveSing have device evidence; the rest
// are selectable and isolated per source so upstream failures are skipped.
export const EMBEDDED_SOURCE_CAPABILITIES: Record<string, EmbeddedSourceCapability> =
  Object.fromEntries(
    Object.keys(musicClientsConfig).map((sourceId): [string, EmbeddedSourceCapability] => {
      const verifiedReason = VERIFIED_MEDIA_REASONS[sourceId]
      return verifiedReason
        ? [sourceId, { status: 'verified-media', reason: verifiedReason }]
        : [
            sourceId,
            {
              status: 'adapted',
              reason:
                'Routed through embedded musicdl 2.13.4 without device verification; failures are skipped per source.',
            },
          ]
    })
  )

export const isEmbeddedSourceExecutable = (sourceId: string): boolean => {
  const status = EMBEDDED_SOURCE_CAPABILITIES[sourceId]?.status
  return status === 'adapted' || status === 'verified-search' || status === 'verified-media'
}

type UnknownRecord = Record<string, unknown>
export const SOURCE_TEXT_MAX_LENGTH = 128
export const SOURCE_ICON_MAX_LENGTH = 256

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const hasControlCharacter = (value: string): boolean =>
  [...value].some((character) => {
    const code = character.charCodeAt(0)
    return code < 0x20 || code === 0x7f
  })

const normalizeText = (value: unknown, field: string, maxLength: number): string => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Invalid music source ${field}`)
  }
  const normalized = value.trim()
  if (hasControlCharacter(normalized)) {
    throw new Error(`Invalid music source ${field}: control character is not allowed`)
  }
  if (normalized.length > maxLength) {
    throw new Error(`Invalid music source ${field}: length exceeds ${maxLength}`)
  }
  return normalized
}

const requiredText = (value: unknown, field: string): string =>
  normalizeText(value, field, SOURCE_TEXT_MAX_LENGTH)

const optionalText = (value: unknown, field: string, maxLength: number): string => {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') {
    throw new Error(`Invalid music source ${field}`)
  }
  const normalized = value.trim()
  if (hasControlCharacter(normalized)) {
    throw new Error(`Invalid music source ${field}: control character is not allowed`)
  }
  if (normalized.length > maxLength) {
    throw new Error(`Invalid music source ${field}: length exceeds ${maxLength}`)
  }
  return normalized
}

export const normalizeMusicSourceDefinition = (value: unknown): MusicSourceDefinition => {
  if (!isRecord(value) || !isRecord(value.displayName)) {
    throw new Error('Invalid music source definition')
  }

  return {
    sourceId: requiredText(value.sourceId, 'sourceId'),
    name: requiredText(value.name, 'name'),
    icon: optionalText(value.icon, 'icon', SOURCE_ICON_MAX_LENGTH),
    displayName: {
      'zh-CN': requiredText(value.displayName['zh-CN'], 'displayName.zh-CN'),
      'en-US': requiredText(value.displayName['en-US'], 'displayName.en-US'),
    },
  }
}

export const validateSourceDefinitions = (values: unknown): MusicSourceDefinition[] => {
  if (!Array.isArray(values)) {
    throw new Error('Music source definitions must be an array')
  }

  const normalized = values.map(normalizeMusicSourceDefinition)
  const sourceIds = new Set<string>()
  const names = new Set<string>()

  for (const definition of normalized) {
    if (sourceIds.has(definition.sourceId)) {
      throw new Error(`Duplicate music sourceId: ${definition.sourceId}`)
    }
    if (names.has(definition.name)) {
      throw new Error(`Duplicate music source name: ${definition.name}`)
    }
    sourceIds.add(definition.sourceId)
    names.add(definition.name)
  }

  return normalized
}

export const mergeSourceDefinitions = (
  existingValues: unknown,
  incomingValues: unknown
): MusicSourceDefinition[] => {
  const existing = validateSourceDefinitions(existingValues)
  const incoming = validateSourceDefinitions(incomingValues)
  const ids = new Set(existing.map((definition) => definition.sourceId))
  const names = new Set(existing.map((definition) => definition.name))
  const merged = [
    ...existing,
    ...incoming.filter(
      (definition) => !ids.has(definition.sourceId) && !names.has(definition.name)
    ),
  ]

  return validateSourceDefinitions(merged)
}

export const addSource = (values: unknown, candidate: unknown): MusicSourceDefinition[] =>
  validateSourceDefinitions([...validateSourceDefinitions(values), candidate])

export const updateSource = (
  values: unknown,
  originalSourceId: string,
  candidate: unknown
): MusicSourceDefinition[] => {
  const normalized = validateSourceDefinitions(values)
  const sourceId = requiredText(originalSourceId, 'sourceId')
  const index = normalized.findIndex((source) => source.sourceId === sourceId)
  if (index < 0) {
    throw new Error(`Music source not found: ${sourceId}`)
  }

  const next = [...normalized]
  next[index] = normalizeMusicSourceDefinition(candidate)
  return validateSourceDefinitions(next)
}

export const removeSource = (values: unknown, sourceId: string): MusicSourceDefinition[] => {
  const normalized = validateSourceDefinitions(values)
  const normalizedSourceId = requiredText(sourceId, 'sourceId')
  return normalized.filter((source) => source.sourceId !== normalizedSourceId)
}

const normalizeSearchSource = (
  value: Pick<MusicSourceDefinition, 'sourceId' | 'name'>
): { sourceId: string; name: string } => {
  const sourceId = requiredText(value.sourceId, 'sourceId')
  const name = requiredText(value.name, 'name')
  return { sourceId, name }
}

export const createSearchSourceSnapshot = (
  mode: SearchMode,
  values: Array<Pick<MusicSourceDefinition, 'sourceId' | 'name'>>,
  enabledSourceIds: string[],
  targetVersion = 1
): SearchSourceSnapshot => {
  const normalized = values.map(normalizeSearchSource)
  const sourceIds = new Set<string>()
  const names = new Set<string>()

  for (const source of normalized) {
    if (sourceIds.has(source.sourceId)) {
      throw new Error(`Duplicate search sourceId: ${source.sourceId}`)
    }
    if (names.has(source.name)) {
      throw new Error(`Duplicate search source name: ${source.name}`)
    }
    sourceIds.add(source.sourceId)
    names.add(source.name)
  }

  const executable =
    mode === 'embedded'
      ? normalized.filter((source) => isEmbeddedSourceExecutable(source.sourceId))
      : normalized
  const executableIds = new Set(executable.map((source) => source.sourceId))
  const enabled = [
    ...new Set(
      enabledSourceIds
        .filter((sourceId) => typeof sourceId === 'string')
        .map((sourceId) => sourceId.trim())
        .filter((sourceId) => executableIds.has(sourceId))
    ),
  ]
  const enabledSet = new Set(enabled)
  const sources = executable
    .filter((source) => enabledSet.has(source.sourceId))
    .map((source) => Object.freeze({ ...source }))

  return Object.freeze({
    mode,
    targetVersion,
    sources: Object.freeze(sources),
    enabledSourceIds: Object.freeze(enabled),
  })
}

export const cloneSearchSourceSnapshot = (snapshot: SearchSourceSnapshot): SearchSourceSnapshot =>
  createSearchSourceSnapshot(
    snapshot.mode,
    snapshot.sources.map((source) => ({ ...source })),
    [...snapshot.enabledSourceIds],
    snapshot.targetVersion
  )

import {
  validateSourceDefinitions,
  type MusicSourceDefinition,
} from '@/services/search/sourceCatalog'

export interface SourceDiscoveryResponse {
  sources: MusicSourceDefinition[]
}

export const normalizeSourceDiscoveryResponse = (value: unknown): MusicSourceDefinition[] => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid source discovery response')
  }

  const sources = (value as { sources?: unknown }).sources
  if (!Array.isArray(sources)) {
    throw new Error('Invalid source discovery response')
  }

  return validateSourceDefinitions(sources)
}

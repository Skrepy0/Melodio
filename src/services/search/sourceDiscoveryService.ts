import type { MusicSignerPlugin, SourceDiscoveryResult } from '@/plugins/music-signer/definitions'
import { MusicSigner } from '@/stores/native'
import { getCustomSearchConfig } from '@/services/search/customConfig'
import { normalizeSourceDiscoveryResponse } from '@/services/search/sourceDiscovery'
import type { MusicSourceDefinition } from '@/services/search/sourceCatalog'

let requestSequence = 0

type SourceDiscoveryProvider = Pick<MusicSignerPlugin, 'discoverSources'>

const isSameCustomTarget = (
  left: NonNullable<ReturnType<typeof getCustomSearchConfig>>['custom'] | null,
  right: NonNullable<ReturnType<typeof getCustomSearchConfig>>['custom']
): boolean =>
  left !== null &&
  left.adapterId === right.adapterId &&
  left.baseUrl === right.baseUrl &&
  left.secretRef === right.secretRef &&
  left.allowInsecureHttp === right.allowInsecureHttp

export interface NormalizedSourceDiscoveryResult extends Omit<SourceDiscoveryResult, 'sources'> {
  sources: MusicSourceDefinition[]
}

export async function fetchCustomSourceDefinitions(
  provider: SourceDiscoveryProvider = MusicSigner
): Promise<NormalizedSourceDiscoveryResult> {
  const config = getCustomSearchConfig()
  if (!config) {
    throw new Error('Custom search provider is not configured')
  }

  const requestId = `${Date.now()}-${++requestSequence}`
  const custom = Object.freeze({ ...config.custom })
  const result = await provider.discoverSources({ requestId, custom })

  if (!result || result.requestId !== requestId) {
    throw new Error('Stale source discovery response')
  }
  if (!isSameCustomTarget(getCustomSearchConfig()?.custom ?? null, custom)) {
    throw new Error('Stale source discovery response')
  }
  if (result.status === 'unsupported') {
    throw new Error('Backend source discovery is not supported')
  }
  if (result.status === 'cancelled') {
    throw new Error('Source discovery cancelled')
  }

  return {
    requestId,
    status: result.status,
    sources: normalizeSourceDiscoveryResponse({ sources: result.sources }),
  }
}

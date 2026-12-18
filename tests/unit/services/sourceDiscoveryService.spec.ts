import { beforeEach, describe, expect, it, vi } from 'vitest'

import { saveCustomSearchConfig } from '@/services/search/customConfig'
import { fetchCustomSourceDefinitions } from '@/services/search/sourceDiscoveryService'

describe('custom source discovery service', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('uses the stored custom target and normalizes a successful snapshot', async () => {
    saveCustomSearchConfig({
      baseUrl: 'https://custom.example.test/',
      secretRef: 'custom-search-secret-v1',
      allowInsecureHttp: false,
    })
    const discoverSources = vi.fn(async (options) => {
      expect(Object.isFrozen(options.custom)).toBe(true)
      expect(options.custom.baseUrl).toBe('https://custom.example.test')
      return {
        requestId: options.requestId,
        status: 'succeeded' as const,
        sources: [
          {
            sourceId: 'Migu',
            name: 'MiguMusicClient',
            icon: '',
            displayName: { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' },
          },
        ],
      }
    })

    const result = await fetchCustomSourceDefinitions({ discoverSources })

    expect(discoverSources).toHaveBeenCalledOnce()
    expect(result.sources[0].sourceId).toBe('Migu')
  })

  it('rejects a response that belongs to an older discovery request', async () => {
    saveCustomSearchConfig({
      baseUrl: 'https://custom.example.test',
      secretRef: 'custom-search-secret-v1',
      allowInsecureHttp: false,
    })

    await expect(
      fetchCustomSourceDefinitions({
        discoverSources: async () => ({
          requestId: 'stale-request',
          status: 'succeeded' as const,
          sources: [],
        }),
      })
    ).rejects.toThrow('Stale source discovery response')
  })

  it('rejects a response when the custom target changes in flight', async () => {
    saveCustomSearchConfig({
      baseUrl: 'https://custom.example.test',
      secretRef: 'custom-search-secret-v1',
      allowInsecureHttp: false,
    })

    const discoverSources = vi.fn(async (options) => {
      saveCustomSearchConfig({
        baseUrl: 'https://changed.example.test',
        secretRef: 'custom-search-secret-v2',
        allowInsecureHttp: false,
      })
      return {
        requestId: options.requestId,
        status: 'succeeded' as const,
        sources: [],
      }
    })

    await expect(fetchCustomSourceDefinitions({ discoverSources })).rejects.toThrow(
      'Stale source discovery response'
    )
  })
})

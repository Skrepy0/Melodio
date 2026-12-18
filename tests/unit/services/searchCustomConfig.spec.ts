import { beforeEach, describe, expect, it } from 'vitest'
import {
  CUSTOM_SEARCH_CONFIG_KEY,
  getCustomSearchConfig,
  isCustomSearchConfigured,
  normalizeCustomBaseUrl,
  saveCustomSearchConfig,
} from '@/services/search/customConfig'

describe('custom search configuration', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('accepts an HTTPS root URL and normalizes its trailing slash', () => {
    expect(normalizeCustomBaseUrl('https://search.example.test/')).toBe(
      'https://search.example.test'
    )
  })

  it('allows HTTP only when explicitly enabled', () => {
    expect(() => normalizeCustomBaseUrl('http://192.168.1.20:8000', false)).toThrow(
      'HTTPS is required'
    )
    expect(normalizeCustomBaseUrl('http://192.168.1.20:8000', true)).toBe(
      'http://192.168.1.20:8000'
    )
  })

  it('rejects credentials, query strings, fragments, and path prefixes', () => {
    for (const value of [
      'https://user:pass@example.test',
      'https://example.test?token=secret',
      'https://example.test/#fragment',
      'https://example.test/api',
    ]) {
      expect(() => normalizeCustomBaseUrl(value, true)).toThrow()
    }
  })

  it('persists only a versioned config with a secret reference', () => {
    saveCustomSearchConfig({
      baseUrl: 'https://search.example.test/',
      secretRef: 'custom-search-secret-v1',
      allowInsecureHttp: false,
    })

    expect(localStorage.getItem(CUSTOM_SEARCH_CONFIG_KEY)).toBe(
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://search.example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    expect(localStorage.getItem(CUSTOM_SEARCH_CONFIG_KEY)).not.toContain('plain-secret')
  })

  it('returns null and disables custom when the stored shape is invalid', () => {
    localStorage.setItem(
      CUSTOM_SEARCH_CONFIG_KEY,
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'unknown',
          baseUrl: 'https://example.test',
          secretRef: 'ref',
          allowInsecureHttp: false,
        },
      })
    )

    expect(getCustomSearchConfig()).toBeNull()
    expect(isCustomSearchConfigured()).toBe(false)
  })
})

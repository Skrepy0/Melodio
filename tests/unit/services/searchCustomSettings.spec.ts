import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockMethod, resetPlugins } from '../helpers/capacitor'
import {
  clearCustomSearchSettings,
  getCustomSearchConfig,
  saveCustomSearchSettings,
} from '@/services/search/customConfig'

describe('custom search settings', () => {
  beforeEach(() => {
    localStorage.clear()
    resetPlugins()
    vi.restoreAllMocks()
  })

  it('validates the URL before saving a replacement secret', async () => {
    const save = mockMethod('SearchCredentials', 'saveCustomSecret')

    await expect(
      saveCustomSearchSettings({
        baseUrl: 'http://example.test',
        secret: 'new-secret',
        allowInsecureHttp: false,
      })
    ).rejects.toThrow('HTTPS is required')
    expect(save).not.toHaveBeenCalled()
    expect(getCustomSearchConfig()).toBeNull()
  })

  it('preserves the existing secret reference when the secret field is blank', async () => {
    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://old.example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const save = mockMethod('SearchCredentials', 'saveCustomSecret')

    await expect(
      saveCustomSearchSettings({
        baseUrl: 'https://new.example.test/',
        secret: '',
        allowInsecureHttp: false,
      })
    ).resolves.toMatchObject({
      custom: {
        baseUrl: 'https://new.example.test',
        secretRef: 'custom-search-secret-v1',
      },
    })
    expect(save).not.toHaveBeenCalled()
  })

  it('clears the native secret before removing its local reference', async () => {
    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const clear = mockMethod('SearchCredentials', 'clearSecret', async () => undefined)

    await clearCustomSearchSettings()

    expect(clear).toHaveBeenCalledWith({ secretRef: 'custom-search-secret-v1' })
    expect(getCustomSearchConfig()).toBeNull()
  })
})

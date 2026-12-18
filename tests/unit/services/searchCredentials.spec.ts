import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockMethod, resetPlugins } from '../helpers/capacitor'
import {
  clearCustomSearchSecret,
  saveCustomSearchSecret,
} from '@/services/search/customCredentials'

describe('custom search credentials', () => {
  beforeEach(() => {
    resetPlugins()
  })

  it('stores a custom secret through the native credential bridge', async () => {
    const save = mockMethod('SearchCredentials', 'saveCustomSecret', async () => ({
      secretRef: 'custom-search-secret-v1',
    }))

    await expect(saveCustomSearchSecret('  private-secret  ')).resolves.toBe(
      'custom-search-secret-v1'
    )
    expect(save).toHaveBeenCalledWith({ secret: 'private-secret' })
  })

  it('rejects empty secrets before crossing the native boundary', async () => {
    const save = mockMethod('SearchCredentials', 'saveCustomSecret')

    await expect(saveCustomSearchSecret('  ')).rejects.toThrow('Secret is required')
    expect(save).not.toHaveBeenCalled()
  })

  it('clears a secret by reference', async () => {
    const clear = mockMethod('SearchCredentials', 'clearSecret', async () => undefined)

    await clearCustomSearchSecret('custom-search-secret-v1')
    expect(clear).toHaveBeenCalledWith({ secretRef: 'custom-search-secret-v1' })
  })
})

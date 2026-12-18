import {
  clearCustomSearchSecret,
  saveCustomSearchSecret,
} from '@/services/search/customCredentials'

export const CUSTOM_SEARCH_CONFIG_KEY = 'searchCustomConfig'
export const CUSTOM_SEARCH_SCHEMA_VERSION = 1 as const
export const CUSTOM_SEARCH_ADAPTER_ID = 'melodio-v1' as const

export interface CustomSearchConfig {
  schemaVersion: typeof CUSTOM_SEARCH_SCHEMA_VERSION
  mode: 'custom'
  custom: {
    adapterId: typeof CUSTOM_SEARCH_ADAPTER_ID
    baseUrl: string
    secretRef: string
    allowInsecureHttp: boolean
  }
}

export interface CustomSearchConfigInput {
  baseUrl: string
  secretRef: string
  allowInsecureHttp: boolean
}

export interface CustomSearchSettingsInput {
  baseUrl: string
  secret: string
  allowInsecureHttp: boolean
}

export function normalizeCustomBaseUrl(value: string, allowInsecureHttp = false): string {
  const trimmed = value.trim()
  if (!trimmed) {
    throw new Error('Base URL is required')
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error('Base URL must be a valid absolute URL')
  }

  if (url.protocol !== 'https:' && !(allowInsecureHttp && url.protocol === 'http:')) {
    throw new Error('HTTPS is required')
  }
  if (url.username || url.password) {
    throw new Error('Base URL must not contain credentials')
  }
  if (url.search || url.hash) {
    throw new Error('Base URL must not contain a query or fragment')
  }
  if (url.pathname !== '' && url.pathname !== '/') {
    throw new Error('Base URL must point to the server root')
  }

  return url.origin
}

export function saveCustomSearchConfig(input: CustomSearchConfigInput): CustomSearchConfig {
  if (!input.secretRef.trim()) {
    throw new Error('Secret reference is required')
  }

  const config: CustomSearchConfig = {
    schemaVersion: CUSTOM_SEARCH_SCHEMA_VERSION,
    mode: 'custom',
    custom: {
      adapterId: CUSTOM_SEARCH_ADAPTER_ID,
      baseUrl: normalizeCustomBaseUrl(input.baseUrl, input.allowInsecureHttp),
      secretRef: input.secretRef.trim(),
      allowInsecureHttp: input.allowInsecureHttp,
    },
  }
  localStorage.setItem(CUSTOM_SEARCH_CONFIG_KEY, JSON.stringify(config))
  return config
}

export async function saveCustomSearchSettings(
  input: CustomSearchSettingsInput
): Promise<CustomSearchConfig> {
  const baseUrl = normalizeCustomBaseUrl(input.baseUrl, input.allowInsecureHttp)
  const existing = getCustomSearchConfig()
  let secretRef = existing?.custom.secretRef ?? ''

  if (input.secret.trim()) {
    secretRef = await saveCustomSearchSecret(input.secret)
  }
  if (!secretRef) {
    throw new Error('Secret is required')
  }

  return saveCustomSearchConfig({
    baseUrl,
    secretRef,
    allowInsecureHttp: input.allowInsecureHttp,
  })
}

export async function clearCustomSearchSettings(): Promise<void> {
  const existing = getCustomSearchConfig()
  if (existing) {
    await clearCustomSearchSecret(existing.custom.secretRef)
  }
  clearCustomSearchConfig()
}

function isStoredConfig(value: unknown): value is CustomSearchConfig {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<CustomSearchConfig>
  const custom = candidate.custom
  return (
    candidate.schemaVersion === CUSTOM_SEARCH_SCHEMA_VERSION &&
    candidate.mode === 'custom' &&
    !!custom &&
    custom.adapterId === CUSTOM_SEARCH_ADAPTER_ID &&
    typeof custom.baseUrl === 'string' &&
    typeof custom.secretRef === 'string' &&
    custom.secretRef.trim().length > 0 &&
    typeof custom.allowInsecureHttp === 'boolean' &&
    (() => {
      try {
        normalizeCustomBaseUrl(custom.baseUrl, custom.allowInsecureHttp)
        return true
      } catch {
        return false
      }
    })()
  )
}

export function getCustomSearchConfig(): CustomSearchConfig | null {
  const raw = localStorage.getItem(CUSTOM_SEARCH_CONFIG_KEY)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isStoredConfig(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function isCustomSearchConfigured(): boolean {
  return getCustomSearchConfig() !== null
}

export function clearCustomSearchConfig(): void {
  localStorage.removeItem(CUSTOM_SEARCH_CONFIG_KEY)
}

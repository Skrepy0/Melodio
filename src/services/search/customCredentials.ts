import { SearchCredentials } from '@/stores/native'

export async function saveCustomSearchSecret(secret: string): Promise<string> {
  const normalized = secret.trim()
  if (!normalized) {
    throw new Error('Secret is required')
  }

  const result = await SearchCredentials.saveCustomSecret({ secret: normalized })
  if (!result.secretRef?.trim()) {
    throw new Error('Native credential store returned an empty secret reference')
  }
  return result.secretRef
}

export async function clearCustomSearchSecret(secretRef: string): Promise<void> {
  const normalized = secretRef.trim()
  if (!normalized) return
  await SearchCredentials.clearSecret({ secretRef: normalized })
}

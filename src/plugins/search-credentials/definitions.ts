export interface SearchCredentialsPlugin {
  saveCustomSecret(options: { secret: string }): Promise<{ secretRef: string }>
  clearSecret(options: { secretRef: string }): Promise<void>
}

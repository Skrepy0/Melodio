import type { PluginListenerHandle } from '@capacitor/core'

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'current'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'interrupted'
  | 'error'

export interface UpdateStatus {
  status: UpdatePhase
  currentVersion: string
  currentVersionCode: number
  release?: {
    version: string
    versionCode: number
    notes: string
    size: number
    releaseUrl: string
  }
  downloadedBytes: number
  totalBytes: number
  errorCode?: string
}

export interface AppUpdaterPlugin {
  getStatus(): Promise<UpdateStatus>
  checkForUpdate(): Promise<UpdateStatus>
  downloadUpdate(): Promise<UpdateStatus>
  cancelDownload(): Promise<UpdateStatus>
  installUpdate(): Promise<{ status: 'permissionRequired' | 'installerOpened' }>
  openInstallSettings(): Promise<void>
  addListener(
    event: 'updateStatus',
    callback: (state: UpdateStatus) => void
  ): Promise<PluginListenerHandle>
}

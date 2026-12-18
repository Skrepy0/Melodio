import { OnlineSong } from '@/utils/interface'
import { PluginListenerHandle } from '@capacitor/core'

export type RemoteSearchMode = 'official' | 'custom'

export interface CustomSearchRequestConfig {
  adapterId: 'melodio-v1'
  baseUrl: string
  secretRef: string
  allowInsecureHttp: boolean
}

export interface MusicSearchOptions {
  requestId: string
  keyword: string
  clients: string[]
  limit: number
  eachSongTimeOut: number
  totalTimeOut?: number
  mode?: RemoteSearchMode
  custom?: CustomSearchRequestConfig
}

export interface SourceDiscoveryOptions {
  requestId: string
  custom: CustomSearchRequestConfig
  totalTimeOut?: number
}

export type SourceDiscoveryStatus = 'succeeded' | 'unsupported' | 'cancelled'

export interface SourceDiscoveryResult {
  requestId: string
  status: SourceDiscoveryStatus
  sources: unknown[]
}

export interface PartialResult {
  requestId: string
  source: string
  items: OnlineSong[]
}

export interface MusicSignerPlugin {
  search(
    options: MusicSearchOptions
  ): Promise<{ status: 'done' | 'stopped' | 'cancelled'; requestId: string }>
  cancelSearch(options: { requestId: string }): Promise<void>
  discoverSources(options: SourceDiscoveryOptions): Promise<SourceDiscoveryResult>
  cancelSourceDiscovery(options: { requestId: string }): Promise<void>
  /**
   * 添加事件监听器。
   * @param eventName - 事件名称，支持 'searchPartial' 和 'searchDone'
   * @param listener - 回调函数
   */
  addListener(
    eventName: 'searchPartial',
    listener: (data: PartialResult) => void
  ): Promise<PluginListenerHandle> & PluginListenerHandle

  addListener(
    eventName: 'searchDone',
    listener: () => void
  ): Promise<PluginListenerHandle> & PluginListenerHandle

  /**
   * 移除所有监听器（通常由框架自动处理）。
   */
  removeAllListeners(): Promise<void>
}

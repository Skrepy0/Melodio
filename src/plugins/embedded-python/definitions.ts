import type { PluginListenerHandle } from '@capacitor/core'
import type { MusicSearchOptions, PartialResult } from '@/plugins/music-signer/definitions'

export interface EmbeddedSourceState {
  source: string
  state: 'succeeded' | 'empty' | 'failed' | 'timed-out' | 'skipped'
}

export interface EmbeddedPythonPlugin {
  addListener(
    eventName: 'searchPartial',
    listener: (data: PartialResult) => void
  ): Promise<PluginListenerHandle>
  runtimeInfo(): Promise<{ value: string }>
  search(
    options: Omit<MusicSearchOptions, 'eachSongTimeOut'> & { eachSongTimeOut?: number }
  ): Promise<{
    requestId: string
    status: 'done' | 'cancelled'
    sources?: EmbeddedSourceState[]
  }>
  cancelSearch(options: { requestId: string }): Promise<void>
}

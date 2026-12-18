import { OnlineSong } from '@/utils/interface'
import { defineStore } from 'pinia'
import { onScopeDispose, ref } from 'vue'
import type { PluginListenerHandle } from '@capacitor/core'
import type { EmbeddedSourceState } from '@/plugins/embedded-python/definitions'
import { createSearchSession, type SearchOutcome } from '@/services/search/session'
import { getSearchProviderSelection, type SearchProvider } from '@/services/search/provider'
import type { SearchMode } from '@/services/search/session'
import {
  cloneSearchSourceSnapshot,
  type SearchSourceSnapshot,
} from '@/services/search/sourceCatalog'

import { parseSearchError } from '@/utils/functions'

let requestSequence = 0

export const useSearchStore = defineStore('search', () => {
  // 搜索
  const searchKeyword = ref<string>('')

  const searchResults = ref<OnlineSong[]>([])

  const searchHistory = ref<string[]>([])
  initSearchHistory()

  const isLoading = ref(false)

  const searchError = ref<string | null>(null)

  const hasSearched = ref(false)

  const searchOutcome = ref<SearchOutcome | null>(null)
  let active: { requestId: string; cancel: () => void } | null = null

  const addUniqueSongs = (newSongs: OnlineSong[]) => {
    const key = (song: OnlineSong) => JSON.stringify([song.source, song.identifier])
    const existingIds = new Set(searchResults.value.map(key))
    const toAdd = newSongs.filter((song) => {
      if (existingIds.has(key(song))) return false
      existingIds.add(key(song))
      return true
    })
    if (toAdd.length) {
      searchResults.value = [...searchResults.value, ...toAdd]
    }
  }

  const pushSearchHistory = (keyword: string) => {
    const normalized = keyword.trim()
    if (!normalized) return
    const next = [normalized, ...searchHistory.value.filter((item) => item !== normalized)].slice(
      0,
      20
    )
    searchHistory.value = next
    localStorage.setItem('searchHistory', JSON.stringify(next))
  }

  const removeSearchHistoryItem = (keyword: string) => {
    const next = searchHistory.value.filter((item) => item !== keyword)
    searchHistory.value = next
    localStorage.setItem('searchHistory', JSON.stringify(next))
  }

  const clearSearchHistory = () => {
    searchHistory.value = []
    localStorage.setItem('searchHistory', JSON.stringify([]))
  }

  const cleanupSearch = () => {
    active?.cancel()
  }
  onScopeDispose(cleanupSearch)

  const search = async (
    keyword: string,
    clients: string[],
    limit: number,
    eachSongTimeOut: number,
    totalTimeOut: number,
    t: any,
    sourceSnapshot?: SearchSourceSnapshot
  ) => {
    // 如果已有搜索进行中，先取消
    cleanupSearch()

    const requestId = `${Date.now()}-${++requestSequence}`
    const frozenSnapshot = sourceSnapshot ? cloneSearchSourceSnapshot(sourceSnapshot) : null
    const frozenClients = frozenSnapshot
      ? frozenSnapshot.sources.map((source) => source.name)
      : [...new Set(clients)]
    const session = createSearchSession(requestId, frozenClients)
    const listeners: PluginListenerHandle[] = []
    let stop!: (reason: 'cancelled' | 'timed-out') => void
    const stopped = new Promise<'cancelled' | 'timed-out'>((resolve) => {
      stop = resolve
    })
    let provider: SearchProvider | null = null
    let providerMode: SearchMode | null = null
    const cancelNative = () => {
      if (!provider) return
      void provider.cancelSearch({ requestId }).catch(() => {})
    }
    const finish = (
      reason: 'completed' | 'failed' | 'cancelled' | 'timed-out',
      pendingState?: 'succeeded' | 'empty' | 'skipped'
    ) => {
      const terminal = session.finish(reason, pendingState)
      if (active?.requestId === requestId) {
        searchOutcome.value = terminal.outcome
        isLoading.value = false
        active = null
      }
      clearTimeout(timer)
      listeners.splice(0).forEach((handle) => {
        void handle.remove().catch(() => {})
      })
      return terminal
    }
    const stopAtDeadline = () => {
      // The session itself keeps already-streamed sources successful and
      // reports timed-out only for sources that never delivered a song.
      finish('timed-out')
    }
    active = {
      requestId,
      cancel: () => {
        finish('cancelled')
        stop('cancelled')
        cancelNative()
      },
    }
    const timer = setTimeout(() => {
      if (active?.requestId !== requestId) return
      if (session.items.length === 0) {
        searchError.value = t('search.error.network.timeout')
      }
      stopAtDeadline()
      stop('timed-out')
      cancelNative()
    }, totalTimeOut * 1000)

    // 重置状态
    searchResults.value = []
    searchError.value = null
    searchOutcome.value = null
    isLoading.value = true
    hasSearched.value = true
    pushSearchHistory(keyword)

    try {
      const selection = getSearchProviderSelection(frozenSnapshot?.mode)
      provider = selection.provider
      providerMode = selection.mode
      const listener = await provider.addListener('searchPartial', (data) => {
        if (active?.requestId !== requestId || data.requestId !== requestId) return
        session.add(data.requestId, data.source, Array.isArray(data.items) ? data.items : [])
        searchResults.value = [...session.items]
      })
      if (active?.requestId !== requestId) {
        await listener.remove()
        return
      }
      listeners.push(listener)

      const requestOptions = {
        requestId,
        keyword,
        clients: frozenClients,
        limit,
        eachSongTimeOut,
        totalTimeOut,
        ...(selection.mode === 'custom' ? { mode: selection.mode, custom: selection.custom } : {}),
      }
      const result = await Promise.race([
        provider.search(requestOptions).then((result) => {
          const status = (result as { status?: string } | undefined)?.status
          const embeddedResult = result as { sources?: EmbeddedSourceState[] } | undefined
          if (selection.mode === 'embedded' && Array.isArray(embeddedResult?.sources)) {
            for (const sourceState of embeddedResult.sources) {
              if (
                typeof sourceState?.source === 'string' &&
                typeof sourceState?.state === 'string'
              ) {
                session.setSource(requestId, sourceState.source, sourceState.state)
              }
            }
          }
          return status === 'cancelled'
            ? ('cancelled' as const)
            : status === 'stopped'
              ? ('timed-out' as const)
              : ('completed' as const)
        }),
        stopped,
      ])
      finish(
        result,
        result === 'completed'
          ? providerMode === 'embedded'
            ? session.items.length
              ? 'succeeded'
              : 'empty'
            : 'skipped'
          : undefined
      )
    } catch (e: any) {
      if (active?.requestId !== requestId) return
      const parsedError = parseSearchError(e)
      const errorMsg = e?.message || String(e)
      const isTransportTimeout =
        parsedError.code === -1 && /\btime(?:d)?[ -]?out(?:ed)?\b/i.test(errorMsg)

      // A late transport timeout after songs were delivered is just the end
      // of the stream budget. Keep the rows and finish without a timeout error.
      if (isTransportTimeout && session.items.length > 0) {
        stopAtDeadline()
        stop('timed-out')
        cancelNative()
        return
      }

      if (parsedError.code === -1) {
        if (errorMsg.includes('Missing keyword')) {
          searchError.value = t('search.error.no_keyword')
        } else if (errorMsg.includes('stream was reset: CANCEL')) {
          finish('cancelled')
          return
        } else {
          searchError.value = t('search.error.network.no_network') + `\n${e.toString()}`
        }
      } else if (
        parsedError.body &&
        typeof parsedError.body === 'object' &&
        parsedError.body.code === 1001
      ) {
        const clientName = parsedError.body.msg?.split(': ')?.[1] || ''
        searchError.value = t('search.error.backend.music_client', { music_client: clientName })
      } else if (
        errorMsg.includes('Invalid signature') ||
        parsedError.body?.detail === 'Invalid signature'
      ) {
        searchError.value = t('search.error.backend.sign') + `\n${e.toString()}`
      } else if (parsedError.code >= 500 && parsedError.code < 600) {
        searchError.value = t('search.error.backend.server') + `\n${e.toString()}`
      } else if (parsedError.code >= 400 && parsedError.code < 500) {
        const isTimeout =
          errorMsg.includes('timeout') || errorMsg.includes('Timeout') || e?.code === 'ECONNABORTED'
        searchError.value = isTimeout
          ? t('search.error.network.timeout')
          : t('search.error.client') + `\n${e.toString()}`
      } else {
        searchError.value = t('search.error.unknown') + `\n${e.toString()}`
      }
      console.error(e)
      finish('failed')
    } finally {
      if (active?.requestId === requestId) {
        finish(
          'completed',
          providerMode === 'embedded' ? (session.items.length ? 'succeeded' : 'empty') : 'skipped'
        )
      }
    }
  }

  const resetSearch = () => {
    searchError.value = null
    isLoading.value = false
    hasSearched.value = false
    cleanupSearch()
  }

  function initSearchHistory() {
    const obj = localStorage.getItem('searchHistory')
    if (!obj) return
    try {
      const parsed = JSON.parse(obj)
      if (Array.isArray(parsed)) searchHistory.value = parsed
      else if (Array.isArray(parsed?.data)) searchHistory.value = parsed.data
      searchHistory.value = searchHistory.value.filter((item) => typeof item === 'string')
    } catch (e) {
      console.error(e)
    }
  }
  return {
    searchKeyword,
    searchResults,
    searchHistory,
    isLoading,
    searchError,
    searchOutcome,
    hasSearched,
    addUniqueSongs,
    pushSearchHistory,
    removeSearchHistoryItem,
    clearSearchHistory,
    cleanupSearch,
    search,
    resetSearch,
    initSearchHistory,
  }
})

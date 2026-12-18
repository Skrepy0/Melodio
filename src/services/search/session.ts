import type { OnlineSong } from '@/utils/interface'

export type SearchMode = 'embedded' | 'official' | 'custom'
export type SourceState =
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'empty'
  | 'failed'
  | 'timed-out'
  | 'skipped'
  | 'cancelled'
export type SearchOutcome = 'completed' | 'partial' | 'empty' | 'failed' | 'timed-out' | 'cancelled'
export interface SearchTerminal {
  requestId: string
  outcome: SearchOutcome
  items: OnlineSong[]
  sources: Record<string, SourceState>
}

const unfinished = (state: SourceState) => state === 'pending' || state === 'running'
const unhealthy = (state: SourceState) => !['succeeded', 'empty', 'timed-out'].includes(state)
const partiallyFailed = (state: SourceState) =>
  state === 'failed' || state === 'skipped' || state === 'cancelled'
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const nonnegative = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
const mediaUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? value
      : null
  } catch {
    return null
  }
}

/** Only display-safe song data crosses the provider boundary. */
export function normalizeSong(value: unknown, source: string): OnlineSong | null {
  if (!value || typeof value !== 'object') return null
  const song = value as Record<string, unknown>
  if (song.source !== source || !text(song.name).trim() || !text(song.identifier).trim())
    return null
  const status = song.download_url_status as Record<string, unknown> | null
  const downloadUrl = mediaUrl(song.download_url)
  return {
    source,
    name: text(song.name),
    identifier: text(song.identifier),
    singers: text(song.singers),
    album: text(song.album),
    ext: text(song.ext),
    file_size_bytes: nonnegative(song.file_size_bytes),
    duration: nonnegative(song.duration),
    lyric: typeof song.lyric === 'string' ? song.lyric : null,
    cover_url: mediaUrl(song.cover_url),
    download_url: downloadUrl,
    download_url_status: {
      ok: Boolean(downloadUrl && status?.ok === true),
      status_code: nonnegative(status?.status_code),
      reason: Array.isArray(status?.reason)
        ? status.reason.filter((r): r is string => typeof r === 'string')
        : [],
    },
  }
}

export function createSearchSession(requestId: string, clients: string[]) {
  const items: OnlineSong[] = []
  const sources: Record<string, SourceState> = Object.fromEntries(
    clients.map((s) => [s, 'pending'])
  )
  const seen = new Set<string>()
  let terminal: SearchTerminal | undefined
  const accepts = (id: string, source: string) =>
    !terminal && id === requestId && Object.hasOwn(sources, source)
  return {
    requestId,
    items,
    sources,
    add(id: string, source: string, batch: unknown[]) {
      if (!accepts(id, source) || !unfinished(sources[source])) return
      sources[source] = 'running'
      for (const value of batch) {
        const song = normalizeSong(value, source)
        if (!song) continue
        const key = JSON.stringify([source, song.identifier])
        if (seen.has(key)) continue
        seen.add(key)
        items.push(song)
      }
    },
    setSource(id: string, source: string, state: SourceState) {
      if (accepts(id, source) && unfinished(sources[source])) sources[source] = state
    },
    hasSourceResults(source: string): boolean {
      return items.some((song) => song.source === source)
    },
    finish(
      reason: 'completed' | 'failed' | 'timed-out' | 'cancelled',
      pendingState: SourceState = reason === 'completed' ? 'skipped' : reason
    ): SearchTerminal {
      if (terminal) return terminal
      for (const source of Object.keys(sources)) {
        if (!unfinished(sources[source])) continue
        // Reaching the deadline is a graceful stop for a source that has
        // already delivered songs. Only silent unfinished sources time out.
        sources[source] =
          reason === 'timed-out' && items.some((song) => song.source === source)
            ? 'succeeded'
            : pendingState
      }
      const states = Object.values(sources)
      const hasFailure = states.some(unhealthy)
      const outcome: SearchOutcome =
        reason === 'cancelled'
          ? 'cancelled'
          : items.length
            ? reason === 'failed' || states.some(partiallyFailed)
              ? 'partial'
              : 'completed'
            : reason === 'timed-out' || states.includes('timed-out')
              ? 'timed-out'
              : hasFailure
                ? 'failed'
                : 'empty'
      terminal = { requestId, outcome, items: [...items], sources: { ...sources } }
      return terminal
    },
  }
}

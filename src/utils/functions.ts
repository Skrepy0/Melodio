import { Filesystem } from '@capacitor/filesystem'
import { I18nMap, Lang, OnlineSong, Song } from './interface'
import { Capacitor } from '@capacitor/core'
import { USER_AGENT } from '@/config'
import { getCoverUrl, lookupCoverUrl, rememberCoverUrl } from './coverCache'
import { getEmbeddedCover } from './createAudio'
import { i18n, LANGS } from '@/i18n'

export const getAccessibleUrl = (path: string): string => {
  if (!path) return ''

  if (
    path.startsWith('https://localhost/_capacitor_file_/') ||
    path.startsWith('http://localhost/_capacitor_file_/')
  ) {
    return path
  }

  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path
  }

  if (path.startsWith('content://')) {
    return Capacitor.convertFileSrc(path)
  }

  if (path.startsWith('file://')) {
    const rawPath = path.slice(7)
    const encodedPath = encodeURI(rawPath)
    return 'file://' + encodedPath
  }

  if (path.startsWith('/')) {
    return 'file://' + encodeURI(path)
  }

  return encodeURI(path)
}
export async function checkPlayableUrl(url: string): Promise<boolean> {
  if (!url) return false

  if (
    url.startsWith('https://localhost/_capacitor_file_/') ||
    url.startsWith('http://localhost/_capacitor_file_/')
  ) {
    const prefix = url.includes('https://')
      ? 'https://localhost/_capacitor_file_'
      : 'http://localhost/_capacitor_file_'
    let filePath = url.slice(prefix.length)
    if (filePath.startsWith('/')) filePath = filePath.slice(1)
    const fileUrl = 'file://' + decodeURIComponent(filePath)
    return checkLocalFile(fileUrl)
  }

  if (url.startsWith('file://')) {
    return checkLocalFile(url)
  }

  if (url.startsWith('http://') || url.startsWith('https://')) {
    return checkRemoteUrl(url)
  }

  console.warn('[checkPlayableUrl] Unknown protocol:', url)
  return false
}

async function checkLocalFile(fileUrl: string): Promise<boolean> {
  try {
    let path = fileUrl.slice(7)
    path = decodeURIComponent(path)
    const stat = await Filesystem.stat({ path })
    return stat.type === 'file'
  } catch (error) {
    console.debug(`[checkPlayableUrl] File not found: ${fileUrl}`, error)
    return false
  }
}

async function checkRemoteUrl(url: string): Promise<boolean> {
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 5000) // 5秒超时
    const response = await fetch(url, { method: 'HEAD', signal: controller.signal })
    clearTimeout(timeoutId)
    return response.ok
  } catch (error) {
    console.debug(`[checkPlayableUrl] Remote URL not accessible: ${url}`, error)
    return false
  }
}

export async function getCoverBase64(uri: string): Promise<string> {
  if (!uri) return ''
  try {
    const result = await Filesystem.readFile({ path: uri })
    const base64 = typeof result.data === 'string' ? result.data : ''
    if (!base64) return ''
    // Embedded artwork is not always JPEG; pick the type from the header so the
    // browser does not reject the data URL.
    let mime = 'image/jpeg'
    if (base64.startsWith('iVBOR')) mime = 'image/png'
    else if (base64.startsWith('R0lGOD')) mime = 'image/gif'
    else if (base64.startsWith('UklGR')) mime = 'image/webp'
    else if (base64.startsWith('Qk0')) mime = 'image/bmp'
    return `data:${mime};base64,${base64}`
  } catch (error) {
    console.error('读取封面失败:', error)
    return ''
  }
}
/**
 * Turn a stored cover reference into something an <img> can load.
 * Data URLs and remote URLs pass through; local paths and content:// URIs go
 * through Capacitor's local server, which the WebView cannot load on its own.
 */
export const getCoverSrc = (path: string): string => {
  const trimmed = path?.trim() ?? ''
  if (!trimmed) return ''
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed
  }
  return Capacitor.convertFileSrc(trimmed)
}

export const DEFAULT_COVER =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#888"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>'
  )

/**
 * Schemes an artwork reference may use when rendering it. `http:` is rejected
 * (downgraded, mixed-content-blocked in the WebView), as are executable
 * schemes such as `javascript:` and non-image data URIs.
 */
export const isSafeCoverSource = (value: string | null | undefined): boolean => {
  const trimmed = (value || '').trim().toLowerCase()
  if (!trimmed) return false
  return (
    trimmed.startsWith('https:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('content:') ||
    trimmed.startsWith('data:image/')
  )
}

/**
 * Whether a cover reference can be stored long-term. `content://` album-art
 * URIs go stale (the MediaStore entry can disappear), so they are converted to
 * a data URL before being persisted.
 */
export const isPersistableCoverSource = (value: string | null | undefined): boolean => {
  const trimmed = (value || '').trim().toLowerCase()
  if (!trimmed) return false
  return (
    trimmed.startsWith('https:') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('content:') ||
    trimmed.startsWith('file:')
  )
}

/** Timeout applied to every cover-provider request. */
const COVER_FETCH_TIMEOUT_MS = 8000

/**
 * Keep the timeout active through body decoding, then release both resources.
 * A disposable controller also works in older WebViews.
 */
const withCoverTimeout = async <T>(
  signal: AbortSignal | undefined,
  request: (signal: AbortSignal) => Promise<T>
): Promise<T> => {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, COVER_FETCH_TIMEOUT_MS)
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', abort, { once: true })
  try {
    return await request(controller.signal)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export const isInList = (id: string, queue: Song[]) => queue.some((song) => song.id === id)

/**
 * Covers resolved from the web. Persisted through {@link coverCache} so a
 * restart does not re-query every track. Any component that calls
 * {@link fetchCoverFromWeb} populates it, so the native player can reuse a URL
 * that has already been looked up instead of searching again.
 */
export const getCachedCover = (title: string, artist: string): string => getCoverUrl(title, artist)

/**
 * Cover reference handed to the native player. A cover resolved online wins
 * when web lookup is enabled: MediaStore's album-art table is often stale, so
 * a `content://` reference can point at an entry that no longer exists while
 * the web result is known to decode. Otherwise local artwork is passed through
 * untouched (the native side handles content://, file:// and data: URIs).
 * When nothing is known yet, returns '' and the notification falls back to the
 * default icon.
 */
export const getNativeCoverUrl = (
  song: Pick<Song, 'title' | 'artist' | 'albumArtUri'>,
  allowWeb = true
): string => {
  const local = (song.albumArtUri || '').trim()
  if (allowWeb) {
    const web = getCachedCover(song.title, song.artist || '')
    if (web) return web
  }
  return local
}

/**
 * Whether a stored cover reference is worth handing to the native player as-is.
 * A MediaStore album-art URI is treated as unknown: the entry may have been
 * dropped even though the song still carries a picture tag.
 */
export const hasUsableLocalCover = (value: string | null | undefined): boolean => {
  const trimmed = (value || '').trim()
  if (!trimmed) return false
  return !trimmed.startsWith('content://')
}

export async function fetchCoverFromWeb(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (signal?.aborted) return null
  // A resolved URL, or a still-valid negative entry, short-circuits the
  // provider chain — the latter is what keeps offline starts from spending
  // three timeouts per song.
  const cached = lookupCoverUrl(title, artist)
  if (cached !== undefined) return cached

  const store = (url: string | null): string | null => {
    // Only hand back references that are safe to render later.
    if (url && isSafeCoverSource(url)) {
      rememberCoverUrl(title, artist, url)
      return url
    }
    return null
  }

  // Whether any provider answered at all. A negative entry is only trustworthy
  // when the providers were actually reachable: caching "not found" after an
  // offline or aborted lookup would hide the cover for days once the network
  // came back.
  let reachable = false

  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      `${title} ${artist}`
    )}&media=music&limit=1`
    const d = await withCoverTimeout(signal, async (requestSignal) => {
      const r = await fetch(itunesUrl, { signal: requestSignal })
      return r.json()
    })
    reachable = true
    if (d.resultCount > 0) {
      const art = d.results[0].artworkUrl100?.replace('100x100bb', '600x600bb')
      if (art) return store(art)
    }
  } catch {
    /* ignore */
  }

  if (signal?.aborted) return null
  try {
    const query = encodeURIComponent(`track:"${title}" artist:"${artist}"`)
    const deezerUrl = `https://api.deezer.com/search?q=${query}&limit=1`
    const d = await withCoverTimeout(signal, async (requestSignal) => {
      const r = await fetch(deezerUrl, { signal: requestSignal })
      return r.json()
    })
    reachable = true
    if (d.data?.length > 0) {
      const cover = d.data[0].album?.cover_big || d.data[0].album?.cover_xl
      if (cover) return store(cover)
    }
  } catch {
    /* ignore */
  }

  if (signal?.aborted) return null
  try {
    const mbQuery = encodeURIComponent(`recording:"${title}" AND artist:"${artist}"`)
    const mbUrl = `https://musicbrainz.org/ws/2/recording/?query=${mbQuery}&fmt=json&limit=1`
    const d = await withCoverTimeout(signal, async (requestSignal) => {
      const r = await fetch(mbUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: requestSignal,
      })
      return r.json()
    })
    reachable = true
    const recordings = d.recordings
    if (recordings?.length > 0) {
      const mbid = recordings[0].releases?.[0]?.['release-group']?.id
      if (mbid) {
        const coverUrl = `https://coverartarchive.org/release-group/${mbid}/front-250`
        if (signal?.aborted) return null
        const imgCheck = await withCoverTimeout(signal, (requestSignal) =>
          fetch(coverUrl, { method: 'HEAD', signal: requestSignal })
        )
        if (imgCheck.ok) return store(coverUrl)
      }
    }
  } catch {
    /* ignore */
  }

  // Every provider answered and none knew the track. Remember that for a few
  // days so repeated lookups (and offline starts) skip the timeouts.
  if (reachable && !signal?.aborted) {
    rememberCoverUrl(title, artist, '')
  }
  return null
}

export function getSongFromOnlineSong(song: OnlineSong): Song {
  return {
    id: song.identifier.toString(),
    displayName: song.name,
    uri: song.download_url || '',
    size: song.file_size_bytes,
    mimeType: song.ext,
    dateAdded: Date.now(),
    dateModified: Date.now(),
    mediaType: 'audio',
    duration: song.duration * 1000,
    title: song.name,
    artist: song.singers,
    album: song.album,
    track: 0,
    year: 0,
    albumArtUri: song.cover_url || '',
  }
}

export function parseSearchError(e: any): { code: number; body: any } {
  const errorMessage = e?.message || String(e || '')
  const result: { code: number; body: any } = { code: -1, body: errorMessage }

  const codeMatch = errorMessage.match(/Request failed with code: (\d+)/)
  if (codeMatch) {
    result.code = parseInt(codeMatch[1], 10)

    const bodyMatch = errorMessage.match(/Body: (.+)/)
    if (bodyMatch) {
      const rawBody = bodyMatch[1].trim()
      try {
        result.body = JSON.parse(rawBody)
      } catch {
        result.body = rawBody
      }
    } else {
      const stableCodeMatch = errorMessage.match(/(?:^|\n)Error code:\s*(\d+)/)
      if (stableCodeMatch) {
        result.body = { code: parseInt(stableCodeMatch[1], 10) }
      }
    }
  }

  return result
}

/**
 * 解析本地歌曲最终用于渲染的封面。
 *
 * - `data:` / `https:` / `file:` 这类可直接使用（或经 Capacitor 本地服务器转换后使用）
 *   的引用，交给 {@link getCoverSrc} 处理。
 * - 其他情况（空引用、过期的 `content://`、`http:` 等）回退到从音频文件本身提取内嵌封面。
 *   提取失败返回 `''`。
 */
export async function resolveLocalCover(song: Song): Promise<string> {
  const raw = (song.albumArtUri || '').trim()
  const lower = raw.toLowerCase()

  if (lower.startsWith('data:') || lower.startsWith('https:') || lower.startsWith('file:')) {
    return getCoverSrc(raw)
  }

  const result = await getEmbeddedCover(song.uri, song.id)
  const path = typeof result === 'string' ? result : result?.path
  return path ? getCoverSrc(path) : ''
}
/**
 * 解析多语言内嵌文本。
 *
 * 示例:
 *   parseI18n('酷我音乐')                          -> { zh_CN: '酷我音乐' }
 *   parseI18n('酷我音乐{en_US}KuwoMusic')          -> { zh_CN: '酷我音乐', en_US: 'KuwoMusic' }
 *   parseI18n('{zh_CN}酷我音乐{en_US}KuwoMusic')   -> { zh_CN: '酷我音乐', en_US: 'KuwoMusic' }
 *   parseI18n('使用 \\{name\\} 变量')               -> { zh_CN: '使用 {name} 变量' }
 */
export function parseI18n(text: string, defaultLang: string | null = null): I18nMap {
  const result: I18nMap = {}
  let buf = ''
  let lang: string | null = null // null 表示尚未遇到显式语言标记
  const LANG_RE = /^[A-Za-z][A-Za-z0-9_-]*$/
  if (!defaultLang) {
    defaultLang = String(i18n.global.locale.value)
  }
  const commit = () => {
    if (lang === null) {
      if (buf.length > 0) result[defaultLang] = buf
    } else {
      result[lang] = buf
    }
    buf = ''
  }

  let i = 0
  const n = text.length
  while (i < n) {
    const c = text[i]

    if (c === '\\' && i + 1 < n) {
      const nx = text[i + 1]
      if (nx === '{' || nx === '}' || nx === '\\') {
        buf += nx
        i += 2
        continue
      }
    }

    if (c === '{') {
      const close = text.indexOf('}', i + 1)
      if (close !== -1) {
        const tag = text.slice(i + 1, close)
        if (LANG_RE.test(tag)) {
          commit()
          lang = tag
          i = close + 1
          continue
        }
      }
    }

    buf += c
    i += 1
  }
  commit()

  if (Object.keys(result).length === 0) {
    result[defaultLang] = ''
  }
  return result
}

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as readonly string[]).includes(v)
}

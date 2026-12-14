import { computed, onUnmounted, ref, watch, type Ref } from 'vue'
import type { Playlist, Song } from '@/utils/interface'
import { DEFAULT_COVER, fetchCoverFromWeb, getCoverSrc, isSafeCoverSource } from '@/utils/functions'
import { useAppStore } from '@/stores/app'

/**
 * Resolve the artwork shown for a playlist.
 *
 * Priority: user-chosen cover → first song with embedded artwork → artwork
 * fetched from the web for the first song → default icon. The resolved value is
 * already converted to a URL the WebView can load.
 */
export function usePlaylistCover(playlist: Ref<Playlist | null | undefined>, enabled = true) {
  const appStore = useAppStore()
  const coverSrc = ref('')
  let abortController: AbortController | null = null

  // Track only artwork inputs. Renaming a playlist or editing unrelated song
  // metadata must not cancel and restart an in-flight provider request.
  const request = computed(() => {
    const list = playlist.value
    if (!list) {
      return { src: '' }
    }

    // The heart/liked list has its own icon and never shows artwork.
    if (list.id === 0) {
      return { src: '' }
    }

    if (list.coverUrl && list.coverUrl.trim() !== '') {
      // Persisted values may predate the scheme whitelist (or have been
      // tampered with) — never request a disallowed reference.
      return { src: isSafeCoverSource(list.coverUrl) ? getCoverSrc(list.coverUrl) : DEFAULT_COVER }
    }

    const songs = list.data ?? []
    // Playlists hold snapshots of songs, so metadata can be stale; consult the
    // live library entry too before falling back to a web lookup.
    let library: Map<string, Song> | undefined
    const artworkFor = (song: Song) => {
      if (song.albumArtUri) return song.albumArtUri.trim()
      library ??= new Map(appStore.getAllSongs().map((entry) => [entry.id, entry]))
      return (library.get(song.id)?.albumArtUri || '').trim()
    }
    const withArt = songs.find((song) => {
      const uri = artworkFor(song)
      return uri !== '' && isSafeCoverSource(uri)
    })
    if (withArt) {
      const uri = artworkFor(withArt)
      return { src: getCoverSrc(uri) }
    }

    if (!enabled || !appStore.getCanFetchCoverFromWeb() || songs.length === 0) {
      return { src: DEFAULT_COVER }
    }

    return { title: songs[0].title, artist: songs[0].artist || '' }
  })

  const resolve = async () => {
    abortController?.abort()
    abortController = null
    const input = request.value
    if (input.src !== undefined) {
      coverSrc.value = input.src
      return
    }
    abortController = new AbortController()
    const controller = abortController
    try {
      const webCover = await fetchCoverFromWeb(input.title!, input.artist!, controller.signal)
      if (!controller.signal.aborted) coverSrc.value = webCover || DEFAULT_COVER
    } catch {
      if (!controller.signal.aborted) coverSrc.value = DEFAULT_COVER
    }
  }

  watch(request, resolve, { immediate: true })

  onUnmounted(() => {
    abortController?.abort()
    abortController = null
  })

  return { coverSrc, resolve }
}

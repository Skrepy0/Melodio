<script lang="ts" setup>
import { Icon } from '@iconify/vue'
import { IonPage } from '@ionic/vue'
import SearchBox from '@/components/SearchBox.vue'
import DropdownButton from '@/components/button/DropdownButton.vue'
import HorizontalSelect from '@/components/HorizontalSelect.vue'
import PlayList from '@/components/PlayList.vue'
import PlaylistsList from '@/components/PlaylistsList.vue'
import NowPlayingBar from '@/components/NowPlayingBar.vue'
import toast from '@/utils/createToast'
import { useRouter } from 'vue-router'
import { DropdownItem, HorizontalSelectOption, Playlist, Song } from '@/utils/interface'
import { computed, onMounted, ref, watch } from 'vue'
import { scanAllAudio } from '@/utils/audioScanner'
import { useAppStore } from '@/stores/app'
import { showPrompt } from '@/utils/createPrompt'
import { showConfirm } from '@/utils/createConfirm'
import { usePlaylistSearchEnhanced, useSongSearch } from '@/utils/search'
import { checkPlayableUrl, getAccessibleUrl, getNativeCoverUrl, isInList } from '@/utils/functions'
import { useI18n } from 'vue-i18n'
import { audio } from '@/utils/createAudio'

const { t } = useI18n()
const appStore = useAppStore()
const router = useRouter()
const keyword = ref('')
const searchOnline = () => {
  const query = keyword.value.trim()
  if (query) router.push({ path: '/search', query: { keyword: query } })
}

const playShownSongs = async () => {
  if (showSongsList.value.length === 0) return

  appStore.setPlayQueue(showSongsList.value)
  appStore.setCurrentIndex(0)
  appStore.setMockCurrentTime(0)
  await audio.setPlaylist(
    showSongsList.value.map((s) => ({
      ...(s.playNextId ? { playNextId: s.playNextId } : {}),
      url: getAccessibleUrl(s.uri),
      title: s.title,
      artist: s.artist || 'Unknown',
      album: s.album || '',
      coverUrl: getNativeCoverUrl(s, appStore.getCanFetchCoverFromWeb()),
    }))
  )
  await appStore.playIndex(0)
  appStore.setIsPlaying(true)
}

const operations = computed<DropdownItem[]>(() => [
  { icon: 'ic:round-search', description: t('home.operations.search'), value: 'search' },
  {
    icon: 'ic:baseline-plus',
    description: t('home.operations.newPlaylist'),
    value: 'new-songs-list',
  },
  { icon: 'ri:scan-2-line', description: t('home.operations.scanLibrary'), value: 'scan-songs' },
  {
    icon: 'material-symbols:download-rounded',
    description: t('home.operations.downloads'),
    value: 'downloads',
  },
  { icon: 'mdi:ban', description: t('home.operations.blacklist'), value: 'blacklist' },
  { icon: 'ri:settings-line', description: t('home.operations.settings'), value: 'settings' },
])

const selectedCategory = ref(appStore.getSelectedCategory())

const categoryOptions = computed<HorizontalSelectOption[]>(() => [
  { value: 'tracks', label: t('home.categories.tracks'), icon: 'streamline:music-folder-song' },
  { value: 'play-lists', label: t('home.categories.playlists'), icon: 'tabler:playlist' },
])

onMounted(async () => {
  if (!appStore.getAutoDelInvalidSongs()) return
  const result = await Promise.all(
    songsList.value.map(async (song) => {
      const exists = await checkPlayableUrl(getAccessibleUrl(song.uri))
      return { song, exists }
    })
  )
  const invalidSongs = result.filter((item) => !item.exists).map((item) => item.song)

  if (invalidSongs.length !== 0) {
    // Downloads can add or replace entries while these checks are awaiting native I/O.
    const invalidEntries = new Set(invalidSongs)
    const validSongs = appStore.getAllSongs().filter((song) => !invalidEntries.has(song))
    songsList.value = validSongs
    showSongsList.value = validSongs
    appStore.setAllSongs(validSongs)
    const likeList = appStore.getLikeList().data
    appStore.setLikeListData(likeList.filter((song) => !isInList(song.id, invalidSongs)))
    const songLists = appStore.getSongLists()
    for (const list of songLists) {
      list.data = list.data.filter((song) => !isInList(song.id, invalidSongs))
    }
    appStore.setSongLists(songLists)
    let queue = appStore.getPlayQueue()
    queue = queue.filter((song) => !isInList(song.id, invalidSongs))
    appStore.setPlayQueue(queue)
    toast.warning(t('home.toast.invalidSongsCleaned', { count: invalidSongs.length }))
  }
})

const songsList = ref<Song[]>(appStore.getAllSongs())
const showSongsList = ref<Song[]>(songsList.value)

const synchroShowSongsList = () => {
  showSongsList.value = songsList.value
}

const loadAllSongs = async () => {
  const result = await scanAllAudio()
  if (result.success) {
    const blacklistSet = new Set(appStore.getBlacklist().map((item) => item.id))
    songsList.value = result.songs.filter((song) => !blacklistSet.has(song.id))
    synchroShowSongsList()
    toast.success(t('home.toast.scanSuccess', { count: songsList.value.length }))
    appStore.setAllSongs(songsList.value)
    selectedCategory.value = 'tracks'
  } else {
    toast.error(t('home.toast.scanFailed'))
  }
}

const onSearch = () => {
  if (appStore.getSelectedCategory() === 'tracks') {
    if (keyword.value === '') {
      synchroShowSongsList()
      return
    }
    const result = useSongSearch(keyword, songsList, appStore.getPinyinSearch())
    showSongsList.value = result.value
  } else if (appStore.getSelectedCategory() === 'play-lists') {
    if (keyword.value === '') {
      synchroShowPlaylists()
      return
    }
    const result = usePlaylistSearchEnhanced(keyword, playlists, appStore.getPinyinSearch())
    showPlaylists.value = result.value
  }
}

const handleBatchDelete = async (ids: string[]) => {
  const result = await showConfirm({
    title: t('home.batchDeleteConfirm.title'),
    message: t('home.batchDeleteConfirm.message', { count: ids.length }),
    confirmText: t('home.batchDeleteConfirm.confirm'),
    cancelText: t('home.batchDeleteConfirm.cancel'),
  })
  if (!result) return
  const list: Song[] = []
  songsList.value.forEach((item) => {
    if (!ids.includes(item.id)) list.push(item)
  })
  songsList.value = list
  synchroShowSongsList()
  appStore.setAllSongs(songsList.value)
  toast.success(t('home.toast.deleteSongsSuccess', { count: ids.length }))
}
const removeSongFromPlaylist = async (song: Song) => {
  const result = await showConfirm({
    title: t('songList.confirm.title'),
    message: t('songList.confirm.message', { count: 1 }),
    confirmText: t('songList.confirm.confirm'),
    cancelText: t('songList.confirm.cancel'),
  })
  if (!result) return
  const newList = songsList.value.filter((item) => item.id !== song.id)
  showSongsList.value = newList
  songsList.value = newList
  appStore.setAllSongs(newList)
  toast.success(t('songList.toast.removeSuccess', { count: 1 }))
}
const addSongToBlacklist = async (ids: string[]) => {
  const list: Song[] = []
  const blacklist: Song[] = []
  songsList.value.forEach((item) => {
    if (!ids.includes(item.id)) list.push(item)
    else blacklist.push(item)
  })
  songsList.value = list
  synchroShowSongsList()
  appStore.setAllSongs(songsList.value)
  appStore.setBlacklist([...appStore.getBlacklist(), ...blacklist])
  toast.success(t('blacklist.successAdded', { count: blacklist.length }))
}
const playSong = async (song: Song) => {
  if (songsList.value.length === 0) return

  const index = songsList.value.findIndex((s) => s.id === song.id)
  if (index === -1) {
    toast.error(t('home.toast.songNotFound'))
    return
  }

  const currentIndex = appStore.getPlayData().currentIndex
  const currentQueue = appStore.getPlayQueue()

  if (
    index === currentIndex &&
    currentQueue.length > 0 &&
    currentQueue[currentIndex]?.id === song.id
  ) {
    await appStore.togglePlay()
    return
  }

  if (appStore.getIsSwitchingSong()) return

  appStore.setIsSwitchingSong(true)
  appStore.setPlayQueue(songsList.value)
  appStore.setCurrentIndex(index)
  appStore.setMockCurrentTime(0)

  try {
    const queue = appStore.getPlayQueue()
    await audio.setPlaylist(
      queue.map((s) => ({
        ...(s.playNextId ? { playNextId: s.playNextId } : {}),
        url: getAccessibleUrl(s.uri),
        title: s.title,
        artist: s.artist || 'Unknown',
        album: s.album || '',
        coverUrl: getNativeCoverUrl(s, appStore.getCanFetchCoverFromWeb()),
      }))
    )
    // setPlaylist completed — now playIndex is safe (playlist is ready)
    await appStore.playIndex(index)
    // songChanged event from native updates isPlaying and currentIndex
  } catch (error) {
    console.error('播放失败:', error)
    toast.error(t('common.playFailed'))
  } finally {
    appStore.setIsSwitchingSong(false)
  }
}

const playlists = ref<Playlist[]>([appStore.getLikeList(), ...appStore.getSongLists()])
const showPlaylists = ref<Playlist[]>(playlists.value)

const synchroShowPlaylists = () => {
  showPlaylists.value = playlists.value
}

const onSelectOperation = async (item: DropdownItem) => {
  if (item.value === 'settings') await router.push('/settings')
  else if (item.value === 'search') await router.push('/search')
  else if (item.value === 'downloads') await router.push('/downloads')
  else if (item.value === 'scan-songs') await loadAllSongs()
  else if (item.value === 'new-songs-list') {
    const name = await showPrompt({
      title: t('home.newPlaylistPrompt.title'),
      message: t('home.newPlaylistPrompt.message'),
      placeholder: '',
      defaultValue: t('home.newPlaylistPrompt.default'),
      confirmContent: t('common.confirm'),
      cancelContent: t('common.cancel'),
    })
    if (name) {
      const existingIds = appStore.getSongLists().map((list) => list.id)
      const data = {
        id: existingIds.length > 0 ? Math.max(...existingIds) + 1 : 1,
        name: name,
        description: '',
        coverUrl: '',
        songCount: 0,
        data: [],
      }
      appStore.addSongList(data)
      playlists.value.push(data)
      synchroShowPlaylists()
      selectedCategory.value = 'play-lists'
      appStore.setSelectedCategory('play-lists')
    }
  } else if (item.value === 'blacklist') {
    await router.push('/blacklist')
  }
}

const handleBatchDeletePlaylists = async (ids: number[]) => {
  if (ids.includes(0)) {
    toast.warning(t('home.playlistDefault.cannotDeleteDefault'))
    return
  }
  const result = await showConfirm({
    title: t('home.deletePlaylistConfirm.title'),
    message: t('home.deletePlaylistConfirm.message', { count: ids.length }),
    confirmText: t('home.deletePlaylistConfirm.confirm'),
    cancelText: t('home.deletePlaylistConfirm.cancel'),
  })
  if (!result) return
  ids.forEach((id) => appStore.delectSongListById(id))
  toast.success(t('home.toast.deletePlaylistsSuccess', { count: ids.length }))
}

const onPlaylistClick = (playlist: Playlist) => {
  appStore.setCurrentPlayListIndex(playlist.id)
  router.push('/song-list')
}

watch(
  () => appStore.getAllSongs(),
  (songs) => {
    songsList.value = songs
    if (appStore.getSelectedCategory() === 'tracks') onSearch()
    else synchroShowSongsList()
  }
)

watch(
  () => [appStore.getLikeList(), ...appStore.getSongLists()],
  (newVal) => {
    playlists.value = newVal
    synchroShowPlaylists()
  },
  { deep: true, immediate: true }
)

watch(selectedCategory, () => {
  appStore.setSelectedCategory(selectedCategory.value)
})
</script>

<template>
  <ion-page v-if="appStore.isI18nReady">
    <div class="top">
      <div class="title-row">
        <h1 class="title">{{ $t('home.libraryTitle') }}</h1>
        <div class="title-actions">
          <button
            :aria-label="$t('home.a11y.playAll')"
            class="icon-action"
            type="button"
            @click="playShownSongs"
          >
            <Icon :icon="'mdi:play'" :width="24" />
          </button>
          <DropdownButton
            :dx="-100"
            :label="$t('common.more')"
            :options="operations"
            :size="40"
            button-icon="mdi:dots-horizontal"
            @select="onSelectOperation"
          />
        </div>
      </div>

      <div class="search-row">
        <SearchBox
          v-model="keyword"
          :clearable="true"
          :placeholder="$t('home.searchPlaceholder')"
          size="medium"
          @search="onSearch"
        />
      </div>

      <div class="tabs-row">
        <HorizontalSelect v-model="selectedCategory" :options="categoryOptions" icon-size="16" />
        <span class="count">
          {{
            selectedCategory === 'tracks'
              ? $t('playlist.songCount', { count: showSongsList.length })
              : $t('home.categories.playlists')
          }}
        </span>
      </div>
    </div>

    <div class="body">
      <div
        v-if="selectedCategory === 'tracks' && songsList.length === 0 && !keyword.trim()"
        class="empty-state"
      >
        <Icon :width="32" class="empty-icon" icon="mdi:music-note-off-outline" />
        <p>{{ $t('songList.empty') }}</p>
      </div>
      <div
        v-else-if="selectedCategory === 'tracks' && showSongsList.length === 0"
        class="empty-state"
      >
        <Icon :width="32" class="empty-icon" icon="mdi:magnify-close" />
        <p>{{ $t('songList.notFound') }}</p>
        <template v-if="keyword.trim()">
          <p>{{ $t('home.onlineSearchHint') }}</p>
          <button class="online-search-btn" @click="searchOnline">
            {{ $t('home.onlineSearchButton') }}
          </button>
        </template>
      </div>
      <PlayList
        v-else-if="selectedCategory === 'tracks'"
        :songs="showSongsList"
        @batch-delete="handleBatchDelete"
        @song-click="playSong"
        @delete-song="removeSongFromPlaylist"
        @add-to-blacklist="addSongToBlacklist"
      />
      <PlaylistsList
        v-else-if="selectedCategory === 'play-lists'"
        :playlists="showPlaylists"
        @batch-delete="handleBatchDeletePlaylists"
        @playlist-click="onPlaylistClick"
      />
      <NowPlayingBar @expand="() => router.push('/player-view')" />
    </div>
  </ion-page>
</template>

<style lang="scss" scoped>
// The library opens like a native music app: a large title, then the one
// control that matters (search), then the view switch. The page ground runs
// behind all of it — no bar, no blur.
.top {
  flex-shrink: 0;
  background-color: var(--bg-color);
  padding-top: var(--safe-area-inset-top, env(safe-area-inset-top, 0px));
  padding-bottom: var(--space-2);
}

.title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-4) var(--space-2);
}

.title {
  margin: 0;
  font-size: var(--font-size-title);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.035em;
  line-height: var(--line-height-tight);
  color: var(--text-color);
}

.title-actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex-shrink: 0;
}

.icon-action {
  @include icon-button(40px);
  // Play is the page's primary action; everything else in the header stays
  // graphite so the accent still reads as a signal.
  color: var(--primary-color);

  &:hover {
    color: var(--primary-color);
    background-color: var(--primary-color-light);
  }
}

.search-row {
  padding: 0 var(--space-4) var(--space-3);
}

.tabs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 0 var(--space-4);
}

.count {
  font-size: var(--font-size-xs);
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.body {
  flex: 1;
  min-height: 0;
  width: 100%;
  overflow-y: auto;
  background-color: var(--bg-color);
  -webkit-overflow-scrolling: touch;
  @include custom-scrollbar(3px);
}

.online-search-btn {
  padding: var(--space-2) var(--space-4);
  border: 1px solid currentColor;
  border-radius: 999px;
  color: var(--ion-color-primary);
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.empty-state {
  @include empty-state;

  .empty-icon {
    color: var(--text-tertiary);
    opacity: 0.7;
  }

  p {
    margin: 0;
  }
}

@media (max-width: 640px) {
  .title-row {
    padding: var(--space-3) var(--space-4) var(--space-1);
  }

  .title {
    font-size: 28px;
  }
}
</style>

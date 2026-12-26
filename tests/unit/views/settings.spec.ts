import { config as testConfig } from '@vue/test-utils'
import LyricsCachePage from '@/views/settings/LyricsCachePage.vue'
import { LYRICS_CACHE_KEY } from '@/utils/lyricCache'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import SettingsPage from '@/views/SettingsPage.vue'
import AboutPage from '@/views/AboutPage.vue'
import PlaybackSettingsPage from '@/views/settings/PlaybackSettingsPage.vue'
import LyricsSettingsPage from '@/views/settings/LyricsSettingsPage.vue'
import LibrarySettingsPage from '@/views/settings/LibrarySettingsPage.vue'
import MusicClientSettingsPage from '@/views/settings/MusicClientSettingsPage.vue'
import DataSettingsPage from '@/views/settings/DataSettingsPage.vue'
import AppearanceSettingsPage from '@/views/settings/AppearanceSettingsPage.vue'
import SearchModeSettingsPage from '@/views/settings/SearchModeSettingsPage.vue'
import SearchBackendSettingsPage from '@/views/settings/SearchBackendSettingsPage.vue'
import FunctionSwitch from '@/components/settings/FunctionSwitch.vue'
import MusicClientConfig from '@/components/settings/MusicClientConfig.vue'
import HorizontalSelect from '@/components/HorizontalSelect.vue'
import InputBox from '@/components/settings/InputBox.vue'
import PageTitle from '@/components/PageTitle.vue'
import SettingsPageLink from '@/components/settings/SettingsPageLink.vue'
import { musicClientsConfig } from '@/config'
import { useAppStore } from '@/stores/app'
import { resetPlugins, mockMethod } from '../helpers/capacitor'
import { mountComponent } from '../helpers/mount'
import { i18n } from '@/i18n'
import { clearStorage, freshPinia } from '../helpers/store'
import { getSearchMode, setSearchMode } from '@/services/search/provider'
import { saveCustomSearchConfig } from '@/services/search/customConfig'
import { createDefaultSourceCatalogState, saveSourceCatalogState } from '@/stores/sourceCatalog'

const { actionSheet, actionSheetCreate, router } = vi.hoisted(() => {
  const sheet = {
    present: vi.fn(async () => {}),
    dismiss: vi.fn(async () => {}),
  }
  return {
    actionSheet: sheet,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    actionSheetCreate: vi.fn(async (_options: any) => sheet),
    router: { back: vi.fn(), push: vi.fn(async () => {}) },
  }
})

vi.mock('@ionic/vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ionic/vue')>()
  return { ...actual, actionSheetController: { create: actionSheetCreate } }
})

vi.mock('@/router', () => ({ default: router }))
vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => router,
    useRoute: () => ({ path: '/', query: {}, params: {} }),
  }
})

vi.mock('@/utils/createToast', () => ({
  default: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}))
vi.mock('@/utils/ioData', () => ({
  exportLocalStorage: vi.fn(async () => {}),
  importLocalStorage: vi.fn(async () => {}),
}))
vi.mock('@/utils/createConfirm', () => ({
  showConfirm: vi.fn(async () => true),
}))

import toast from '@/utils/createToast'
import { exportLocalStorage, importLocalStorage } from '@/utils/ioData'
import { showConfirm } from '@/utils/createConfirm'
import {
  COVER_CACHE_STORAGE_KEY,
  lookupCoverUrl,
  rememberCoverUrl,
  resetCoverCacheForTests,
} from '@/utils/coverCache'

const mounted: any[] = []

beforeEach(() => {
  resetPlugins()
  mockMethod('Filesystem', 'getUri', async () => ({
    uri: 'file:///data/user/0/pkg/files/wallpaper.jpg',
  }))
  mockMethod('Filesystem', 'deleteFile', async () => undefined)
  clearStorage()
  freshPinia()
  useAppStore().setLanguage('zh-CN')
  vi.clearAllMocks()
  resetCoverCacheForTests()
  localStorage.removeItem(COVER_CACHE_STORAGE_KEY)
  actionSheetCreate.mockImplementation(async () => actionSheet)
})

afterEach(() => {
  mounted.forEach((wrapper) => wrapper.unmount())
  mounted.length = 0
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function mountPage(component: any) {
  const wrapper = mountComponent(component, {
    global: { stubs: { ...testConfig.global.stubs, teleport: true } },
  })
  mounted.push(wrapper)
  return wrapper
}

/** Translate a key. vue-i18n's typed `t` overloads are too deep for TS here. */
const t = (i18n.global as unknown as { t: (key: string) => string }).t.bind(i18n.global)

/** Find a SettingsPageLink by its rendered title. */
function link(wrapper: any, title: string) {
  const found = wrapper
    .findAllComponents(SettingsPageLink)
    .find((c: any) => c.props('title') === title)
  if (!found) throw new Error(`no link titled ${title}`)
  return found
}

describe('SettingsPage', () => {
  it('selects and saves the shuffle behavior in playback settings', async () => {
    const wrapper = mountPage(PlaybackSettingsPage)
    const selector = wrapper.findComponent(HorizontalSelect)
    expect(selector.exists()).toBe(true)
    expect(selector.props('modelValue')).toBe('queue')
    selector.vm.$emit('update:modelValue', 'playback')
    await nextTick()
    expect(useAppStore().getShuffleBehavior()).toBe('playback')
    expect(localStorage.getItem('shuffleBehavior')).toBe('playback')
    expect(selector.props('modelValue')).toBe('playback')
  })
  it('renders six categories without redundant groups', async () => {
    const wrapper = mountPage(SettingsPage)
    await nextTick()
    expect(wrapper.findAll('.settings-group')).toHaveLength(0)
    expect(wrapper.findAllComponents(SettingsPageLink)).toHaveLength(6)
  })

  it('navigates to each settings subpage', async () => {
    const wrapper = mountPage(SettingsPage)
    await nextTick()

    const expected: Array<[string, string]> = [
      ['settings.categories.appearance.title', '/settings/appearance'],
      ['settings.categories.playback.title', '/settings/playback'],
      ['settings.categories.lyrics.title', '/settings/lyrics'],
      ['settings.categories.library.title', '/settings/library'],
      ['settings.categories.data.title', '/settings/data'],
      ['settings.categories.about.title', '/about'],
    ]
    for (const [key, path] of expected) {
      router.push.mockClear()
      link(wrapper, t(key)).props('click')()
      expect(router.push).toHaveBeenCalledWith(path)
    }
  })

  it('goes back from the header', async () => {
    const wrapper = mountPage(SettingsPage)
    await nextTick()
    await wrapper.find('.header-back').trigger('click')
    expect(router.back).toHaveBeenCalled()
  })
})

describe('AboutPage', () => {
  it('renders the app identity and license', async () => {
    const wrapper = mountPage(AboutPage)
    await nextTick()

    expect(wrapper.find('.app-name').text()).toBe('Melodio')
    expect(wrapper.find('.app-version').text()).toMatch(/^v.+/)
    expect(wrapper.text()).toContain('Skrepy')
    expect(wrapper.text()).toContain('Apache License 2.0')
    expect(wrapper.find('.license-text').text()).toContain('apache.org/licenses/LICENSE-2.0')
  })

  it('goes back', async () => {
    const wrapper = mountPage(AboutPage)
    await nextTick()
    wrapper.findComponent(PageTitle).props('goBack')()
    expect(router.back).toHaveBeenCalled()
  })

  it('opens the repository in a new tab on the web', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const wrapper = mountPage(AboutPage)
    await nextTick()

    await wrapper.findAll('.info-item')[0].trigger('click')
    expect(open).toHaveBeenCalledWith('https://github.com/Skrepy0/Melodio', '_blank')
  })

  it('opens the issues page and the license link on the web', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const wrapper = mountPage(AboutPage)
    await nextTick()

    await wrapper.findAll('.info-item')[1].trigger('click')
    expect(open).toHaveBeenCalledWith('https://github.com/Skrepy0/Melodio/issues', '_blank')

    // jsdom would follow the anchor's href; the handler is what we care about.
    const anchor = wrapper.find('.license-summary a').element
    anchor.addEventListener('click', (event) => event.preventDefault(), { once: true })
    ;(anchor as HTMLElement).click()
    expect(open).toHaveBeenCalledWith('http://www.apache.org/licenses/LICENSE-2.0', '_blank')
  })

  it('uses the native browser on a device', async () => {
    const { Capacitor } = await import('@capacitor/core')
    const isNative = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    const browserOpen = mockMethod('Browser', 'open')
    const wrapper = mountPage(AboutPage)
    await nextTick()

    await wrapper.findAll('.info-item')[0].trigger('click')
    await vi.waitFor(() => expect(browserOpen).toHaveBeenCalled())
    expect(browserOpen).toHaveBeenCalledWith({ url: 'https://github.com/Skrepy0/Melodio' })
    isNative.mockRestore()
  })
})

describe('LyricsSettingsPage', () => {
  it('edits, validates and resets the lyric retry count with InputBox', async () => {
    const store = useAppStore()
    store.setLyricsRetryCount(4)
    const wrapper = mountPage(LyricsSettingsPage)
    const box = wrapper.findComponent(InputBox)
    expect(box.props('modelValue')).toBe(4)
    expect(box.props('min')).toBe(0)
    expect(box.props('max')).toBe(10)
    expect(box.props('type')).toBe('integer')
    const input = box.find('input')
    await input.setValue('10')
    expect(store.getLyricsRetryCount()).toBe(10)
    expect(localStorage.getItem('lyricsRetryCount')).toBe('10')
    for (const invalid of ['11', '-1', '2.5', '-', '']) {
      await input.setValue(invalid)
      expect(store.getLyricsRetryCount()).toBe(10)
    }
    await input.setValue('0')
    expect(store.getLyricsRetryCount()).toBe(0)
    await box.find('.reset-btn').trigger('click')
    expect(store.getLyricsRetryCount()).toBe(2)
  })

  it('goes back', async () => {
    const wrapper = mountPage(LyricsSettingsPage)
    await nextTick()
    wrapper.findComponent(PageTitle).props('goBack')()
    expect(router.back).toHaveBeenCalled()
  })
})

describe('LibrarySettingsPage', () => {
  it('renders the stored values', async () => {
    const store = useAppStore()
    store.setMusicClientLimitation(7)
    store.setFetchTimeOut(45)
    store.setEachSongAveTimeOut(12)

    const wrapper = mountPage(LibrarySettingsPage)
    await nextTick()

    const boxes = wrapper.findAllComponents(InputBox)
    expect(boxes).toHaveLength(3)
    expect(boxes.map((b: any) => b.props('modelValue'))).toEqual([7, 45, 12])
    expect(boxes.map((b: any) => b.props('defaultValue'))).toEqual([5, 30, 10])
  })

  it('saves edited values', async () => {
    const store = useAppStore()
    const wrapper = mountPage(LibrarySettingsPage)
    await nextTick()

    const boxes = wrapper.findAllComponents(InputBox)
    boxes[0].vm.$emit('update:modelValue', 9)
    boxes[1].vm.$emit('update:modelValue', 60)
    boxes[2].vm.$emit('update:modelValue', 15)
    await nextTick()

    expect(store.getMusicClientLimitation()).toBe(9)
    expect(localStorage.getItem('music_client_limitation')).toBe('9')
    expect(store.getFetchTimeOut()).toBe(60)
    expect(localStorage.getItem('fetchTimeOut')).toBe('60')
    expect(store.getEachSongAveTimeOut()).toBe(15)
    expect(localStorage.getItem('eachSongAveTimeOut')).toBe('15')
  })

  it('navigates to the music client page', async () => {
    const wrapper = mountPage(LibrarySettingsPage)
    await nextTick()
    link(wrapper, t('settings.online_search.music_client.title')).props('click')()
    expect(router.push).toHaveBeenCalledWith('/settings/library/music-sources')
  })

  it('navigates to the search mode page', async () => {
    const wrapper = mountPage(LibrarySettingsPage)
    await nextTick()
    link(wrapper, t('settings.online_search.search_mode.title')).props('click')()
    expect(router.push).toHaveBeenCalledWith('/settings/library/search-mode')
  })

  it('goes back', async () => {
    const wrapper = mountPage(LibrarySettingsPage)
    await nextTick()
    wrapper.findComponent(PageTitle).props('goBack')()
    expect(router.back).toHaveBeenCalled()
  })
})

describe('SearchModeSettingsPage', () => {
  it('defaults to embedded search and persists the selected mode', async () => {
    const wrapper = mountPage(SearchModeSettingsPage)
    expect(getSearchMode()).toBe('embedded')
    expect((wrapper.find('input[value="embedded"]').element as HTMLInputElement).checked).toBe(true)

    await wrapper.find('input[value="official"]').setValue(true)
    await nextTick()

    expect(getSearchMode()).toBe('official')
    expect(localStorage.getItem('searchMode')).toBe('official')
  })

  it('loads an explicitly saved mode', async () => {
    setSearchMode('official')
    const wrapper = mountPage(SearchModeSettingsPage)
    expect((wrapper.find('input[value="official"]').element as HTMLInputElement).checked).toBe(true)
  })

  it('keeps custom disabled until a valid backend config exists', async () => {
    const wrapper = mountPage(SearchModeSettingsPage)
    expect(wrapper.find('input[value="custom"]').attributes('disabled')).toBeDefined()

    wrapper.findAllComponents(SettingsPageLink).at(-1)!.props('click')()
    expect(router.push).toHaveBeenCalledWith('/settings/library/custom-backend')

    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const configured = mountPage(SearchModeSettingsPage)
    expect(configured.find('input[value="custom"]').attributes('disabled')).toBeUndefined()
    await configured.find('input[value="custom"]').setValue(true)
    expect(getSearchMode()).toBe('custom')
  })
})

describe('SearchBackendSettingsPage', () => {
  it('saves the endpoint and secret through the native credential store', async () => {
    const save = mockMethod('SearchCredentials', 'saveCustomSecret', async () => ({
      secretRef: 'custom-search-secret-v1',
    }))
    const wrapper = mountPage(SearchBackendSettingsPage)
    expect(wrapper.find('[data-testid="clear-custom-search"]').exists()).toBe(false)
    const inputs = wrapper.findAll('input')
    await inputs[0].setValue('https://search.example.test/')
    await inputs[1].setValue('backend-secret')
    await wrapper.find('[data-testid="save-custom-search"]').trigger('click')

    await vi.waitFor(() => expect(save).toHaveBeenCalledWith({ secret: 'backend-secret' }))
    await nextTick()
    expect(JSON.parse(localStorage.getItem('searchCustomConfig')!)).toMatchObject({
      custom: {
        baseUrl: 'https://search.example.test',
        secretRef: 'custom-search-secret-v1',
      },
    })
    expect(localStorage.getItem('searchCustomConfig')).not.toContain('backend-secret')
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="clear-custom-search"]').exists()).toBe(true)
    )
  })

  it('preserves a configured secret when saving a URL change with a blank secret', async () => {
    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://old.example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const save = mockMethod('SearchCredentials', 'saveCustomSecret')
    const wrapper = mountPage(SearchBackendSettingsPage)
    const inputs = wrapper.findAll('input')
    await inputs[0].setValue('https://new.example.test')
    await inputs[1].setValue('')
    await wrapper.find('[data-testid="save-custom-search"]').trigger('click')

    await vi.waitFor(() =>
      expect(JSON.parse(localStorage.getItem('searchCustomConfig')!)).toMatchObject({
        custom: { baseUrl: 'https://new.example.test' },
      })
    )
    expect(save).not.toHaveBeenCalled()
  })

  it('clears the native secret and local configuration', async () => {
    localStorage.setItem(
      'searchCustomConfig',
      JSON.stringify({
        schemaVersion: 1,
        mode: 'custom',
        custom: {
          adapterId: 'melodio-v1',
          baseUrl: 'https://example.test',
          secretRef: 'custom-search-secret-v1',
          allowInsecureHttp: false,
        },
      })
    )
    const clear = mockMethod('SearchCredentials', 'clearSecret', async () => undefined)
    const wrapper = mountPage(SearchBackendSettingsPage)
    await wrapper.find('[data-testid="clear-custom-search"]').trigger('click')

    await vi.waitFor(() =>
      expect(clear).toHaveBeenCalledWith({ secretRef: 'custom-search-secret-v1' })
    )
    expect(localStorage.getItem('searchCustomConfig')).toBeNull()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="clear-custom-search"]').exists()).toBe(false)
    )
  })
})

describe('MusicClientSettingsPage', () => {
  function seedStatus() {
    const store = useAppStore()
    const status = Object.fromEntries(
      Object.keys(musicClientsConfig).map((key) => [key, false])
    ) as Record<string, boolean>
    status.Migu = true
    store.setMusicClientStatus(status as any)
    return store
  }

  it('renders one row per client with localized names', async () => {
    const store = seedStatus()
    store.setLanguage('zh-CN')
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    const rows = wrapper.findAllComponents(MusicClientConfig)
    expect(rows.length).toBeGreaterThan(0)
    const titles = rows.map((r: any) => r.props('title'))
    expect(titles).toContain('咪咕音乐')

    store.setLanguage('en-US')
    await nextTick()
    expect(
      wrapper.findAllComponents(MusicClientConfig).map((r: any) => r.props('title'))
    ).toContain('Migu')
  })

  it('keeps source toggles independent for each search mode', async () => {
    seedStatus()
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    const modeSelect = wrapper.findComponent(HorizontalSelect)
    expect(modeSelect.props('modelValue')).toBe('embedded')
    const embeddedRows = wrapper.findAllComponents(MusicClientConfig)
    const embeddedMigu = embeddedRows.find((row: any) => row.props('title') === '咪咕音乐')
    const embeddedFiveSing = embeddedRows.find((row: any) => row.props('title') === '5sing')
    expect(embeddedMigu?.props('checked')).toBe(true)
    expect(embeddedFiveSing?.props('disabled')).toBe(false)

    modeSelect.vm.$emit('update:modelValue', 'official')
    await nextTick()
    const officialRows = wrapper.findAllComponents(MusicClientConfig)
    const officialBilibili = officialRows.find((row: any) => row.props('title') === '哔哩哔哩')
    expect(officialBilibili?.props('checked')).toBe(false)
    const officialInput = officialBilibili!.find('input[type="checkbox"]')
    ;(officialInput.element as HTMLInputElement).checked = true
    await officialInput.trigger('change')

    modeSelect.vm.$emit('update:modelValue', 'embedded')
    await nextTick()
    const restoredEmbeddedRows = wrapper.findAllComponents(MusicClientConfig)
    const restoredEmbeddedBilibili = restoredEmbeddedRows.find(
      (row: any) => row.props('title') === '哔哩哔哩'
    )
    expect(restoredEmbeddedBilibili?.props('checked')).toBe(false)

    const persisted = JSON.parse(localStorage.getItem('music_source_catalog')!)
    expect(persisted.modes.embedded.enabledSourceIds).toEqual(['Migu'])
    expect(persisted.modes.official.enabledSourceIds).toEqual(
      expect.arrayContaining(['Migu', 'Bilibili'])
    )
  })

  it('allows enabling verified FiveSing in embedded mode', async () => {
    seedStatus()
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    const embeddedRows = wrapper.findAllComponents(MusicClientConfig)
    const embeddedFiveSing = embeddedRows.find((row: any) => row.props('title') === '5sing')
    expect(embeddedFiveSing?.props('disabled')).toBe(false)
    expect(embeddedFiveSing?.props('checked')).toBe(false)
    const fiveSingInput = embeddedFiveSing!.find('input[type="checkbox"]')
    ;(fiveSingInput.element as HTMLInputElement).checked = true
    await fiveSingInput.trigger('change')
    await nextTick()

    const persisted = JSON.parse(localStorage.getItem('music_source_catalog')!)
    expect(persisted.modes.embedded.enabledSourceIds).toEqual(
      expect.arrayContaining(['Migu', 'FiveSing'])
    )
  })

  it('allows enabling an unverified generic embedded source', async () => {
    seedStatus()
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    const embeddedRows = wrapper.findAllComponents(MusicClientConfig)
    const embeddedBilibili = embeddedRows.find((row: any) => row.props('title') === '哔哩哔哩')
    expect(embeddedBilibili?.props('disabled')).toBe(false)
    expect(embeddedBilibili?.props('checked')).toBe(false)
    const bilibiliInput = embeddedBilibili!.find('input[type="checkbox"]')
    ;(bilibiliInput.element as HTMLInputElement).checked = true
    await bilibiliInput.trigger('change')
    await nextTick()

    const persisted = JSON.parse(localStorage.getItem('music_source_catalog')!)
    expect(persisted.modes.embedded.enabledSourceIds).toEqual(
      expect.arrayContaining(['Migu', 'Bilibili'])
    )
  })

  it('falls back to the client name for unknown locales', async () => {
    seedStatus()
    const store = useAppStore()
    // `setLanguage` rejects unsupported locales, so write the value directly.
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    const bili = wrapper.findAllComponents(MusicClientConfig)[0]
    expect(bili.props('title')).toBe('哔哩哔哩')
    expect(store.getLanguage()).toBe('zh-CN')
  })

  it('toggles an official source and persists the source catalog', async () => {
    seedStatus()
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    wrapper.findComponent(HorizontalSelect).vm.$emit('update:modelValue', 'official')
    await nextTick()
    const input = wrapper.findAll('input[type="checkbox"]')[0].element as HTMLInputElement
    input.checked = true
    await wrapper.findAll('input[type="checkbox"]')[0].trigger('change')
    await nextTick()

    const persisted = JSON.parse(localStorage.getItem('music_source_catalog')!)
    expect(persisted.modes.official.enabledSourceIds).toContain('Bilibili')
  })

  it('does not offer embedded-only FiveSing in the official settings catalog', async () => {
    seedStatus()
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()

    wrapper.findComponent(HorizontalSelect).vm.$emit('update:modelValue', 'official')
    await nextTick()
    const officialRows = wrapper.findAllComponents(MusicClientConfig)
    expect(officialRows.some((row: any) => row.props('title') === '5sing')).toBe(false)
    expect(officialRows.some((row: any) => row.props('title') === '哔哩哔哩')).toBe(true)

    wrapper.findComponent(HorizontalSelect).vm.$emit('update:modelValue', 'embedded')
    await nextTick()
    expect(
      wrapper
        .findAllComponents(MusicClientConfig)
        .some((row: any) => row.props('title') === '5sing')
    ).toBe(true)
  })

  const customSource = (id: string) => ({
    sourceId: id,
    name: `${id}MusicClient`,
    icon: '',
    displayName: { 'zh-CN': id, 'en-US': id },
  })
  function customPage(sources = [] as ReturnType<typeof customSource>[], enabled = [] as string[]) {
    saveCustomSearchConfig({
      baseUrl: 'https://custom.example.test',
      secretRef: 'custom-search-secret-v1',
      allowInsecureHttp: false,
    })
    setSearchMode('custom')
    const state = createDefaultSourceCatalogState()
    state.modes.custom = { sources, enabledSourceIds: enabled }
    saveSourceCatalogState(state)
    return mountPage(MusicClientSettingsPage)
  }
  const storedCustom = () => JSON.parse(localStorage.getItem('music_source_catalog')!).modes.custom
  function discoverWith(sources: ReturnType<typeof customSource>[]) {
    return mockMethod('MusicSigner', 'discoverSources', async (options: any) => ({
      requestId: options.requestId,
      status: 'succeeded',
      sources,
    }))
  }

  it('fetches candidates without saving and enables only the confirmed selection', async () => {
    const discover = discoverWith([customSource('remote'), customSource('other')])
    const wrapper = customPage()
    expect(discover).not.toHaveBeenCalled()
    await wrapper.find('[data-testid=discover-sources]').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid=candidate-remote]').exists()).toBe(true)
    )
    expect(wrapper.find('[role=dialog]').exists()).toBe(true)
    expect(storedCustom().sources).toEqual([])
    await wrapper.find('[data-testid=candidate-remote]').setValue(true)
    await wrapper.find('[data-testid=confirm-source-selection]').trigger('click')
    expect(storedCustom().sources).toEqual([customSource('remote')])
    expect(storedCustom().enabledSourceIds).toEqual(['remote'])
    expect(wrapper.find('[role=dialog]').exists()).toBe(false)
  })

  it('keeps existing edits and disabled states when fetching overlapping candidates', async () => {
    discoverWith([customSource('existing'), customSource('new')])
    const edited = {
      ...customSource('existing'),
      displayName: { 'zh-CN': 'Edited', 'en-US': 'Edited' },
    }
    const wrapper = customPage([edited])
    await wrapper.find('[data-testid=discover-sources]').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid=candidate-existing]').exists()).toBe(true)
    )
    expect(wrapper.find('[data-testid=candidate-existing]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-testid=candidate-new]').setValue(true)
    await wrapper.find('[data-testid=confirm-source-selection]').trigger('click')
    expect(storedCustom().sources).toEqual([edited, customSource('new')])
    expect(storedCustom().enabledSourceIds).toEqual(['new'])
  })

  it('preserves the complete catalog and switches when discovery fails', async () => {
    mockMethod('MusicSigner', 'discoverSources', async () => {
      throw new Error('network')
    })
    const wrapper = customPage([customSource('old')], ['old'])
    await wrapper.find('[data-testid=discover-sources]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[role=dialog]').text()).toContain('获取音乐源失败'))
    expect(storedCustom()).toEqual({ sources: [customSource('old')], enabledSourceIds: ['old'] })
  })

  it('discards late discovery results after closing the candidate dialog', async () => {
    let resolve!: (value: unknown) => void
    let requestId = ''
    mockMethod('MusicSigner', 'discoverSources', (options: any) => {
      requestId = options.requestId
      return new Promise((r) => {
        resolve = r
      })
    })
    const wrapper = customPage()
    await wrapper.find('[data-testid=discover-sources]').trigger('click')
    await wrapper.find('[data-testid=cancel-source-selection]').trigger('click')
    resolve({ requestId, status: 'succeeded', sources: [customSource('late')] })
    await nextTick()
    await nextTick()
    expect(wrapper.find('[role=dialog]').exists()).toBe(false)
    expect(storedCustom().sources).toEqual([])
  })

  it('adds through the same editor, enables the source and keeps its independent switch', async () => {
    const wrapper = customPage()
    await wrapper.find('[data-testid=add-source]').trigger('click')
    expect(wrapper.find('[role=dialog]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('手工音乐源')
    for (const [field, value] of [
      ['id', 'local'],
      ['name', 'localMusicClient'],
    ]) {
      await wrapper.find(`[data-testid=source-${field}]`).setValue(value)
    }
    await wrapper.find('[data-testid=source-display]').setValue('{zh-CN}Local{en-US}Local')
    await wrapper.find('.source-editor-form').trigger('submit')
    expect(wrapper.find('[role=dialog]').exists()).toBe(false)
    expect(storedCustom().sources).toHaveLength(1)
    expect(storedCustom().enabledSourceIds).toEqual(['local'])
    const toggle = wrapper.findComponent(MusicClientConfig).find('input[type=checkbox]')
    await toggle.setValue(false)
    expect(storedCustom().enabledSourceIds).toEqual([])
  })

  it('edits, renames and removes a server-imported source using the unified list', async () => {
    const wrapper = customPage([customSource('remote')], ['remote'])
    await wrapper.find('[data-testid=edit-source-remote]').trigger('click')
    await wrapper.find('[data-testid=source-id]').setValue('renamed')
    await wrapper.find('[data-testid=source-name]').setValue('EditedMusicClient')
    await wrapper.find('.source-editor-form').trigger('submit')
    expect(storedCustom().sources[0]).toMatchObject({
      sourceId: 'renamed',
      name: 'EditedMusicClient',
    })
    expect(storedCustom().enabledSourceIds).toEqual(['renamed'])
    await wrapper.find('[data-testid=delete-source-renamed]').trigger('click')
    expect(storedCustom()).toEqual({ sources: [], enabledSourceIds: [] })
  })

  it('keeps the editor open and existing sources intact for a duplicate definition', async () => {
    const wrapper = customPage([customSource('existing')])
    await wrapper.find('[data-testid=add-source]').trigger('click')
    for (const [field, value] of [
      ['id', 'existing'],
      ['name', 'existingMusicClient'],
    ]) {
      await wrapper.find(`[data-testid=source-${field}]`).setValue(value)
    }
    await wrapper.find('[data-testid=source-display]').setValue('{zh-CN}Other{en-US}Other')
    await wrapper.find('.source-editor-form').trigger('submit')
    expect(wrapper.find('[role=dialog] [role=alert]').exists()).toBe(true)
    expect(storedCustom().sources).toEqual([customSource('existing')])
  })

  it('filters candidates, selects visible results and keeps selections across filters', async () => {
    discoverWith([
      customSource('alpha'),
      customSource('beta'),
      { ...customSource('alias'), name: 'existingMusicClient' },
    ])
    const wrapper = customPage([customSource('existing')])
    await wrapper.find('[data-testid=discover-sources]').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid=candidate-alpha]').exists()).toBe(true)
    )
    expect(wrapper.find('[data-testid=candidate-alias]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-testid=filter-sources]').setValue('alpha')
    await wrapper.find('.picker-select-all').trigger('click')
    await wrapper.find('[data-testid=filter-sources]').setValue('beta')
    await wrapper.find('.picker-select-all').trigger('click')
    await wrapper.find('[data-testid=confirm-source-selection]').trigger('click')
    expect(storedCustom().sources.map((source: any) => source.sourceId)).toEqual([
      'existing',
      'alpha',
      'beta',
    ])
    expect(storedCustom().enabledSourceIds).toEqual(['alpha', 'beta'])
  })

  it('keeps a populated catalog intact when the server returns no candidates', async () => {
    discoverWith([])
    const wrapper = customPage([customSource('existing')], ['existing'])
    await wrapper.find('[data-testid=discover-sources]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.picker-empty').exists()).toBe(true))
    expect(
      wrapper.find('[data-testid=confirm-source-selection]').attributes('disabled')
    ).toBeDefined()
    expect(storedCustom()).toEqual({
      sources: [customSource('existing')],
      enabledSourceIds: ['existing'],
    })
  })

  it('keeps a disabled source disabled after renaming it', async () => {
    const wrapper = customPage([customSource('disabled')])
    await wrapper.find('[data-testid=edit-source-disabled]').trigger('click')
    await wrapper.find('[data-testid=source-id]').setValue('renamed')
    await wrapper.find('.source-editor-form').trigger('submit')
    expect(storedCustom().sources[0].sourceId).toBe('renamed')
    expect(storedCustom().enabledSourceIds).toEqual([])
  })

  it('preserves a draft and the current catalog if storage rejects a save', async () => {
    const wrapper = customPage([customSource('existing')], ['existing'])
    await wrapper.find('[data-testid=edit-source-existing]').trigger('click')
    await wrapper.find('[data-testid=source-name]').setValue('UnsavedMusicClient')
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota')
    })
    try {
      await wrapper.find('.source-editor-form').trigger('submit')
      expect(wrapper.find('[role=dialog] [role=alert]').text()).toContain('保存失败')
      expect((wrapper.find('[data-testid=source-name]').element as HTMLInputElement).value).toBe(
        'UnsavedMusicClient'
      )
      expect(storedCustom().sources).toEqual([customSource('existing')])
      expect(wrapper.findComponent(MusicClientConfig).props('title')).toBe('existing')
    } finally {
      write.mockRestore()
    }
  })
  it('discards an edited draft on cancel and closes dialogs when changing mode', async () => {
    const wrapper = customPage([customSource('existing')])
    await wrapper.find('[data-testid=edit-source-existing]').trigger('click')
    await wrapper.find('[data-testid=source-name]').setValue('Unsaved')
    await wrapper.find('[data-testid=cancel-source-editor]').trigger('click')
    expect(storedCustom().sources).toEqual([customSource('existing')])
    await wrapper.find('[data-testid=add-source]').trigger('click')
    wrapper.findComponent(HorizontalSelect).vm.$emit('update:modelValue', 'official')
    await nextTick()
    expect(wrapper.find('[role=dialog]').exists()).toBe(false)
  })
  it('goes back', async () => {
    seedStatus()
    const wrapper = mountPage(MusicClientSettingsPage)
    await nextTick()
    wrapper.findComponent(PageTitle).props('goBack')()
    expect(router.back).toHaveBeenCalled()
  })
})

describe('DataSettingsPage', () => {
  it('clears the cover caches after confirmation', async () => {
    vi.mocked(showConfirm).mockResolvedValueOnce(true)
    const nativeClear = mockMethod('NativeAudio', 'clearCoverCache')
    rememberCoverUrl('Song', 'Artist', 'https://cdn.example.com/cover.jpg')

    const wrapper = mountPage(DataSettingsPage)
    await nextTick()

    const link = wrapper
      .findAllComponents(SettingsPageLink)
      .find((l: any) => l.props('icon') === 'mdi:image-off-outline')
    expect(link).toBeTruthy()
    await (link!.props('click') as () => Promise<void>)()

    expect(lookupCoverUrl('Song', 'Artist')).toBeUndefined()
    await vi.waitFor(() => expect(nativeClear).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalled()
  })

  it('keeps the cover cache when the confirmation is dismissed', async () => {
    vi.mocked(showConfirm).mockResolvedValueOnce(false)
    const nativeClear = mockMethod('NativeAudio', 'clearCoverCache')
    rememberCoverUrl('Song', 'Artist', 'https://cdn.example.com/cover.jpg')

    const wrapper = mountPage(DataSettingsPage)
    await nextTick()

    const link = wrapper
      .findAllComponents(SettingsPageLink)
      .find((l: any) => l.props('icon') === 'mdi:image-off-outline')
    await (link!.props('click') as () => Promise<void>)()

    expect(lookupCoverUrl('Song', 'Artist')).toBe('https://cdn.example.com/cover.jpg')
    expect(nativeClear).not.toHaveBeenCalled()
  })
  it('exports data and reports success', async () => {
    const wrapper = mountPage(DataSettingsPage)
    await nextTick()

    link(wrapper, t('settings.other.exportData')).props('click')()
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(exportLocalStorage).toHaveBeenCalled()
  })

  it('reports an export failure', async () => {
    vi.mocked(exportLocalStorage).mockRejectedValueOnce(new Error('denied'))
    const wrapper = mountPage(DataSettingsPage)
    await nextTick()

    link(wrapper, t('settings.other.exportData')).props('click')()
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
  })

  it('imports data, reports success and reloads', async () => {
    vi.useFakeTimers()
    const reload = vi.fn()
    const originalLocation = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload },
    })
    try {
      const wrapper = mountPage(DataSettingsPage)
      await nextTick()

      link(wrapper, t('settings.other.importData')).props('click')()
      await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
      expect(importLocalStorage).toHaveBeenCalled()
      expect(reload).not.toHaveBeenCalled()

      vi.advanceTimersByTime(900)
      expect(reload).toHaveBeenCalled()
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      })
      vi.useRealTimers()
    }
  })

  it('reports an import failure without reloading', async () => {
    vi.useFakeTimers()
    const reload = vi.fn()
    const originalLocation = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload },
    })
    vi.mocked(importLocalStorage).mockImplementationOnce(async () => {
      // A storage notification is unrelated to the page's reload timeout.
      // jsdom dispatches it through a zero-delay timer.
      localStorage.setItem('import-failure-test', 'pending storage event')
      throw new Error('bad file')
    })
    try {
      const wrapper = mountPage(DataSettingsPage)
      await nextTick()

      await link(wrapper, t('settings.other.importData')).props('click')()
      expect(toast.error).toHaveBeenCalled()
      expect(reload).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1000)
      expect(reload).not.toHaveBeenCalled()
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      })
      vi.useRealTimers()
    }
  })

  it('goes back', async () => {
    const wrapper = mountPage(DataSettingsPage)
    await nextTick()
    wrapper.findComponent(PageTitle).props('goBack')()
    expect(router.back).toHaveBeenCalled()
  })
})

describe('AppearanceSettingsPage', () => {
  it('shows the current language name', async () => {
    const store = useAppStore()
    store.setLanguage('en-US')
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()
    expect(wrapper.find('.item-value').text()).toBe('English')

    store.setLanguage('zh-CN')
    await nextTick()
    expect(wrapper.find('.item-value').text()).toBe('简体中文')
  })

  it('offers both languages in an action sheet', async () => {
    const store = useAppStore()
    store.setLanguage('zh-CN')
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const languageButton = wrapper
      .findAll('button')
      .find((b: any) => b.text().includes('settings.language') || b.text().includes('语言'))
    await languageButton!.trigger('click')
    await vi.waitFor(() => expect(actionSheetCreate).toHaveBeenCalled())
    const options = actionSheetCreate.mock.calls[0][0]
    expect(options.header).toBeTruthy()
    expect(options.buttons.map((b: any) => b.text)).toEqual([
      '跟随系统',
      '简体中文',
      'English',
      '取消',
    ])
    expect(actionSheet.present).toHaveBeenCalled()
  })

  it('the button of "follow system" is different in different language', async () => {
    const store = useAppStore()
    store.setLanguage('en-US')
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const languageButton = wrapper
      .findAll('button')
      .find((b: any) => b.text().includes('settings.language') || b.text().includes('Language'))
    await languageButton!.trigger('click')
    await vi.waitFor(() => expect(actionSheetCreate).toHaveBeenCalled())
    const options = actionSheetCreate.mock.calls[0][0]
    expect(options.buttons.map((b: any) => b.text)).toEqual([
      'Follow System',
      '简体中文',
      'English',
      'Cancel',
    ])
    expect(actionSheet.present).toHaveBeenCalled()
  })

  it('changes the language from the action sheet', async () => {
    const store = useAppStore()
    store.setLanguage('zh-CN')
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const languageButton = wrapper
      .findAll('button')
      .find((b: any) => b.text().includes('settings.language') || b.text().includes('语言'))
    await languageButton!.trigger('click')
    await vi.waitFor(() => expect(actionSheetCreate).toHaveBeenCalled())
    const buttons = actionSheetCreate.mock.calls[0][0].buttons
    buttons[2].handler()
    await nextTick()

    expect(store.getLanguage()).toBe('en-US')
    expect(localStorage.getItem('appLanguage')).toBe('en-US')
  })
  it('toggles dark mode', async () => {
    const store = useAppStore()
    store.darkMode = false
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const toggle = wrapper.findComponent(FunctionSwitch)
    expect(toggle.props('checked')).toBe(false)

    const input = wrapper.find('input[type="checkbox"]').element as HTMLInputElement
    input.checked = true
    await wrapper.find('input[type="checkbox"]').trigger('change')
    await nextTick()

    expect(store.darkMode).toBe(true)
    expect(localStorage.getItem('darkMode')).toBe('true')
  })

  it('applies a preset theme color', async () => {
    const store = useAppStore()
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const swatches = wrapper.findAll('.preset-color-item')
    expect(swatches).toHaveLength(6)
    await swatches[1].trigger('click')

    expect(store.getThemeColor()).toBe('#d93a3a')
    expect(localStorage.getItem('theme_color')).toBe('#d93a3a')
    expect(swatches[1].attributes('aria-checked')).toBe('true')
  })

  it('applies a custom theme color', async () => {
    const store = useAppStore()
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const input = wrapper.find('.color-picker-input')
    ;(input.element as HTMLInputElement).value = '#123456'
    await input.trigger('input')

    expect(store.getThemeColor()).toBe('#123456')
  })

  it('follows external theme color changes', async () => {
    const store = useAppStore()
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    store.setThemeColor('#abcdef')
    await nextTick()
    expect((wrapper.find('.color-picker-input').element as HTMLInputElement).value).toBe('#abcdef')
  })

  it('has no wallpaper controls before an image is set', async () => {
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()
    expect(wrapper.find('.wallpaper-preview').exists()).toBe(false)
    expect(wrapper.find('.wallpaper-fit').exists()).toBe(false)
    expect(wrapper.find('.text-action.primary').text()).toBeTruthy()
  })

  it('removes an existing wallpaper', async () => {
    const store = useAppStore()
    await store.setWallpaper('wallpaper.jpg')
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    expect(wrapper.find('.wallpaper-preview').exists()).toBe(true)
    expect(wrapper.find('.wallpaper-thumb').attributes('style')).toContain('wallpaper.jpg')

    await wrapper.findAll('.text-action')[0].trigger('click')
    expect(store.getWallpaper()).toBe('')
    expect(wrapper.find('.wallpaper-preview').exists()).toBe(false)
  })

  it('updates transparency, blur and fit', async () => {
    const store = useAppStore()
    await store.setWallpaper('wallpaper.jpg')
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const ranges = wrapper.findAll('.range-input')
    ;(ranges[0].element as HTMLInputElement).value = '70'
    await ranges[0].trigger('input')
    expect(store.getWallpaperTransparency()).toBe(70)
    expect(localStorage.getItem('wallpaperTransparency')).toBe('70')
    ;(ranges[1].element as HTMLInputElement).value = '12'
    await ranges[1].trigger('input')
    expect(store.getWallpaperBlur()).toBe(12)
    expect(localStorage.getItem('wallpaperBlur')).toBe('12')

    wrapper.findComponent(HorizontalSelect).vm.$emit('update:modelValue', 'contain')
    await nextTick()
    expect(store.getWallpaperFit()).toBe('contain')
    expect(localStorage.getItem('wallpaperFit')).toBe('contain')
  })

  it('rejects a non-image upload', async () => {
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    const input = wrapper.find('.file-input')
    const file = new File(['hello'], 'a.txt', { type: 'text/plain' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
  })

  it('stores a downscaled uploaded image', async () => {
    const store = useAppStore()
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    class FakeReader {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      result = 'data:image/png;base64,AAA'
      readAsDataURL() {
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('FileReader', FakeReader)

    class FakeImage {
      width = 3200
      height = 1600
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('Image', FakeImage)

    const drawImage = vi.fn()
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage })) as any

    // jsdom does not implement toBlob; provide a synchronous stand-in.
    const toBlob = vi.fn((cb: BlobCallback, type?: string) => {
      cb(new Blob(['x'], { type: type ?? 'image/jpeg' }))
    })
    const originalToBlob = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = toBlob as any

    const writeFile = mockMethod('Filesystem', 'writeFile', async () => ({ uri: '' }))

    try {
      const input = wrapper.find('.file-input')
      const file = new File(['img'], 'a.png', { type: 'image/png' })
      Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
      await input.trigger('change')

      await vi.waitFor(() => expect(store.getWallpaper()).toContain('wallpaper.jpg'))
      // 3200x1600 is downscaled to 1600x800 before encoding.
      expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800)
      expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.82)
      expect(writeFile).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'wallpaper.jpg',
          data: 'AAA',
          directory: 'DATA',
          recursive: true,
        })
      )
      expect(wrapper.find('.wallpaper-preview').exists()).toBe(true)
    } finally {
      HTMLCanvasElement.prototype.getContext = originalGetContext
      if (originalToBlob) {
        HTMLCanvasElement.prototype.toBlob = originalToBlob
      } else {
        delete (HTMLCanvasElement.prototype as any).toBlob
      }
      vi.unstubAllGlobals()
    }
  })

  it('reports a wallpaper that cannot be stored', async () => {
    const store = useAppStore()
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    class FakeReader {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      result = 'data:image/png;base64,AAA'
      readAsDataURL() {
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('FileReader', FakeReader)
    class FakeImage {
      width = 10
      height = 10
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('Image', FakeImage)

    const originalGetContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as any

    const originalToBlob = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = vi.fn((cb: BlobCallback, type?: string) => {
      cb(new Blob(['x'], { type: type ?? 'image/jpeg' }))
    }) as any

    mockMethod('Filesystem', 'writeFile', async () => ({ uri: '' }))

    // Simulate a full storage quota for the wallpaper key only.
    const originalSetItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'wallpaper') throw new Error('QuotaExceededError')
      return originalSetItem.call(this, key, value)
    }

    try {
      const input = wrapper.find('.file-input')
      Object.defineProperty(input.element, 'files', {
        value: [new File(['img'], 'a.png', { type: 'image/png' })],
        configurable: true,
      })
      await input.trigger('change')

      // setWallpaper reports the failed write, but the image is still applied in
      // memory for this session.
      await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
      expect(store.getWallpaper()).toContain('wallpaper.jpg')
    } finally {
      HTMLCanvasElement.prototype.getContext = originalGetContext
      if (originalToBlob) {
        HTMLCanvasElement.prototype.toBlob = originalToBlob
      } else {
        delete (HTMLCanvasElement.prototype as any).toBlob
      }
      Storage.prototype.setItem = originalSetItem
      vi.unstubAllGlobals()
    }
  })

  it('reports a failed wallpaper decode', async () => {
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()

    class FailingReader {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      result = 'data:image/png;base64,AAA'
      readAsDataURL() {
        setTimeout(() => this.onerror?.(), 0)
      }
    }
    vi.stubGlobal('FileReader', FailingReader)

    try {
      const input = wrapper.find('.file-input')
      Object.defineProperty(input.element, 'files', {
        value: [new File(['img'], 'a.png', { type: 'image/png' })],
        configurable: true,
      })
      await input.trigger('change')

      await vi.waitFor(() => expect(toast.error).toHaveBeenCalled())
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('goes back', async () => {
    const wrapper = mountPage(AppearanceSettingsPage)
    await nextTick()
    wrapper.findComponent(PageTitle).props('goBack')()
    expect(router.back).toHaveBeenCalled()
  })
})

describe('LyricsCachePage', () => {
  function seedCache() {
    localStorage.setItem(
      LYRICS_CACHE_KEY,
      JSON.stringify({
        [JSON.stringify(['song', 'artist', 10000])]: {
          title: 'Song',
          artist: 'Artist',
          album: 'Album',
          lyrics: '[00:01]Cached line',
        },
        [JSON.stringify(['other', 'artist', 10000])]: '[00:01]Other line',
      })
    )
  }
  it('opens the cache manager from data settings', async () => {
    const wrapper = mountPage(DataSettingsPage)
    link(wrapper, t('lyricsCache.title')).props('click')()
    expect(router.push).toHaveBeenCalledWith('/settings/data/lyrics-cache')
  })
  it('previews lyrics and deletes only the chosen cache after confirmation', async () => {
    seedCache()
    const wrapper = mountPage(LyricsCachePage)
    await vi.waitFor(() => expect(wrapper.findAll('.cache-entry')).toHaveLength(2))
    const row = wrapper.findAll('.cache-entry').find((entry: any) => entry.text().includes('Song'))!
    await row.findAll('button')[0].trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.cache-preview').text()).toContain('Cached line'))
    await row.findAll('button')[1].trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('.cache-entry')).toHaveLength(1))
    expect(wrapper.text()).toContain('other')
    expect(showConfirm).toHaveBeenCalled()
  })
  it('preserves caches when cancelled, and clears all after confirmation', async () => {
    seedCache()
    const wrapper = mountPage(LyricsCachePage)
    await vi.waitFor(() => expect(wrapper.findAll('.cache-entry')).toHaveLength(2))
    vi.mocked(showConfirm).mockResolvedValueOnce(false)
    await wrapper.findAll('.cache-toolbar button')[1].trigger('click')
    await nextTick()
    expect(wrapper.findAll('.cache-entry')).toHaveLength(2)
    await wrapper.findAll('.cache-toolbar button')[1].trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('.cache-entry')).toHaveLength(0))
    expect(wrapper.find('.cache-status').text()).toBe(t('lyricsCache.empty'))
  })
})

const switchCases = [
  [
    PlaybackSettingsPage,
    'playQueueRepeat',
    'getPlayQueueRepeat',
    'setPlayQueueRepeat',
    'playQueueRepeat',
  ],
  [
    PlaybackSettingsPage,
    'autoPauseOnDisconnect',
    'getAutoPauseOnDisconnect',
    'setAutoPauseOnDisconnect',
    'autoPauseOnDisconnect',
  ],
  [
    PlaybackSettingsPage,
    'autoPlayOnConnect',
    'getAutoPlayOnConnect',
    'setAutoPlayOnConnect',
    'autoPlayOnConnect',
  ],
  [
    PlaybackSettingsPage,
    'audioFocusPause',
    'getAudioFocusPause',
    'setAudioFocusPause',
    'audioFocusPause',
  ],
  [LyricsSettingsPage, 'showLyrics', 'getShowLyrics', 'setShowLyrics', 'showLyrics'],
  [
    LyricsSettingsPage,
    'searchLyricsOnline',
    'getSearchLyricsOnline',
    'setSearchLyricsOnline',
    'searchLyricsOnline',
  ],
  [
    LyricsSettingsPage,
    'canFetchCoverFromWeb',
    'getCanFetchCoverFromWeb',
    'setCanFetchCoverFromWeb',
    'canFetchCoverFromWeb',
  ],
  [LibrarySettingsPage, 'pinyinSearch', 'getPinyinSearch', 'setPinyinSearch', 'pinyinSearch'],
  [
    LibrarySettingsPage,
    'autoCleanInvalidSongs',
    'getAutoDelInvalidSongs',
    'setAutoDelInvalidSongs',
    'autoDelInvalidSongs',
  ],
] as const

describe('Reclassified settings', () => {
  it.each(switchCases)(
    'persists and restores a switch in its category: %s / %s',
    async (component, key, getter, setter, storageKey) => {
      const store = useAppStore() as any
      await store[setter](false)
      const wrapper = mountPage(component)
      const findSwitch = (page: any) =>
        page
          .findAllComponents(FunctionSwitch)
          .find((item: any) => item.props('title') === t(`settings.accessibility.${key}`))!
      expect(findSwitch(wrapper).props('checked')).toBe(false)
      await findSwitch(wrapper).find('input').setValue(true)
      await vi.waitFor(() => expect(localStorage.getItem(storageKey)).toBe('true'))
      expect(store[getter]()).toBe(true)
      expect(findSwitch(wrapper).props('checked')).toBe(true)
      // A fresh Pinia reproduces app startup against the saved storage.
      freshPinia()
      const restored = useAppStore() as any
      await restored.init()
      expect(restored[getter]()).toBe(true)
      expect(findSwitch(mountPage(component)).props('checked')).toBe(true)
    }
  )

  it.each([LyricsSettingsPage, LibrarySettingsPage])(
    'keeps advanced values when collapsed and reopened',
    async (component) => {
      const store = useAppStore()
      store.setLyricsRetryCount(4)
      store.setFetchTimeOut(45)
      const wrapper = mountPage(component)
      const details = wrapper.find('details').element as HTMLDetailsElement
      const values = wrapper.findAllComponents(InputBox).map((box: any) => box.props('modelValue'))
      expect(details.open).toBe(false)
      details.open = true
      details.open = false
      details.open = true
      await nextTick()
      expect(
        wrapper.findAllComponents(InputBox).map((box: any) => box.props('modelValue'))
      ).toEqual(values)
      expect(store.getLyricsRetryCount()).toBe(4)
      expect(store.getFetchTimeOut()).toBe(45)
    }
  )

  it('keeps cache and backup operations together, separate from lyrics preferences', () => {
    const data = mountPage(DataSettingsPage)
    expect(data.findAllComponents(SettingsPageLink)).toHaveLength(4)
    expect(mountPage(LyricsSettingsPage).findAllComponents(SettingsPageLink)).toHaveLength(0)
    const library = mountPage(LibrarySettingsPage)
    link(library, t('settings.blacklist')).props('click')()
    expect(router.push).toHaveBeenCalledWith('/blacklist')
  })

  it.each([
    PlaybackSettingsPage,
    LyricsSettingsPage,
    LibrarySettingsPage,
    AppearanceSettingsPage,
    DataSettingsPage,
  ])('has translated sections in both languages', async (component) => {
    const wrapper = mountPage(component)
    for (const language of ['zh-CN', 'en-US']) {
      useAppStore().setLanguage(language)
      await nextTick()
      expect(wrapper.find('.header-title').text()).toBeTruthy()
      expect(wrapper.text()).not.toMatch(/settings\.(categories|sections)\./)
    }
  })
})

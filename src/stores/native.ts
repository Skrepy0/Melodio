import { registerPlugin } from '@capacitor/core'
import type { SystemBarPlugin } from '@/plugins/system-bar/definitions'
import type { MusicSignerPlugin } from '@/plugins/music-signer/definitions'
import type { DownloaderPlugin } from '@/plugins/downloader/definitions'
import type { EmbeddedPythonPlugin } from '@/plugins/embedded-python/definitions'
import type { SearchCredentialsPlugin } from '@/plugins/search-credentials/definitions'

export const SystemBar = registerPlugin<SystemBarPlugin>('SystemBar')
export const MusicSigner = registerPlugin<MusicSignerPlugin>('MusicSigner')
export const Downloader = registerPlugin<DownloaderPlugin>('Downloader')
export const EmbeddedPython = registerPlugin<EmbeddedPythonPlugin>('EmbeddedPython')
export const SearchCredentials = registerPlugin<SearchCredentialsPlugin>('SearchCredentials')

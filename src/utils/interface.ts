import { musicClientsConfig } from '@/config'
import { LANGS } from '@/i18n'

export interface MusicClientConfiguration {
  name: string
  icon: string
  displayName: {
    [key: string]: string
  }
}
export interface CircleButtonProps {
  icon: string // 图标名称（Iconify 格式，如 'mdi:heart'）
  size?: number | string // 按钮尺寸（宽高），默认 48px
  bgColor?: string // 背景色，默认使用主题的 --bg-header 或当前背景
  iconColor?: string // 图标颜色，默认使用主题的 --text-color
  disabled?: boolean // 是否禁用
  label?: string // 无障碍标签（图标按钮必填）
}
export interface DropdownItem {
  icon?: string
  description: string
  value?: any
  disabled?: boolean
}
export interface DropdownButtonProps {
  // 圆形按钮相关属性（透传）
  visible?: boolean
  buttonIcon?: string // 圆形按钮上的图标，默认 'mdi:dots-horizontal'
  size?: number | string // 按钮尺寸
  bgColor?: string // 按钮背景色
  iconColor?: string // 按钮图标颜色
  disabled?: boolean // 是否禁用按钮
  // 下拉菜单相关属性
  options: DropdownItem[] // 下拉选项列表
  placement?: 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end'
  maxHeight?: string
  itemIconSize?: number // 选项内的图标尺寸
  dx?: number // x轴偏移
  dy?: number // y轴偏移
  label?: string // 触发按钮的无障碍标签
}

export interface HorizontalSelectOption {
  value: any
  label?: string
  description?: string // 兼容 description
  icon?: string
  disabled?: boolean
}

export interface HorizontalSelectProps {
  options: HorizontalSelectOption[]
  modelValue?: any // v-model 绑定的值
  iconSize?: number | string
}
export interface DownloadTaskStatus {
  value: 'queued' | 'downloading' | 'paused' | 'completed' | 'failed'
}

export interface DownloadTaskSnapshot {
  lyric?: string | null
  taskId: string
  songIdentifier: string
  source: string
  name: string
  singers: string
  album: string
  ext: string
  coverUrl: string | null
  fileSizeBytes: number
  duration: number
  downloadUrl: string | null
  downloadUrlStatus: OnlineSong['download_url_status'] | null
  searchKeyword: string | null
  progress: number
  loaded: number
  total: number
  status: DownloadTaskStatus['value']
  errorMessage: string | null
  localPath: string | null
  size: number
  createdAt: number
  updatedAt: number
  completedAt: number | null
}

export interface DownloadHistoryItem {
  taskId: string
  songIdentifier: string
  name: string
  singers: string
  album: string
  ext: string
  coverUrl: string | null
  localPath: string
  size: number
  completedAt: number
  status?: 'completed' | 'cancelled'
}

export interface DownloadTaskActionResult {
  taskId: string
  status: DownloadTaskStatus['value']
}

export interface DownloadTaskCancelResult {
  taskId: string
  status: 'cancelled'
}

export interface DownloadTaskResult {
  taskId: string
  path: string
  uri?: string
  size: number
}

export interface Song {
  /** Unique queue occurrence created by a "play next" request. */
  playNextId?: string
  /** LRC text or an HTTP(S) URL supplied by the online source. */
  lyric?: string | null
  id: string
  displayName: string
  uri: string
  size: number
  mimeType: string
  dateAdded: number
  dateModified: number
  mediaType: string
  duration: number
  title: string
  artist: string
  album: string
  track: number
  year: number
  albumArtUri: string
}

export interface SongItemSelectableProps {
  song: Song
  selectable: boolean
  selected: boolean
  dropdownOpen?: boolean
  onDelete: (song: Song) => void
  showOperations?: boolean
  operations?: DropdownItem[]
  onMenuItemSelect?: (item: DropdownItem) => void
}

export interface NowPlayingSong {
  id: string | number
  name: string
  artist: string
  coverUrl?: string
  audioUrl?: string
}

// 播放列表数据结构
export interface Playlist {
  id: number
  name: string
  description: string // 描述（如“我的最爱”）
  coverUrl?: string
  songCount: number // 包含的歌曲数量
  data: Song[]
}
export interface playData {
  currentIndex: number
  isPlaying: boolean
  mockCurrentTime: number
}
export const emptySong = {
  id: 1,
  displayName: '未知',
  uri: '',
  size: 0,
  mimeType: '',
  dateAdded: 0,
  dateModified: 0,
  mediaType: '',
  duration: 0,
  title: '',
  artist: '未知艺术家',
  album: '未知专辑',
  track: 0,
  year: 0,
  albumArtUri: '',
}
export type PlayMode = 'sequential' | 'repeatOne' | 'shuffle'
export type ShuffleBehavior = 'queue' | 'playback'

export type ClientKey = keyof typeof musicClientsConfig

export type MusicClientStatus = Record<ClientKey, boolean>

export interface OnlineSong {
  source: string
  name: string
  singers: string
  album: string
  ext: string
  file_size_bytes: number
  duration: number
  lyric: string | null
  cover_url: string | null
  download_url: string | null
  download_url_status: {
    ok: boolean
    status_code: number
    reason: string[]
  }
  identifier: string
}

export type I18nMap = Record<string, string>
export type Lang = (typeof LANGS)[number]

import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { Capacitor, registerPlugin } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'
import type { AppUpdaterPlugin, UpdateStatus } from '@/plugins/app-updater/definitions'

const native = registerPlugin<AppUpdaterPlugin>('AppUpdater')

export const useUpdaterStore = defineStore('updater', () => {
  const supported = Capacitor.getPlatform() === 'android'
  const snapshot = ref<UpdateStatus>({
    status: 'idle',
    currentVersion: __APP_VERSION__,
    currentVersionCode: 0,
    downloadedBytes: 0,
    totalBytes: 0,
  })
  const pending = ref(false)
  const cancelling = ref(false)
  const installMessage = ref<'' | 'permissionRequired' | 'installerOpened'>('')
  const busy = computed(
    () => pending.value || ['checking', 'downloading', 'verifying'].includes(snapshot.value.status)
  )
  const progress = computed(() =>
    snapshot.value.totalBytes > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.floor((snapshot.value.downloadedBytes / snapshot.value.totalBytes) * 100)
          )
        )
      : 0
  )
  let listener: PluginListenerHandle | undefined
  let initializing: Promise<void> | undefined
  let generation = 0
  let events = 0

  function failure(error: unknown) {
    const value = error as { code?: string }
    snapshot.value = { ...snapshot.value, status: 'error', errorCode: value?.code || 'NETWORK' }
  }
  async function refresh() {
    if (!supported) return
    const before = events
    const current = generation
    try {
      const result = await native.getStatus()
      if (events === before && current === generation) snapshot.value = result
    } catch (error) {
      if (current === generation) failure(error)
    }
  }
  async function initialize() {
    if (!supported || listener) return
    if (initializing) return initializing
    const current = generation
    initializing = (async () => {
      try {
        const handle = await native.addListener('updateStatus', (value) => {
          if (current !== generation) return
          events++
          snapshot.value = value
        })
        if (current !== generation) {
          await handle.remove()
          return
        }
        listener = handle
        await refresh()
      } catch (error) {
        failure(error)
      } finally {
        initializing = undefined
      }
    })()
    return initializing
  }
  async function action(operation: () => Promise<UpdateStatus>) {
    if (!supported || busy.value) return
    pending.value = true
    installMessage.value = ''
    try {
      snapshot.value = await operation()
    } catch (error) {
      failure(error)
    } finally {
      pending.value = false
    }
  }
  const check = () => action(() => native.checkForUpdate())
  const download = () => action(() => native.downloadUpdate())
  async function cancel() {
    if (
      !supported ||
      cancelling.value ||
      !['downloading', 'verifying'].includes(snapshot.value.status)
    )
      return
    cancelling.value = true
    try {
      snapshot.value = await native.cancelDownload()
    } catch (error) {
      failure(error)
    } finally {
      cancelling.value = false
    }
  }
  async function install() {
    if (!supported || busy.value || snapshot.value.status !== 'ready') return
    pending.value = true
    installMessage.value = ''
    try {
      installMessage.value = (await native.installUpdate()).status
    } catch (error) {
      failure(error)
    } finally {
      pending.value = false
    }
  }
  async function openSettings() {
    if (!supported || busy.value) return
    try {
      await native.openInstallSettings()
    } catch (error) {
      failure(error)
    }
  }
  async function dispose() {
    generation++
    await listener?.remove()
    listener = undefined
  }
  return {
    supported,
    snapshot,
    pending,
    cancelling,
    installMessage,
    busy,
    progress,
    initialize,
    refresh,
    check,
    download,
    cancel,
    install,
    openSettings,
    dispose,
  }
})

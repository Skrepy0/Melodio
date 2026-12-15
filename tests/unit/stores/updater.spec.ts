import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Capacitor } from '@capacitor/core'
import { emitNative, mockMethod } from '../helpers/capacitor'
import { useUpdaterStore } from '@/stores/updater'

const available = {
  status: 'available',
  currentVersion: '0.1.3',
  currentVersionCode: 2,
  downloadedBytes: 0,
  totalBytes: 100,
  release: {
    version: '0.1.4',
    versionCode: 3,
    notes: '<script>bad()</script>',
    size: 100,
    releaseUrl: 'https://github.com/Skrepy0/Melodio/releases/tag/v0.1.4',
  },
}
describe('App updater', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
    mockMethod('AppUpdater', 'getStatus', () => available)
    mockMethod('AppUpdater', 'checkForUpdate', () => available)
  })
  it('restores actual native version and receives download progress', async () => {
    const store = useUpdaterStore()
    await store.initialize()
    expect(store.snapshot.release?.version).toBe('0.1.4')
    emitNative('AppUpdater', 'updateStatus', {
      ...available,
      status: 'downloading',
      downloadedBytes: 40,
    })
    expect(store.progress).toBe(40)
    await store.dispose()
  })
  it('does not report installed after launching installer and supports permission handoff', async () => {
    const store = useUpdaterStore()
    mockMethod('AppUpdater', 'getStatus', () => ({ ...available, status: 'ready' }))
    mockMethod('AppUpdater', 'installUpdate', () => ({ status: 'permissionRequired' }))
    await store.initialize()
    await store.install()
    expect(store.installMessage).toBe('permissionRequired')
    expect(store.snapshot.status).toBe('ready')
    mockMethod('AppUpdater', 'installUpdate', () => ({ status: 'installerOpened' }))
    await store.install()
    expect(store.installMessage).toBe('installerOpened')
    expect(store.snapshot.status).toBe('ready')
    await store.dispose()
  })
  it('blocks duplicate actions and converts bridge failure into retryable UI', async () => {
    const store = useUpdaterStore()
    let finish!: (value: unknown) => void
    const check = mockMethod(
      'AppUpdater',
      'checkForUpdate',
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const first = store.check()
    await store.check()
    expect(check).toHaveBeenCalledTimes(1)
    finish(available)
    await first
    mockMethod('AppUpdater', 'downloadUpdate', () => {
      throw { code: 'NETWORK' }
    })
    await store.download()
    expect(store.snapshot.status).toBe('error')
    expect(store.snapshot.errorCode).toBe('NETWORK')
    expect(store.snapshot.release?.version).toBe('0.1.4')
  })
  it('never invokes Android bridge on web', async () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue('web')
    const check = mockMethod('AppUpdater', 'checkForUpdate')
    const store = useUpdaterStore()
    await store.initialize()
    await store.check()
    expect(store.supported).toBe(false)
    expect(check).not.toHaveBeenCalled()
  })
  it('keeps a newer native event when an older status request resolves later', async () => {
    let finish!: (value: unknown) => void
    mockMethod(
      'AppUpdater',
      'getStatus',
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const store = useUpdaterStore()
    const initializing = store.initialize()
    await Promise.resolve()
    await Promise.resolve()
    emitNative('AppUpdater', 'updateStatus', {
      ...available,
      status: 'downloading',
      downloadedBytes: 50,
    })
    finish(available)
    await initializing
    expect(store.snapshot.status).toBe('downloading')
    expect(store.progress).toBe(50)
    await store.dispose()
  })
})

import { beforeEach, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import AppUpdatePanel from '@/components/settings/AppUpdatePanel.vue'
import { mountComponent } from '../helpers/mount'
import { emitNative, mockMethod } from '../helpers/capacitor'

const state = {
  status: 'available',
  currentVersion: '0.1.3',
  currentVersionCode: 2,
  downloadedBytes: 0,
  totalBytes: 1048576,
  release: {
    version: '0.1.4',
    versionCode: 3,
    size: 1048576,
    notes: '<img src=x onerror=alert(1)>\n## Updates',
    releaseUrl: 'https://github.com/Skrepy0/Melodio/releases/tag/v0.1.4',
  },
}
beforeEach(() => {
  setActivePinia(createPinia())
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
  mockMethod('AppUpdater', 'getStatus', () => state)
})
it('renders Release.body as text and offers download', async () => {
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  expect(wrapper.get('pre').text()).toContain('<img src=x onerror=alert(1)>')
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.text()).toContain('0.1.4')
  expect(wrapper.findAll('button').some((button) => button.text().includes('下载'))).toBe(true)
  wrapper.unmount()
})
it('shows progress and cancellation without offering installation early', async () => {
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  emitNative('AppUpdater', 'updateStatus', {
    ...state,
    status: 'downloading',
    downloadedBytes: 524288,
  })
  await flushPromises()
  expect(wrapper.get('progress').attributes('value')).toBe('50')
  expect(wrapper.text()).toContain('取消下载')
  expect(wrapper.findAll('button').some((button) => button.text() === '安装更新')).toBe(false)
  wrapper.unmount()
})
it('web fallback shows browser access with no install buttons', async () => {
  vi.mocked(Capacitor.getPlatform).mockReturnValue('web')
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  expect(wrapper.text()).toContain('仅支持 Android')
  expect(wrapper.find('progress').exists()).toBe(false)
  expect(wrapper.findAll('button')).toHaveLength(1)
  wrapper.unmount()
})
it('does not repeat the current version already shown in the About identity', async () => {
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  expect(wrapper.text()).not.toContain('0.1.3')
  expect(wrapper.text()).toContain('0.1.4')
  wrapper.unmount()
})
it('keeps the idle state to one check action without a permanent button group', async () => {
  mockMethod('AppUpdater', 'getStatus', () => ({ ...state, status: 'idle', release: undefined }))
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  expect(wrapper.findAll('button')).toHaveLength(1)
  expect(wrapper.get('button').text()).toContain('检查更新')
  wrapper.unmount()
})

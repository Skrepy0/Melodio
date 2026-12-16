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
it('escapes raw HTML in release notes and offers download', async () => {
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  expect(wrapper.get('.release-notes').text()).toContain('<img src=x onerror=alert(1)>')
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.text()).toContain('0.1.4')
  expect(wrapper.findAll('button').some((button) => button.text().includes('下载'))).toBe(true)
  wrapper.unmount()
})
it('renders Markdown headings, lists, emphasis and code in release notes', async () => {
  mockMethod('AppUpdater', 'getStatus', () => ({
    ...state,
    release: {
      ...state.release,
      notes:
        '### 更新内容\n\n- **修复** `播放`\n\n1. 重新检测\n\n~~旧问题~~\n\n```text\nexample\n```',
    },
  }))
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  const notes = wrapper.get('.release-notes')
  expect(notes.get('h3').text()).toBe('更新内容')
  expect(notes.get('ul li strong').text()).toBe('修复')
  expect(notes.get('ul li code').text()).toBe('播放')
  expect(notes.get('ol li').text()).toBe('重新检测')
  expect(notes.get('s').text()).toBe('旧问题')
  expect(notes.get('pre code').text()).toContain('example')
  wrapper.unmount()
})
it('blocks active HTML, unsafe links and remotely loaded images', async () => {
  mockMethod('AppUpdater', 'getStatus', () => ({
    ...state,
    release: {
      ...state.release,
      notes:
        '<script>alert(1)</script>\n\n<iframe src="https://example.org"></iframe>\n\n' +
        '[bad](javascript:alert%281%29)\n\n[data](data:text/html,test)\n\n' +
        '[file](file:///secret)\n\n![tracking](https://example.org/pixel.png)',
    },
  }))
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  const notes = wrapper.get('.release-notes')
  expect(notes.find('script, iframe, img, object, svg').exists()).toBe(false)
  for (const link of notes.findAll('a')) expect(link.attributes('href')).toMatch(/^https?:\/\//)
  wrapper.unmount()
})
it('opens Markdown links through the browser plugin', async () => {
  const open = vi.fn(async () => undefined)
  mockMethod('Browser', 'open', open)
  mockMethod('AppUpdater', 'getStatus', () => ({
    ...state,
    release: { ...state.release, notes: '[查看详情](https://github.com/Skrepy0/Melodio/releases)' },
  }))
  const wrapper = mountComponent(AppUpdatePanel)
  await flushPromises()
  await wrapper.get('.release-notes a').trigger('click')
  expect(open).toHaveBeenCalledWith({ url: 'https://github.com/Skrepy0/Melodio/releases' })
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

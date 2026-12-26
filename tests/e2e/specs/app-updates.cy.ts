/// <reference types="cypress" />
import { installNativeStubs } from '../support/commands'
import type { UpdateStatus } from '../../../src/plugins/app-updater/definitions'

const available: UpdateStatus = {
  status: 'available',
  currentVersion: '0.1.3',
  currentVersionCode: 2,
  downloadedBytes: 0,
  totalBytes: 12582912,
  release: {
    version: '0.1.4',
    versionCode: 3,
    size: 12582912,
    notes: '## 新增\n- 支持应用内检查和下载更新。\n\n## 修复\n- 优化播放稳定性。',
    releaseUrl: 'https://github.com/Skrepy0/Melodio/releases/tag/v0.1.4',
  },
}

function visitUpdate(state: UpdateStatus, dark = false, locale = 'zh-CN') {
  cy.visit('/about', {
    onBeforeLoad(win) {
      win.localStorage.clear()
      win.localStorage.setItem('appLanguage', locale)
      win.localStorage.setItem('languageFollowSystem', 'false')
      win.localStorage.setItem('darkMode', String(dark))
      installNativeStubs(win)
      const nativeWin = win as any
      nativeWin.CapacitorCustomPlatform = { name: 'android' }
      nativeWin.__e2eImpls.AppUpdater = {
        getStatus: async () => state,
        checkForUpdate: async () => state,
        downloadUpdate: async () => ({ ...state, status: 'ready' }),
        cancelDownload: async () => ({ ...state, status: 'available' }),
        installUpdate: async () => ({ status: 'permissionRequired' }),
        openInstallSettings: async () => undefined,
      }
      nativeWin.Capacitor.PluginHeaders.push({
        name: 'AppUpdater',
        methods: [
          ...Object.keys(nativeWin.__e2eImpls.AppUpdater).map((name) => ({
            name,
            rtype: 'promise',
          })),
          { name: 'addListener', rtype: 'callback' },
          { name: 'removeListener', rtype: 'callback' },
        ],
      })
    },
  })
  cy.get('[data-testid="app-update"]').should('be.visible')
}

describe('About update flow', () => {
  it('shows one current version and a single idle action on a small phone', () => {
    cy.viewport(320, 844)
    visitUpdate({ ...available, status: 'idle', release: undefined })
    cy.get('.app-version').should('have.length', 1)
    cy.get('[data-testid="app-update"]').within(() => {
      cy.contains('0.1.3').should('not.exist')
      cy.get('button').should('have.length', 1).and('contain', '检查更新')
    })
    cy.screenshot('app-updates-phone-idle', { capture: 'fullPage' })
  })

  it('discloses release notes and turns download into installation without a button wall', () => {
    cy.viewport(390, 844)
    visitUpdate(available)
    cy.contains('summary', '更新说明').click()
    cy.get('[data-testid="app-update"] .release-notes h2').should('contain', '新增')
    cy.get('[data-testid="app-update"] .release-notes li').should('contain', '优化播放稳定性')
    cy.screenshot('app-updates-phone-available', { capture: 'fullPage' })
    cy.contains('button', '下载更新').click()
    cy.contains('button', '安装更新').should('be.visible').click()
    cy.contains('button', '开启安装授权').should('be.visible')
    cy.contains('需要允许 Melodio 安装应用').should('be.visible')
  })

  it('retains progress and cancellation in dark mode', () => {
    cy.viewport(390, 844)
    visitUpdate({ ...available, status: 'downloading', downloadedBytes: 6291456 }, true)
    cy.get('[data-testid="app-update"] progress').should('have.value', 50)
    cy.contains('button', '取消下载').should('be.visible')
    cy.screenshot('app-updates-phone-dark-progress', { capture: 'fullPage' })
    cy.contains('button', '取消下载').click()
    cy.contains('button', '下载更新').should('be.visible')
  })

  it('keeps long release notes and English controls within a wide viewport', () => {
    cy.viewport(1280, 900)
    visitUpdate(
      {
        ...available,
        release: { ...available.release!, notes: 'Long release note: ' + 'unbroken'.repeat(90) },
      },
      false,
      'en-US'
    )
    cy.contains('summary', 'Release notes').click()
    cy.get('[data-testid="app-update"]').then(($panel) => {
      expect($panel[0].scrollWidth).to.be.at.most($panel[0].clientWidth)
    })
    cy.screenshot('app-updates-desktop-available', { capture: 'fullPage' })
  })
})

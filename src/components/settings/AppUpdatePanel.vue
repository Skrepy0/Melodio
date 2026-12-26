<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Icon } from '@iconify/vue'
import type { PluginListenerHandle } from '@capacitor/core'
import { useUpdaterStore } from '@/stores/updater'
import { releaseNotesLink, renderReleaseNotes } from '@/utils/releaseNotesMarkdown'
import { useAppStore } from '@/stores/app'

const updater = useUpdaterStore()
const release = computed(() => updater.snapshot.release)
const notesHtml = computed(() => renderReleaseNotes(release.value?.notes ?? ''))
const canDownload = computed(
  () => !!release.value && ['available', 'interrupted', 'error'].includes(updater.snapshot.status)
)
const knownErrors = [
  'NO_RELEASE',
  'RATE_LIMIT',
  'NETWORK',
  'INVALID_RELEASE',
  'MISSING_ASSET',
  'UNSUPPORTED_ANDROID',
  'NO_SPACE',
  'STORAGE',
  'CHECKSUM_MISMATCH',
  'SIGNATURE_MISMATCH',
  'INVALID_APK',
  'INTERRUPTED',
  'INSTALL_UNAVAILABLE',
  'NO_CANDIDATE',
  'BUSY',
]
const error = computed(() =>
  knownErrors.includes(updater.snapshot.errorCode ?? '') ? updater.snapshot.errorCode : 'NETWORK'
)
let appListener: PluginListenerHandle | undefined
let disposed = false
const browserFailed = ref(false)
const phase = computed(() => updater.snapshot.status)
const hasRelease = computed(() => !!release.value && phase.value !== 'checking')
const isTransferring = computed(() => ['downloading', 'verifying'].includes(phase.value))
const showStatus = computed(() => ['checking', 'current', 'interrupted'].includes(phase.value))
const showBrowser = computed(() => !updater.supported || phase.value === 'error')

async function openNotesLink(event: MouseEvent) {
  const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
  if (!anchor) return
  event.preventDefault()
  const url = releaseNotesLink(anchor.getAttribute('href') ?? '')
  if (!url) return
  try {
    browserFailed.value = false
    await Browser.open({ url })
  } catch {
    browserFailed.value = true
  }
}

async function openReleases() {
  try {
    browserFailed.value = false
    await Browser.open({ url: 'https://github.com/Skrepy0/Melodio/releases' })
  } catch {
    browserFailed.value = true
  }
}
onMounted(async () => {
  await updater.initialize()
  if (disposed || !updater.supported) return
  try {
    const handle = await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void updater.refresh()
        const appStore = useAppStore()
        if (appStore.getLanguageFollowSystem()) appStore.updateSystemLanguage()
      }
    })
    if (disposed) await handle.remove()
    else appListener = handle
  } catch {
    /* Manual check and install actions remain available without resume events. */
  }
})
onUnmounted(() => {
  disposed = true
  void appListener?.remove()
  void updater.dispose()
})
</script>

<template>
  <section
    class="settings-group update-panel"
    aria-labelledby="update-heading"
    data-testid="app-update"
  >
    <h2 id="update-heading" class="group-title">{{ $t('updater.title') }}</h2>
    <template v-if="updater.supported">
      <button
        class="setting-item clickable"
        type="button"
        :disabled="updater.busy"
        @click="updater.check()"
      >
        <span class="setting-row">
          <span class="item-left">
            <Icon class="item-icon" icon="mdi:update" :width="22" aria-hidden="true" />
            <span class="item-label">{{ $t('updater.check') }}</span>
          </span>
          <Icon class="row-chevron" icon="mdi:chevron-right" :width="20" aria-hidden="true" />
        </span>
      </button>
      <p v-if="showStatus" class="setting-desc update-feedback" role="status" aria-live="polite">
        {{ $t(`updater.states.${phase}`) }}
      </p>
      <p v-if="phase === 'error'" class="setting-desc update-feedback" role="alert">
        {{ $t(`updater.errors.${error}`) }}
      </p>
      <div v-if="hasRelease && release" class="update-release">
        <p class="release-meta tabular">
          {{
            $t('updater.available', {
              version: release.version,
              size: (release.size / 1048576).toFixed(1),
            })
          }}
        </p>
        <details class="update-notes">
          <summary>
            <span>{{ $t('updater.notes') }}</span>
            <Icon class="notes-chevron" icon="mdi:chevron-down" :width="18" aria-hidden="true" />
          </summary>
          <!-- Raw HTML and images are disabled by the Markdown renderer. -->
          <!-- eslint-disable vue/no-v-html -->
          <div
            v-if="release.notes"
            class="release-notes"
            v-html="notesHtml"
            @click="openNotesLink"
          />
          <!-- eslint-enable vue/no-v-html -->
          <p v-else class="release-notes">{{ $t('updater.noNotes') }}</p>
        </details>
        <div v-if="isTransferring" class="update-progress">
          <div class="progress-status">
            <span role="status" aria-live="polite">{{ $t(`updater.states.${phase}`) }}</span>
            <span v-if="phase === 'downloading'" class="tabular">{{ updater.progress }}%</span>
          </div>
          <progress
            :value="phase === 'downloading' ? updater.progress : undefined"
            max="100"
            :aria-label="$t('updater.progress')"
          />
        </div>
        <div class="update-actions">
          <button
            v-if="canDownload"
            class="update-action"
            type="button"
            :disabled="updater.busy"
            @click="updater.download()"
          >
            {{
              $t(
                phase === 'interrupted' || phase === 'error'
                  ? 'updater.retryDownload'
                  : 'updater.download'
              )
            }}
            <Icon icon="mdi:download-outline" :width="18" aria-hidden="true" />
          </button>
          <button
            v-if="isTransferring"
            class="update-action quiet"
            type="button"
            :disabled="updater.cancelling"
            @click="updater.cancel()"
          >
            {{ $t('updater.cancel') }}
            <Icon icon="mdi:close" :width="18" aria-hidden="true" />
          </button>
          <button
            v-if="phase === 'ready'"
            class="update-action"
            type="button"
            :disabled="updater.busy"
            @click="updater.install()"
          >
            {{ $t('updater.install') }}
            <Icon icon="mdi:arrow-right" :width="18" aria-hidden="true" />
          </button>
          <button
            v-if="updater.installMessage === 'permissionRequired'"
            class="update-action"
            type="button"
            :disabled="updater.busy"
            @click="updater.openSettings()"
          >
            {{ $t('updater.openSettings') }}
            <Icon icon="mdi:open-in-new" :width="18" aria-hidden="true" />
          </button>
        </div>
        <p v-if="updater.installMessage" class="install-message" role="status" aria-live="polite">
          {{ $t(`updater.${updater.installMessage}`) }}
        </p>
      </div>
    </template>
    <button
      v-if="showBrowser"
      class="setting-item clickable release-link"
      type="button"
      @click="openReleases()"
    >
      <span class="setting-row">
        <span class="item-left">
          <Icon class="item-icon" icon="mdi:download-outline" :width="22" aria-hidden="true" />
          <span class="item-label">{{ $t('updater.openRelease') }}</span>
        </span>
        <Icon class="row-chevron" icon="mdi:open-in-new" :width="18" aria-hidden="true" />
      </span>
    </button>
    <p v-if="!updater.supported" class="setting-desc update-feedback">
      {{ $t('updater.webOnly') }}
    </p>
    <p v-if="browserFailed" class="setting-desc update-feedback" role="alert">
      {{ $t('updater.errors.NETWORK') }}
    </p>
  </section>
</template>

<style scoped lang="scss">
@use '@/theme/settings.scss';

.row-chevron {
  flex-shrink: 0;
  color: var(--text-tertiary);
}
.item-label {
  white-space: normal;
  overflow-wrap: anywhere;
  text-overflow: clip;
}
.setting-row {
  width: 100%;
  box-sizing: border-box;
}
.setting-item:disabled {
  cursor: default;
  background: transparent;
  color: var(--text-disabled);
}
.setting-item:disabled .item-label,
.setting-item:disabled .item-icon,
.setting-item:disabled .row-chevron {
  color: var(--text-disabled);
}
.update-feedback {
  margin-top: 0;
}
.update-release {
  margin: 0 var(--space-4) 0 calc(var(--space-4) + 34px);
  padding: 0 0 var(--space-2);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-normal);
}
.release-meta {
  margin: 0;
  color: var(--text-secondary);
}
.update-notes {
  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-height: 44px;
    color: var(--text-secondary);
    list-style: none;
    cursor: pointer;
    &::-webkit-details-marker {
      display: none;
    }
  }
  &[open] .notes-chevron {
    transform: rotate(180deg);
  }
  .notes-chevron {
    flex-shrink: 0;
    color: var(--text-tertiary);
  }
  .release-notes {
    margin: 0 0 var(--space-3);
    overflow-wrap: anywhere;
    color: var(--text-secondary);
    font: inherit;
    max-height: 240px;
    overflow: auto;
    @include custom-scrollbar(3px);

    :deep(h1),
    :deep(h2),
    :deep(h3),
    :deep(h4),
    :deep(h5),
    :deep(h6) {
      margin: 1em 0 0.5em;
      color: var(--text-color);
      font-size: 1.05em;
      font-weight: 600;
      line-height: 1.4;
    }
    :deep(p),
    :deep(ul),
    :deep(ol),
    :deep(pre),
    :deep(blockquote),
    :deep(table) {
      margin: 0.65em 0;
    }
    :deep(ul),
    :deep(ol) {
      padding-inline-start: 1.5em;
    }
    :deep(code) {
      padding: 0.1em 0.3em;
      border-radius: var(--radius-xs);
      background: var(--bg-secondary);
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 0.9em;
    }
    :deep(pre) {
      padding: var(--space-2);
      background: var(--bg-secondary);
      white-space: pre-wrap;
    }
    :deep(pre code) {
      padding: 0;
      background: transparent;
    }
    :deep(blockquote) {
      margin-inline: 0;
      padding-inline-start: var(--space-3);
      border-inline-start: 2px solid var(--hairline-strong);
    }
    :deep(table) {
      display: block;
      max-width: 100%;
      overflow-x: auto;
      border-collapse: collapse;
    }
    :deep(th),
    :deep(td) {
      padding: var(--space-1) var(--space-2);
      border: 1px solid var(--hairline);
      text-align: start;
    }
    :deep(a) {
      color: var(--primary-color);
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    :deep(> :first-child) {
      margin-top: 0;
    }
    :deep(> :last-child) {
      margin-bottom: 0;
    }
  }
}
.update-actions {
  display: flex;
  flex-wrap: wrap;
  column-gap: var(--space-5);
}
.update-action {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--primary-color);
  font: inherit;
  cursor: pointer;
  &.quiet {
    color: var(--text-secondary);
  }
  &:hover:not(:disabled) {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  &:active:not(:disabled) {
    color: var(--text-color);
  }
  &:disabled {
    color: var(--text-disabled);
    cursor: default;
  }
}
.update-action:focus-visible,
.update-notes summary:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}
.install-message {
  margin: var(--space-1) 0 var(--space-2);
  color: var(--text-secondary);
}
.update-progress {
  margin: var(--space-1) 0;
  .progress-status {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    color: var(--text-secondary);
  }
  progress {
    display: block;
    width: 100%;
    height: 3px;
    margin-top: var(--space-2);
    border: 0;
    border-radius: 0;
    appearance: none;
    background: var(--hairline);
    color: var(--primary-color);
    accent-color: var(--primary-color);
    &::-webkit-progress-bar {
      background: var(--hairline);
    }
    &::-webkit-progress-value {
      background: var(--primary-color);
    }
    &::-moz-progress-bar {
      background: var(--primary-color);
    }
  }
}
</style>

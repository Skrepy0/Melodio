<script lang="ts" setup>
import { IonPage } from '@ionic/vue'
import router from '@/router'
import PageTitle from '@/components/PageTitle.vue'
import MusicClientConfig from '@/components/settings/MusicClientConfig.vue'
import HorizontalSelect from '@/components/HorizontalSelect.vue'
import { Icon } from '@iconify/vue'
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { musicClientsConfig } from '@/config'
import { useAppStore } from '@/stores/app'
import { loadSourceCatalogState, saveSourceCatalogState } from '@/stores/sourceCatalog'
import {
  addManualSource,
  isEmbeddedSourceExecutable,
  mergeSourceDefinitions,
  removeManualSource,
  updateManualSource,
  type MusicSourceDefinition,
} from '@/services/search/sourceCatalog'
import { fetchCustomSourceDefinitions } from '@/services/search/sourceDiscoveryService'
import { getSearchMode } from '@/services/search/provider'
import type { SearchMode } from '@/services/search/session'

const appStore = useAppStore()
const { t } = useI18n()
const catalogState = ref(loadSourceCatalogState())
const selectedMode = ref<SearchMode>(getSearchMode())
const discoveringSources = ref(false)
const sourceError = ref('')
const editingManualSourceId = ref<string | null>(null)
const manualDraft = reactive({
  sourceId: '',
  name: '',
  icon: '',
  displayNameZh: '',
  displayNameEn: '',
})

const modeOptions = computed(() => [
  {
    value: 'embedded' as const,
    label: appStore.getLanguage() === 'zh-CN' ? '内置' : 'Embedded',
    icon: 'mdi:cellphone-cog',
  },
  {
    value: 'official' as const,
    label: appStore.getLanguage() === 'zh-CN' ? '官方' : 'Official',
    icon: 'mdi:cloud-outline',
  },
  {
    value: 'custom' as const,
    label: appStore.getLanguage() === 'zh-CN' ? '自定义' : 'Custom',
    icon: 'mdi:server-outline',
  },
])

const currentModeState = computed(() => catalogState.value.modes[selectedMode.value])
const clientEntries = computed(() => currentModeState.value.sources)

const toggleSource = (sourceId: string, checked: boolean) => {
  const modeState = currentModeState.value
  if (selectedMode.value === 'embedded' && !isEmbeddedSourceExecutable(sourceId)) return

  const enabled = new Set(modeState.enabledSourceIds)
  if (checked) enabled.add(sourceId)
  else enabled.delete(sourceId)

  catalogState.value.modes[selectedMode.value] = {
    ...modeState,
    enabledSourceIds: [...enabled],
  }
  saveSourceCatalogState(catalogState.value)

  if (selectedMode.value === 'embedded' && sourceId in musicClientsConfig) {
    const legacyStatus = {
      ...(appStore.getMusicClientStatus() ?? {}),
      [sourceId]: checked,
    }
    appStore.setMusicClientStatus(legacyStatus as never)
  }
}

const goBack = () => router.back()
const getDisplayName = (config: MusicSourceDefinition): string => {
  const langKey = appStore.getLanguage() === 'zh-CN' ? 'zh-CN' : 'en-US'
  return config.displayName[langKey] || config.displayName['en-US'] || config.name
}

const isSourceDisabled = (source: MusicSourceDefinition) =>
  selectedMode.value === 'embedded' && !isEmbeddedSourceExecutable(source.sourceId)

const getSourceDescription = (source: MusicSourceDefinition) => {
  if (!isSourceDisabled(source)) return ''
  return appStore.getLanguage() === 'zh-CN'
    ? '该内置音乐源尚未完成设备端适配验证'
    : 'This embedded source has not passed device verification yet.'
}

const isCustomMode = computed(() => selectedMode.value === 'custom')
const manualSources = computed(() => catalogState.value.modes.custom.manualSources)

const reloadCatalog = () => {
  catalogState.value = loadSourceCatalogState()
}

const discoverSources = async () => {
  if (discoveringSources.value) return
  discoveringSources.value = true
  sourceError.value = ''

  try {
    const result = await fetchCustomSourceDefinitions()
    const customState = catalogState.value.modes.custom
    const nextSources = mergeSourceDefinitions(result.sources, customState.manualSources)
    catalogState.value = {
      ...catalogState.value,
      modes: {
        ...catalogState.value.modes,
        custom: {
          ...customState,
          sources: nextSources,
          remoteSnapshot: result.sources,
        },
      },
    }
    saveSourceCatalogState(catalogState.value)
    reloadCatalog()
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    sourceError.value =
      message === 'Backend source discovery is not supported'
        ? t('settings.online_search.music_client.discover_unsupported')
        : t('settings.online_search.music_client.discover_failed')
  } finally {
    discoveringSources.value = false
  }
}

const resetManualDraft = () => {
  editingManualSourceId.value = null
  manualDraft.sourceId = ''
  manualDraft.name = ''
  manualDraft.icon = ''
  manualDraft.displayNameZh = ''
  manualDraft.displayNameEn = ''
}

const editManualSource = (source: MusicSourceDefinition) => {
  editingManualSourceId.value = source.sourceId
  manualDraft.sourceId = source.sourceId
  manualDraft.name = source.name
  manualDraft.icon = source.icon
  manualDraft.displayNameZh = source.displayName['zh-CN']
  manualDraft.displayNameEn = source.displayName['en-US']
  sourceError.value = ''
}

const saveManualSource = () => {
  sourceError.value = ''
  try {
    const candidate = {
      sourceId: manualDraft.sourceId,
      name: manualDraft.name,
      icon: manualDraft.icon,
      displayName: {
        'zh-CN': manualDraft.displayNameZh,
        'en-US': manualDraft.displayNameEn,
      },
    }
    const customState = catalogState.value.modes.custom
    const manual = editingManualSourceId.value
      ? updateManualSource(customState.manualSources, editingManualSourceId.value, candidate)
      : addManualSource(customState.manualSources, candidate)
    const enabledSourceIds = new Set(customState.enabledSourceIds)
    const sources = mergeSourceDefinitions(customState.remoteSnapshot, manual)
    const validIds = new Set(sources.map((source) => source.sourceId))
    for (const sourceId of enabledSourceIds) {
      if (!validIds.has(sourceId)) enabledSourceIds.delete(sourceId)
    }
    catalogState.value = {
      ...catalogState.value,
      modes: {
        ...catalogState.value.modes,
        custom: {
          ...customState,
          sources,
          manualSources: manual,
          enabledSourceIds: [...enabledSourceIds].filter((sourceId) => validIds.has(sourceId)),
        },
      },
    }
    saveSourceCatalogState(catalogState.value)
    reloadCatalog()
    resetManualDraft()
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    sourceError.value =
      message.includes('control character') || message.includes('length exceeds')
        ? t('settings.online_search.music_client.manual_invalid')
        : t('settings.online_search.music_client.manual_save_failed')
  }
}

const deleteManualSource = (sourceId: string) => {
  sourceError.value = ''
  try {
    const customState = catalogState.value.modes.custom
    const manual = removeManualSource(customState.manualSources, sourceId)
    const sources = mergeSourceDefinitions(customState.remoteSnapshot, manual)
    const validIds = new Set(sources.map((source) => source.sourceId))
    catalogState.value = {
      ...catalogState.value,
      modes: {
        ...catalogState.value.modes,
        custom: {
          ...customState,
          sources,
          manualSources: manual,
          enabledSourceIds: customState.enabledSourceIds.filter((id) => validIds.has(id)),
        },
      },
    }
    saveSourceCatalogState(catalogState.value)
    reloadCatalog()
    if (editingManualSourceId.value === sourceId) resetManualDraft()
  } catch {
    sourceError.value = t('settings.online_search.music_client.manual_delete_failed')
  }
}
</script>

<template>
  <ion-page>
    <div class="settings-page">
      <PageTitle :go-back="goBack" :title="$t('settings.online_search.music_client.title')" />
      <div class="settings-content">
        <section class="settings-group source-mode-group">
          <h2 class="group-title">{{ $t('settings.online_search.music_client.manage_mode') }}</h2>
          <p class="group-footer">
            {{ $t('settings.online_search.music_client.manage_mode_desc') }}
          </p>
          <HorizontalSelect v-model="selectedMode" :options="modeOptions" />
        </section>
        <section class="settings-group">
          <div v-if="isCustomMode" class="custom-source-tools">
            <p class="group-footer custom-source-description">
              {{ $t('settings.online_search.music_client.custom_sources_desc') }}
            </p>
            <button
              class="primary-action source-discovery-action"
              data-testid="discover-sources"
              :disabled="discoveringSources"
              type="button"
              @click="discoverSources"
            >
              <Icon icon="mdi:cloud-download-outline" :width="20" aria-hidden="true" />
              {{
                discoveringSources
                  ? $t('settings.online_search.music_client.discovering')
                  : $t('settings.online_search.music_client.discover')
              }}
            </button>
          </div>
          <p v-if="sourceError" aria-live="polite" class="settings-error" role="alert">
            {{ sourceError }}
          </p>
          <p v-if="clientEntries.length === 0" class="group-footer empty-sources">
            {{ $t('settings.online_search.music_client.empty') }}
          </p>
          <MusicClientConfig
            v-for="source in clientEntries"
            :key="source.sourceId"
            :change="
              (event) => toggleSource(source.sourceId, (event.target as HTMLInputElement).checked)
            "
            :checked="currentModeState.enabledSourceIds.includes(source.sourceId)"
            :description="getSourceDescription(source)"
            :disabled="isSourceDisabled(source)"
            :icon="source.icon === '' ? 'mingcute:music-line' : source.icon"
            :title="getDisplayName(source)"
          />
        </section>
        <section v-if="isCustomMode" class="settings-group manual-source-group">
          <h2 class="group-title">
            {{ $t('settings.online_search.music_client.manual_sources_title') }}
          </h2>
          <p class="group-footer">
            {{ $t('settings.online_search.music_client.manual_sources_desc') }}
          </p>
          <div v-if="manualSources.length" class="manual-source-list">
            <div v-for="source in manualSources" :key="source.sourceId" class="manual-source-row">
              <div class="manual-source-summary">
                <strong>{{ getDisplayName(source) }}</strong>
                <span>{{ source.sourceId }} · {{ source.name }}</span>
              </div>
              <div class="manual-source-actions">
                <button
                  class="secondary-action compact-action"
                  :data-testid="`edit-manual-${source.sourceId}`"
                  type="button"
                  @click="editManualSource(source)"
                >
                  <Icon icon="mdi:pencil-outline" :width="18" aria-hidden="true" />
                  {{ $t('settings.online_search.music_client.manual_edit') }}
                </button>
                <button
                  class="secondary-action compact-action"
                  :data-testid="`delete-manual-${source.sourceId}`"
                  type="button"
                  @click="deleteManualSource(source.sourceId)"
                >
                  <Icon icon="mdi:delete-outline" :width="18" aria-hidden="true" />
                  {{ $t('settings.online_search.music_client.manual_delete') }}
                </button>
              </div>
            </div>
          </div>
          <p v-else class="group-footer manual-empty">
            {{ $t('settings.online_search.music_client.manual_empty') }}
          </p>
          <div class="manual-source-form">
            <label class="manual-field">
              <span>{{ $t('settings.online_search.music_client.manual_source_id') }}</span>
              <input
                v-model="manualDraft.sourceId"
                class="text-input"
                data-testid="manual-source-sourceId"
                type="text"
              />
            </label>
            <label class="manual-field">
              <span>{{ $t('settings.online_search.music_client.manual_name') }}</span>
              <input
                v-model="manualDraft.name"
                class="text-input"
                data-testid="manual-source-name"
                type="text"
              />
            </label>
            <label class="manual-field">
              <span>{{ $t('settings.online_search.music_client.manual_icon') }}</span>
              <input
                v-model="manualDraft.icon"
                class="text-input"
                data-testid="manual-source-icon"
                type="text"
              />
            </label>
            <label class="manual-field">
              <span>{{ $t('settings.online_search.music_client.manual_display_zh') }}</span>
              <input
                v-model="manualDraft.displayNameZh"
                class="text-input"
                data-testid="manual-source-display-zh"
                type="text"
              />
            </label>
            <label class="manual-field">
              <span>{{ $t('settings.online_search.music_client.manual_display_en') }}</span>
              <input
                v-model="manualDraft.displayNameEn"
                class="text-input"
                data-testid="manual-source-display-en"
                type="text"
              />
            </label>
            <div class="manual-source-form-actions">
              <button
                class="primary-action"
                data-testid="save-manual-source"
                type="button"
                @click="saveManualSource"
              >
                <Icon icon="mdi:content-save-outline" :width="20" aria-hidden="true" />
                {{
                  editingManualSourceId
                    ? $t('settings.online_search.music_client.manual_save')
                    : $t('settings.online_search.music_client.manual_add')
                }}
              </button>
              <button
                v-if="editingManualSourceId"
                class="secondary-action"
                type="button"
                @click="resetManualDraft"
              >
                {{ $t('settings.online_search.music_client.manual_cancel') }}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </ion-page>
</template>

<style lang="scss" scoped>
@use '../../theme/settings.scss';

.source-mode-group {
  padding-bottom: var(--space-2);
}

.source-mode-group :deep(.horizontal-select) {
  margin: 0 var(--space-4) var(--space-3);
}

.empty-sources {
  margin: 0;
}

.custom-source-tools {
  padding: 0 var(--space-4) var(--space-3);
}

.custom-source-description {
  padding: var(--space-2) 0 var(--space-3);
}

.source-discovery-action,
.manual-source-form-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.source-discovery-action {
  width: 100%;
  justify-content: center;
}

.settings-error {
  margin: 0;
  padding: 0 var(--space-4) var(--space-3);
}

.manual-source-group {
  padding-bottom: var(--space-4);
}

.manual-source-list {
  display: flex;
  flex-direction: column;
}

.manual-source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-top: 1px solid var(--hairline);
}

.manual-source-summary {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 2px;

  strong,
  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span {
    color: var(--text-tertiary);
    font-size: var(--font-size-xs);
  }
}

.manual-source-actions {
  display: flex;
  flex-shrink: 0;
  gap: var(--space-2);
}

.compact-action {
  min-height: 36px;
  padding: 0 var(--space-2);
}

.manual-empty {
  margin: 0;
}

.manual-source-form {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4) 0;
}

.manual-field {
  display: grid;
  gap: var(--space-1);
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.manual-field .text-input {
  width: 100%;
  box-sizing: border-box;
}

.manual-source-form-actions {
  flex-wrap: wrap;
}
</style>

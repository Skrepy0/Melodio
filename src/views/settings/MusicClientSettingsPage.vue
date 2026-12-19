<script setup lang="ts">
import { IonPage, onIonViewWillEnter, onIonViewWillLeave } from '@ionic/vue'
import { computed, ref, watch } from 'vue'
import { Icon } from '@iconify/vue'
import { useI18n } from 'vue-i18n'
import router from '@/router'
import PageTitle from '@/components/PageTitle.vue'
import MusicClientConfig from '@/components/settings/MusicClientConfig.vue'
import HorizontalSelect from '@/components/HorizontalSelect.vue'
import SourceEditorDialog from '@/components/settings/SourceEditorDialog.vue'
import SourcePickerDialog from '@/components/settings/SourcePickerDialog.vue'
import { musicClientsConfig } from '@/config'
import { useAppStore } from '@/stores/app'
import {
  loadSourceCatalogState,
  saveSourceCatalogState,
  type SourceCatalogModeState,
} from '@/stores/sourceCatalog'
import {
  addSource,
  updateSource,
  removeSource,
  mergeSourceDefinitions,
  isEmbeddedSourceExecutable,
  type MusicSourceDefinition,
} from '@/services/search/sourceCatalog'
import { fetchCustomSourceDefinitions } from '@/services/search/sourceDiscoveryService'
import { getSearchMode } from '@/services/search/provider'
import type { SearchMode } from '@/services/search/session'

const appStore = useAppStore()
const { t } = useI18n()
const catalogState = ref(loadSourceCatalogState())
const selectedMode = ref<SearchMode>(getSearchMode())
const sourceError = ref('')
const editorOpen = ref(false)
const editingSource = ref<MusicSourceDefinition | null>(null)
const editorError = ref('')
const pickerOpen = ref(false)
const discoveringSources = ref(false)
const candidates = ref<MusicSourceDefinition[]>([])
const pickerError = ref('')
const pickerSaveError = ref('')
let discoverySequence = 0

const modeOptions = computed(() => [
  {
    value: 'embedded' as const,
    label: appStore.getLanguage() === 'zh-CN' ? '内置' : 'Embedded',
  },
  {
    value: 'official' as const,
    label: appStore.getLanguage() === 'zh-CN' ? '官方' : 'Official',
  },
  {
    value: 'custom' as const,
    label: appStore.getLanguage() === 'zh-CN' ? '自定义' : 'Custom',
  },
])
const currentModeState = computed(() => catalogState.value.modes[selectedMode.value])
const clientEntries = computed(() => currentModeState.value.sources)
const isCustomMode = computed(() => selectedMode.value === 'custom')
const getDisplayName = (source: MusicSourceDefinition) =>
  source.displayName[appStore.getLanguage() === 'zh-CN' ? 'zh-CN' : 'en-US'] || source.name
const isSourceDisabled = (source: MusicSourceDefinition) =>
  selectedMode.value === 'embedded' && !isEmbeddedSourceExecutable(source.sourceId)
const getSourceDescription = (source: MusicSourceDefinition) => {
  if (isCustomMode.value) return `${source.name} · ${source.sourceId}`
  if (!isSourceDisabled(source)) return ''
  return appStore.getLanguage() === 'zh-CN'
    ? '该内置音乐源尚未完成设备端适配验证'
    : 'This embedded source has not passed device verification yet.'
}

function commitMode(mode: SearchMode, nextMode: SourceCatalogModeState) {
  const next = { ...catalogState.value, modes: { ...catalogState.value.modes, [mode]: nextMode } }
  saveSourceCatalogState(next)
  catalogState.value = loadSourceCatalogState()
}
function toggleSource(sourceId: string, checked: boolean) {
  if (selectedMode.value === 'embedded' && !isEmbeddedSourceExecutable(sourceId)) return
  const enabled = new Set(currentModeState.value.enabledSourceIds)
  if (checked) enabled.add(sourceId)
  else enabled.delete(sourceId)
  try {
    commitMode(selectedMode.value, { ...currentModeState.value, enabledSourceIds: [...enabled] })
    sourceError.value = ''
    if (selectedMode.value === 'embedded' && sourceId in musicClientsConfig) {
      appStore.setMusicClientStatus({
        ...(appStore.getMusicClientStatus() ?? {}),
        [sourceId]: checked,
      } as never)
    }
  } catch {
    sourceError.value = t('settings.online_search.music_client.save_failed')
  }
}
function closeEditor() {
  editorOpen.value = false
  editingSource.value = null
  editorError.value = ''
}
function openEditor(source: MusicSourceDefinition | null = null) {
  editingSource.value = source
  editorError.value = ''
  editorOpen.value = true
}
function closePicker() {
  pickerOpen.value = false
  discoveringSources.value = false
  discoverySequence += 1
}
function closeDialogs() {
  closeEditor()
  closePicker()
}
watch(selectedMode, () => {
  closeDialogs()
  sourceError.value = ''
})
onIonViewWillEnter(() => {
  catalogState.value = loadSourceCatalogState()
})
onIonViewWillLeave(closeDialogs)

async function discoverSources() {
  if (discoveringSources.value) return
  const sequence = ++discoverySequence
  discoveringSources.value = true
  pickerError.value = ''
  pickerSaveError.value = ''
  candidates.value = []
  try {
    const result = await fetchCustomSourceDefinitions()
    if (sequence !== discoverySequence || !pickerOpen.value || !isCustomMode.value) return
    candidates.value = result.sources
  } catch (error) {
    if (sequence !== discoverySequence || !pickerOpen.value) return
    const message = error instanceof Error ? error.message : ''
    pickerError.value = t(
      message === 'Backend source discovery is not supported'
        ? 'settings.online_search.music_client.discover_unsupported'
        : 'settings.online_search.music_client.discover_failed'
    )
  } finally {
    if (sequence === discoverySequence) discoveringSources.value = false
  }
}
function openPicker() {
  pickerOpen.value = true
  void discoverSources()
}
function addSelectedSources(selected: MusicSourceDefinition[]) {
  try {
    const current = catalogState.value.modes.custom
    const sources = mergeSourceDefinitions(current.sources, selected)
    const added = sources.slice(current.sources.length)
    commitMode('custom', {
      sources,
      enabledSourceIds: [
        ...new Set([...current.enabledSourceIds, ...added.map((source) => source.sourceId)]),
      ],
    })
    closePicker()
  } catch {
    pickerSaveError.value = t('settings.online_search.music_client.save_failed')
  }
}
function saveSource(candidate: MusicSourceDefinition) {
  editorError.value = ''
  try {
    const current = catalogState.value.modes.custom
    const originalId = editingSource.value?.sourceId
    const sources = originalId
      ? updateSource(current.sources, originalId, candidate)
      : addSource(current.sources, candidate)
    const normalizedId = candidate.sourceId.trim()
    const enabled = new Set(current.enabledSourceIds)
    if (!originalId || enabled.delete(originalId)) enabled.add(normalizedId)
    commitMode('custom', { sources, enabledSourceIds: [...enabled] })
    closeEditor()
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    editorError.value = t(
      message.includes('Duplicate')
        ? 'settings.online_search.music_client.duplicate_source'
        : message.includes('music source')
          ? 'settings.online_search.music_client.invalid_source'
          : 'settings.online_search.music_client.save_failed'
    )
  }
}
function deleteSource(sourceId: string) {
  try {
    const current = catalogState.value.modes.custom
    commitMode('custom', {
      sources: removeSource(current.sources, sourceId),
      enabledSourceIds: current.enabledSourceIds.filter((id) => id !== sourceId),
    })
    sourceError.value = ''
  } catch {
    sourceError.value = t('settings.online_search.music_client.delete_failed')
  }
}
</script>

<template>
  <ion-page>
    <div class="settings-page source-settings-page">
      <PageTitle
        :go-back="() => router.back()"
        :title="$t('settings.online_search.music_client.title')"
      />
      <div class="settings-content" :class="{ 'with-source-fab': isCustomMode }">
        <section class="settings-group source-mode-group">
          <h2 class="group-title">{{ $t('settings.online_search.music_client.manage_mode') }}</h2>
          <div class="source-mode-control">
            <HorizontalSelect v-model="selectedMode" :options="modeOptions" />
          </div>
          <p class="group-footer">
            {{ $t('settings.online_search.music_client.manage_mode_desc') }}
          </p>
        </section>
        <section class="settings-group">
          <div class="source-list-header">
            <h2 class="source-list-title">
              {{ $t('settings.online_search.music_client.sources_heading') }}
              <span class="source-count">{{ clientEntries.length }}</span>
            </h2>
            <button
              v-if="isCustomMode"
              class="source-fetch-action"
              data-testid="discover-sources"
              type="button"
              @click="openPicker"
            >
              <Icon icon="mdi:cloud-download-outline" :width="18" aria-hidden="true" />
              {{ $t('settings.online_search.music_client.discover') }}
            </button>
          </div>
          <p v-if="sourceError" class="settings-error source-error" role="alert">
            {{ sourceError }}
          </p>
          <p v-if="!clientEntries.length" class="group-footer source-empty">
            {{
              $t(
                isCustomMode
                  ? 'settings.online_search.music_client.custom_empty'
                  : 'settings.online_search.music_client.empty'
              )
            }}
          </p>
          <MusicClientConfig
            v-for="source in clientEntries"
            :key="source.sourceId"
            :checked="currentModeState.enabledSourceIds.includes(source.sourceId)"
            :disabled="isSourceDisabled(source)"
            :description="getSourceDescription(source)"
            :icon="source.icon || 'mingcute:music-line'"
            :title="getDisplayName(source)"
            :change="
              (event) => toggleSource(source.sourceId, (event.target as HTMLInputElement).checked)
            "
          >
            <template v-if="isCustomMode" #actions>
              <button
                class="source-icon-action"
                :data-testid="`edit-source-${source.sourceId}`"
                type="button"
                :aria-label="
                  $t('settings.online_search.music_client.edit_named', {
                    name: getDisplayName(source),
                  })
                "
                @click="openEditor(source)"
              >
                <Icon icon="mdi:pencil-outline" :width="20" aria-hidden="true" />
              </button>
              <button
                class="source-icon-action"
                :data-testid="`delete-source-${source.sourceId}`"
                type="button"
                :aria-label="
                  $t('settings.online_search.music_client.remove_named', {
                    name: getDisplayName(source),
                  })
                "
                @click="deleteSource(source.sourceId)"
              >
                <Icon icon="mdi:delete-outline" :width="20" aria-hidden="true" />
              </button>
            </template>
          </MusicClientConfig>
        </section>
      </div>
      <button
        v-if="isCustomMode"
        class="source-add-fab"
        data-testid="add-source"
        type="button"
        :aria-label="$t('settings.online_search.music_client.add_title')"
        :title="$t('settings.online_search.music_client.add_title')"
        @click="openEditor()"
      >
        <Icon icon="mdi:plus" :width="28" aria-hidden="true" />
      </button>
      <SourceEditorDialog
        v-if="editorOpen && isCustomMode"
        :source="editingSource"
        :error="editorError"
        @close="closeEditor"
        @save="saveSource"
      />
      <SourcePickerDialog
        v-if="pickerOpen && isCustomMode"
        :sources="candidates"
        :existing="catalogState.modes.custom.sources"
        :loading="discoveringSources"
        :error="pickerError"
        :save-error="pickerSaveError"
        @close="closePicker"
        @retry="discoverSources"
        @confirm="addSelectedSources"
      />
    </div>
  </ion-page>
</template>

<style scoped lang="scss">
@use '../../theme/settings.scss';
.source-settings-page {
  position: relative;
}
.with-source-fab {
  padding-bottom: calc(100px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)));
}
.source-mode-control {
  padding: var(--space-2) var(--space-4) 0;
}
.source-mode-control :deep(.horizontal-select) {
  display: flex;
  box-sizing: border-box;
  width: 100%;
}
.source-mode-control :deep(.select-item) {
  box-sizing: border-box;
  flex: 1 1 0;
  justify-content: center;
  min-width: 0;
  min-height: 44px;
  padding: var(--space-2) var(--space-1);
}
.source-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: 52px;
  padding: 0 var(--space-4);
}
.source-list-title {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  margin: 0;
  min-width: 0;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--text-color);
}
.source-count {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-normal);
  color: var(--text-tertiary);
}
.source-fetch-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  gap: var(--space-1);
  min-height: 44px;
  padding: 0 var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: var(--font-size-sm);
  cursor: pointer;
}
.source-add-fab {
  position: absolute;
  right: var(--space-5);
  bottom: calc(var(--space-5) + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)));
  z-index: 2;
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--primary-color);
  color: var(--on-primary-color);
  box-shadow: var(--elevation-3);
  cursor: pointer;
  transition: background-color var(--duration-fast) ease;

  &:hover,
  &:active {
    background: var(--primary-color-dark);
  }
}
.source-fetch-action:focus-visible,
.source-add-fab:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 3px;
}
.source-empty {
  margin: 0;
  padding-top: var(--space-4);
  padding-bottom: var(--space-5);
  line-height: var(--line-height-normal);
}
.source-icon-action {
  @include icon-button(44px);
  flex-shrink: 0;
}
.source-error {
  padding: var(--space-3) var(--space-4);
}
</style>

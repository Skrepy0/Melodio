<script setup lang="ts">
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { useI18n } from 'vue-i18n'
import SettingsDialog from './SettingsDialog.vue'
import type { MusicSourceDefinition } from '@/services/search/sourceCatalog'
const props = defineProps<{
  sources: MusicSourceDefinition[]
  existing: MusicSourceDefinition[]
  loading: boolean
  error: string
  saveError: string
}>()
const emit = defineEmits<{
  (event: 'close'): void
  (event: 'retry'): void
  (event: 'confirm', sources: MusicSourceDefinition[]): void
}>()
const { locale } = useI18n()
const query = ref('')
const selectedIds = ref<string[]>([])
const displayName = (source: MusicSourceDefinition) =>
  source.displayName[locale.value === 'zh-CN' ? 'zh-CN' : 'en-US'] || source.name
const isAdded = (source: MusicSourceDefinition) =>
  props.existing.some((item) => item.sourceId === source.sourceId || item.name === source.name)
const filtered = computed(() => {
  const keyword = query.value.trim().toLocaleLowerCase()
  return props.sources.filter((source) =>
    [source.sourceId, source.name, ...Object.values(source.displayName)].some((text) =>
      text.toLocaleLowerCase().includes(keyword)
    )
  )
})
const available = computed(() => filtered.value.filter((source) => !isAdded(source)))
const selected = computed(() =>
  props.sources.filter((source) => !isAdded(source) && selectedIds.value.includes(source.sourceId))
)
const allVisibleSelected = computed(
  () =>
    available.value.length > 0 &&
    available.value.every((source) => selectedIds.value.includes(source.sourceId))
)
function toggle(source: MusicSourceDefinition, checked: boolean) {
  if (isAdded(source)) return
  const ids = new Set(selectedIds.value)
  if (checked) ids.add(source.sourceId)
  else ids.delete(source.sourceId)
  selectedIds.value = [...ids]
}
function toggleVisible() {
  const ids = new Set(selectedIds.value)
  for (const source of available.value) {
    if (allVisibleSelected.value) ids.delete(source.sourceId)
    else ids.add(source.sourceId)
  }
  selectedIds.value = [...ids]
}
</script>

<template>
  <SettingsDialog
    :title="$t('settings.online_search.music_client.discover')"
    @close="emit('close')"
  >
    <div class="source-picker" :aria-busy="loading">
      <p class="settings-field-note">{{ $t('settings.online_search.music_client.picker_desc') }}</p>
      <div v-if="loading" class="picker-loading" role="status">
        <span v-for="n in 3" :key="n" class="picker-skeleton" aria-hidden="true"></span>
        {{ $t('settings.online_search.music_client.discovering') }}
      </div>
      <div v-else-if="error" class="picker-error">
        <p class="settings-error" role="alert">{{ error }}</p>
        <button class="secondary-action" type="button" @click="emit('retry')">
          {{ $t('settings.online_search.music_client.retry') }}
        </button>
      </div>
      <template v-else>
        <input
          v-model="query"
          class="text-input"
          type="search"
          data-testid="filter-sources"
          :aria-label="$t('settings.online_search.music_client.filter')"
          :placeholder="$t('settings.online_search.music_client.filter')"
        />
        <div class="picker-summary">
          <span>{{
            $t('settings.online_search.music_client.candidates_count', { count: filtered.length })
          }}</span>
          <button
            class="picker-select-all"
            type="button"
            :disabled="available.length === 0"
            @click="toggleVisible"
          >
            {{
              $t(
                allVisibleSelected
                  ? 'settings.online_search.music_client.deselect_visible'
                  : 'settings.online_search.music_client.select_visible'
              )
            }}
          </button>
        </div>
        <div class="candidate-list">
          <label
            v-for="source in filtered"
            :key="source.sourceId"
            class="candidate-row"
            :class="{ added: isAdded(source) }"
          >
            <input
              type="checkbox"
              :data-testid="`candidate-${source.sourceId}`"
              :checked="isAdded(source) || selectedIds.includes(source.sourceId)"
              :disabled="isAdded(source)"
              @change="toggle(source, ($event.target as HTMLInputElement).checked)"
            />
            <span class="candidate-info"
              ><span class="candidate-name">{{ displayName(source) }}</span
              ><span class="candidate-id">{{ source.name }} · {{ source.sourceId }}</span></span
            >
            <span v-if="isAdded(source)" class="added-label"
              ><Icon icon="mdi:check" :width="16" aria-hidden="true" />{{
                $t('settings.online_search.music_client.already_added')
              }}</span
            >
          </label>
        </div>
        <p v-if="!filtered.length" class="picker-empty" role="status">
          {{
            $t(
              sources.length
                ? 'settings.online_search.music_client.no_matches'
                : 'settings.online_search.music_client.no_candidates'
            )
          }}
        </p>
      </template>
    </div>
    <template #footer>
      <p v-if="saveError" class="settings-error" role="alert">{{ saveError }}</p>
      <p class="selection-count" role="status">
        {{ $t('settings.online_search.music_client.selected_count', { count: selected.length }) }}
      </p>
      <div class="picker-actions">
        <button
          class="secondary-action"
          type="button"
          data-testid="cancel-source-selection"
          @click="emit('close')"
        >
          {{ $t('common.cancel') }}
        </button>
        <button
          class="primary-action"
          type="button"
          data-testid="confirm-source-selection"
          :disabled="loading || !!error || !selected.length"
          @click="emit('confirm', selected)"
        >
          {{ $t('settings.online_search.music_client.add_selected') }}
        </button>
      </div>
    </template>
  </SettingsDialog>
</template>

<style scoped lang="scss">
@use '@/theme/settings.scss';
.source-picker {
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
}
.picker-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
.picker-select-all {
  min-height: 44px;
  border: 0;
  padding: var(--space-2);
  background: transparent;
  color: var(--primary-color);
  font: inherit;
  cursor: pointer;
  &:disabled {
    color: var(--text-disabled);
    cursor: default;
  }
  &:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
}
.candidate-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 64px;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--hairline);
  cursor: pointer;
  box-sizing: border-box;
  &.added {
    cursor: default;
  }
  input {
    width: 20px;
    height: 20px;
    margin: 0;
    flex-shrink: 0;
    accent-color: var(--primary-color);
  }
  input:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 3px;
  }
}
.candidate-info {
  display: grid;
  gap: var(--space-1);
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.candidate-name {
  font-size: var(--font-size-base);
  color: var(--text-color);
}
.candidate-id {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}
.added-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  flex-shrink: 0;
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
}
.picker-empty,
.selection-count {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  line-height: var(--line-height-normal);
}
.picker-empty {
  padding: var(--space-5) 0;
  text-align: center;
}
.selection-count {
  margin-bottom: var(--space-3);
}
.picker-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
}
.picker-actions button {
  min-width: 0;
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  white-space: normal;
}
.picker-actions .primary-action {
  color: var(--on-primary-color);
}
.picker-loading,
.picker-error {
  display: grid;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
.picker-skeleton {
  display: block;
  height: 52px;
  background: var(--bg-input);
  border-radius: var(--radius-sm);
}
</style>

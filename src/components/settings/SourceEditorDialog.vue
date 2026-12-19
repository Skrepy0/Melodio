<script setup lang="ts">
import { reactive } from 'vue'
import SettingsDialog from './SettingsDialog.vue'
import {
  SOURCE_TEXT_MAX_LENGTH,
  SOURCE_ICON_MAX_LENGTH,
  type MusicSourceDefinition,
} from '@/services/search/sourceCatalog'
const props = defineProps<{ source: MusicSourceDefinition | null; error: string }>()
const emit = defineEmits<{
  (event: 'close'): void
  (event: 'save', source: MusicSourceDefinition): void
}>()
const draft = reactive({
  sourceId: props.source?.sourceId ?? '',
  name: props.source?.name ?? '',
  icon: props.source?.icon ?? '',
  displayName: {
    'zh-CN': props.source?.displayName['zh-CN'] ?? '',
    'en-US': props.source?.displayName['en-US'] ?? '',
  },
})
const submit = () => emit('save', { ...draft, displayName: { ...draft.displayName } })
</script>

<template>
  <SettingsDialog
    :title="
      $t(
        source
          ? 'settings.online_search.music_client.edit_title'
          : 'settings.online_search.music_client.add_title'
      )
    "
    @close="emit('close')"
  >
    <form id="source-editor-form" class="settings-form source-editor-form" @submit.prevent="submit">
      <p class="settings-field-note">{{ $t('settings.online_search.music_client.editor_desc') }}</p>
      <label class="settings-field">
        <span>{{ $t('settings.online_search.music_client.source_id') }}</span>
        <input
          v-model="draft.sourceId"
          class="text-input"
          data-testid="source-id"
          data-autofocus
          :maxlength="SOURCE_TEXT_MAX_LENGTH"
          autocomplete="off"
          autocapitalize="none"
          :spellcheck="false"
          required
        />
      </label>
      <label class="settings-field">
        <span>{{ $t('settings.online_search.music_client.client_name') }}</span>
        <input
          v-model="draft.name"
          class="text-input"
          data-testid="source-name"
          :maxlength="SOURCE_TEXT_MAX_LENGTH"
          autocomplete="off"
          autocapitalize="none"
          :spellcheck="false"
          required
        />
      </label>
      <label class="settings-field">
        <span>{{ $t('settings.online_search.music_client.source_icon') }}</span>
        <input
          v-model="draft.icon"
          class="text-input"
          data-testid="source-icon"
          :maxlength="SOURCE_ICON_MAX_LENGTH"
          autocomplete="off"
          autocapitalize="none"
          :spellcheck="false"
        />
      </label>
      <label class="settings-field">
        <span>{{ $t('settings.online_search.music_client.display_zh') }}</span>
        <input
          v-model="draft.displayName['zh-CN']"
          class="text-input"
          data-testid="source-display-zh"
          :maxlength="SOURCE_TEXT_MAX_LENGTH"
          required
        />
      </label>
      <label class="settings-field">
        <span>{{ $t('settings.online_search.music_client.display_en') }}</span>
        <input
          v-model="draft.displayName['en-US']"
          class="text-input"
          data-testid="source-display-en"
          :maxlength="SOURCE_TEXT_MAX_LENGTH"
          required
        />
      </label>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <div class="editor-actions">
        <button
          class="secondary-action"
          type="button"
          data-testid="cancel-source-editor"
          @click="emit('close')"
        >
          {{ $t('common.cancel') }}
        </button>
        <button
          class="primary-action"
          type="submit"
          form="source-editor-form"
          data-testid="save-source"
        >
          {{
            $t(
              source
                ? 'settings.online_search.music_client.save'
                : 'settings.online_search.music_client.add'
            )
          }}
        </button>
      </div>
    </template>
  </SettingsDialog>
</template>

<style scoped lang="scss">
@use '@/theme/settings.scss';
.editor-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
}
.editor-actions button {
  border-radius: var(--radius-sm);
  min-width: 0;
  white-space: normal;
}
.editor-actions .primary-action {
  color: var(--on-primary-color);
}
</style>

<script setup lang="ts">
import { reactive } from 'vue'
import SettingsDialog from './SettingsDialog.vue'
import {
  SOURCE_TEXT_MAX_LENGTH,
  SOURCE_ICON_MAX_LENGTH,
  type MusicSourceDefinition,
} from '@/services/search/sourceCatalog'
import { parseI18n } from '@/utils/functions.js'
import { LANGS } from '@/i18n/index.js'
import { useAppStore } from '@/stores/app.js'
const currnetLang = useAppStore().getLanguage()
const props = defineProps<{ source: MusicSourceDefinition | null; error: string }>()
const emit = defineEmits<{
  (event: 'close'): void
  (event: 'save', source: MusicSourceDefinition): void
}>()
const draft = reactive({
  sourceId: props.source?.sourceId ?? '',
  name: props.source?.name ?? '',
  icon: props.source?.icon ?? '',
  displayNameRawString: '',
  displayName: {
    'zh-CN': props.source?.displayName['zh-CN'] ?? '',
    'en-US': props.source?.displayName['en-US'] ?? '',
  },
})
const updateDisplayName = (e: Event) => {
  const rawString: string = (e.target as HTMLInputElement).value
  const parsedLang = parseI18n(rawString)
  for (const key of LANGS) {
    draft.displayName[key] = parsedLang[key] === '' ? parsedLang[currnetLang] : parsedLang[key]
  }
}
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
        <span>{{ $t('settings.online_search.music_client.display') }}</span>
        <input
          :v-model="draft.displayNameRawString"
          @input="updateDisplayName"
          class="text-input"
          data-testid="source-display"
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

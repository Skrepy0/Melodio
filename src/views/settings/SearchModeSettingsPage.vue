<script lang="ts" setup>
import { IonPage, onIonViewWillEnter } from '@ionic/vue'
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { useI18n } from 'vue-i18n'
import router from '@/router'
import PageTitle from '@/components/PageTitle.vue'
import SettingsPageLink from '@/components/settings/SettingsPageLink.vue'
import type { HorizontalSelectOption } from '@/utils/interface'
import { getSearchMode, setSearchMode, type SearchMode } from '@/services/search/provider'
import { isCustomSearchConfigured } from '@/services/search/customConfig'

const customConfigured = ref(isCustomSearchConfigured())
const initialMode = getSearchMode()
const mode = ref<SearchMode>(
  initialMode === 'custom' && !customConfigured.value ? 'embedded' : initialMode
)
const { t } = useI18n()

function refresh() {
  customConfigured.value = isCustomSearchConfigured()
  const nextMode = getSearchMode()
  if (nextMode === 'custom' && !customConfigured.value) {
    mode.value = 'embedded'
    setSearchMode('embedded')
    return
  }
  mode.value = nextMode
}

const options = computed<HorizontalSelectOption[]>(() => [
  {
    value: 'embedded',
    label: t('settings.online_search.search_mode.options.embedded.label'),
    description: t('settings.online_search.search_mode.options.embedded.desc'),
    icon: 'mdi:cellphone-cog',
  },
  {
    value: 'official',
    label: t('settings.online_search.search_mode.options.official.label'),
    description: t('settings.online_search.search_mode.options.official.desc'),
    icon: 'mdi:cloud-outline',
  },
  {
    value: 'custom',
    label: t('settings.online_search.search_mode.options.custom.label'),
    description: t('settings.online_search.search_mode.options.custom.desc'),
    icon: 'mdi:server-outline',
    disabled: !customConfigured.value,
  },
])

const updateMode = (value: SearchMode) => {
  if (value === 'custom' && !customConfigured.value) return
  mode.value = value
  setSearchMode(value)
}

const goBack = () => router.back()
const goToCustomBackendSettings = () => router.push('/settings/library/custom-backend')

refresh()
onIonViewWillEnter(refresh)
</script>

<template>
  <ion-page>
    <div class="settings-page">
      <PageTitle :go-back="goBack" :title="$t('settings.online_search.search_mode.title')" />
      <div class="settings-content">
        <section
          class="settings-group"
          :aria-label="$t('settings.online_search.search_mode.title')"
        >
          <p class="group-footer mode-intro">{{ $t('settings.online_search.search_mode.desc') }}</p>
          <label
            v-for="option in options"
            :key="option.value"
            class="setting-item mode-option"
            :class="{ unavailable: option.disabled, active: mode === option.value }"
          >
            <div class="setting-row">
              <div class="item-left">
                <Icon :icon="option.icon!" class="item-icon" :width="22" aria-hidden="true" />
                <span class="item-label">{{ option.label }}</span>
              </div>
              <input
                class="mode-radio"
                type="radio"
                name="search-mode"
                :value="option.value"
                :checked="mode === option.value"
                :disabled="option.disabled"
                :aria-label="option.label"
                @change="updateMode(option.value as SearchMode)"
              />
            </div>
            <p class="setting-desc">{{ option.description }}</p>
            <p v-if="option.disabled" class="setting-desc">
              {{ $t('settings.online_search.search_mode.custom_unavailable') }}
            </p>
          </label>
        </section>
        <section class="settings-group">
          <SettingsPageLink
            :click="goToCustomBackendSettings"
            :desc="$t('settings.online_search.custom_backend.desc')"
            :title="$t('settings.online_search.custom_backend.configure')"
            icon="mdi:server-network-outline"
          />
        </section>
      </div>
    </div>
  </ion-page>
</template>

<style lang="scss" scoped>
@use '../../theme/settings.scss';

.mode-intro {
  margin: 0;
}
.mode-option {
  cursor: pointer;
}
.mode-option.active .item-icon {
  color: var(--primary-color);
}
.mode-option.unavailable {
  cursor: not-allowed;
}
.mode-option.unavailable .item-label,
.mode-option.unavailable .item-icon {
  opacity: 0.5;
}
.mode-option .item-label {
  white-space: normal;
}
.mode-radio {
  appearance: none;
  -webkit-appearance: none;
  display: grid;
  place-content: center;
  width: 20px;
  height: 20px;
  margin: 0;
  flex-shrink: 0;
  border: 2px solid var(--hairline-strong);
  border-radius: var(--radius-full);
  background: transparent;
  cursor: inherit;

  &::before {
    content: '';
    width: 10px;
    height: 10px;
    border-radius: var(--radius-full);
    background: var(--primary-color);
    transform: scale(0);
  }

  &:checked {
    border-color: var(--primary-color);

    &::before {
      transform: scale(1);
    }
  }

  &:disabled {
    opacity: 0.5;
  }
}
.mode-radio:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 4px;
}
</style>

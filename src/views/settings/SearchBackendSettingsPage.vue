<script setup lang="ts">
import { IonPage, onIonViewWillEnter } from '@ionic/vue'
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import PageTitle from '@/components/PageTitle.vue'
import FunctionSwitch from '@/components/settings/FunctionSwitch.vue'
import {
  clearCustomSearchSettings,
  getCustomSearchConfig,
  normalizeCustomBaseUrl,
  saveCustomSearchSettings,
} from '@/services/search/customConfig'

const router = useRouter()
const { t } = useI18n()
const baseUrl = ref('')
const secret = ref('')
const allowInsecureHttp = ref(false)
const configured = ref(false)
const busy = ref(false)
const errorMessage = ref('')
const saved = ref(false)

const saveLabel = computed(() =>
  busy.value
    ? t('settings.online_search.custom_backend.saving')
    : t('settings.online_search.custom_backend.save')
)

function loadConfig() {
  const config = getCustomSearchConfig()
  baseUrl.value = config?.custom.baseUrl ?? ''
  allowInsecureHttp.value = config?.custom.allowInsecureHttp ?? false
  configured.value = config !== null
  secret.value = ''
  saved.value = false
  errorMessage.value = ''
}

function showError(message: string) {
  errorMessage.value = message
  saved.value = false
}

async function save() {
  if (busy.value) return
  busy.value = true
  errorMessage.value = ''
  saved.value = false
  try {
    normalizeCustomBaseUrl(baseUrl.value, allowInsecureHttp.value)
    if (!secret.value.trim() && !configured.value) {
      throw new Error('Secret is required')
    }
    await saveCustomSearchSettings({
      baseUrl: baseUrl.value,
      secret: secret.value,
      allowInsecureHttp: allowInsecureHttp.value,
    })
    configured.value = true
    secret.value = ''
    saved.value = true
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'Secret is required') {
      showError(t('settings.online_search.custom_backend.secret_required'))
    } else if (message === 'HTTPS is required') {
      showError(t('settings.online_search.custom_backend.https_required'))
    } else {
      showError(t('settings.online_search.custom_backend.save_failed'))
    }
  } finally {
    busy.value = false
  }
}

async function clear() {
  if (busy.value || !configured.value) return
  busy.value = true
  errorMessage.value = ''
  saved.value = false
  try {
    await clearCustomSearchSettings()
    baseUrl.value = ''
    secret.value = ''
    allowInsecureHttp.value = false
    configured.value = false
  } catch {
    showError(t('settings.online_search.custom_backend.clear_failed'))
  } finally {
    busy.value = false
  }
}

loadConfig()
onIonViewWillEnter(() => {
  if (!busy.value) loadConfig()
})
</script>

<template>
  <ion-page>
    <div class="settings-page">
      <PageTitle
        :go-back="() => router.back()"
        :title="$t('settings.online_search.custom_backend.title')"
      />
      <div class="settings-content">
        <section class="settings-group custom-backend-group">
          <p class="group-footer backend-intro">
            {{ $t('settings.online_search.custom_backend.desc') }}
          </p>

          <label class="backend-field setting-item">
            <span class="setting-row field-heading"
              ><span class="item-left"
                ><Icon
                  icon="mdi:link-variant"
                  class="item-icon"
                  :width="22"
                  aria-hidden="true"
                /><span class="item-label">{{
                  $t('settings.online_search.custom_backend.base_url')
                }}</span></span
              ></span
            >
            <input
              v-model="baseUrl"
              autocomplete="url"
              class="text-input"
              inputmode="url"
              :placeholder="$t('settings.online_search.custom_backend.base_url_placeholder')"
              type="url"
            />
          </label>

          <label class="backend-field setting-item">
            <span class="setting-row field-heading"
              ><span class="item-left"
                ><Icon
                  icon="mdi:key-outline"
                  class="item-icon"
                  :width="22"
                  aria-hidden="true"
                /><span class="item-label">{{
                  $t('settings.online_search.custom_backend.secret')
                }}</span></span
              ></span
            >
            <input
              v-model="secret"
              autocomplete="new-password"
              class="text-input"
              :placeholder="$t('settings.online_search.custom_backend.secret_placeholder')"
              type="password"
            />
          </label>
          <div class="credential-note">
            <Icon icon="mdi:shield-lock-outline" :width="18" aria-hidden="true" />
            <p>{{ $t('settings.online_search.custom_backend.secret_desc') }}</p>
          </div>
        </section>
        <section class="settings-group custom-backend-options">
          <FunctionSwitch
            :checked="allowInsecureHttp"
            :change="
              (event: Event) => (allowInsecureHttp = (event.target as HTMLInputElement).checked)
            "
            :desc="$t('settings.online_search.custom_backend.allow_http_desc')"
            icon="mdi:lan-connect"
            :title="$t('settings.online_search.custom_backend.allow_http')"
          />
        </section>
        <section class="settings-group backend-footer">
          <p v-if="errorMessage" aria-live="polite" class="settings-error" role="alert">
            {{ errorMessage }}
          </p>
          <p v-if="saved" aria-live="polite" class="settings-success">
            {{ $t('settings.online_search.custom_backend.saved') }}
          </p>
          <p v-if="configured && !saved" class="configured-hint">
            {{ $t('settings.online_search.custom_backend.configured') }}
          </p>

          <div class="backend-actions">
            <button
              class="primary-action"
              data-testid="save-custom-search"
              :disabled="busy"
              type="button"
              @click="save"
            >
              <Icon icon="mdi:content-save-outline" :width="20" aria-hidden="true" />
              {{ saveLabel }}
            </button>
            <button
              class="secondary-action"
              data-testid="clear-custom-search"
              :disabled="busy || !configured"
              type="button"
              @click="clear"
            >
              <Icon icon="mdi:delete-outline" :width="20" aria-hidden="true" />
              {{ $t('settings.online_search.custom_backend.clear') }}
            </button>
          </div>
        </section>
      </div>
    </div>
  </ion-page>
</template>

<style lang="scss" scoped>
@use '../../theme/settings.scss';

.backend-intro {
  margin: 0;
}
.backend-field {
  padding-bottom: var(--space-4);
}
.field-heading {
  min-height: 44px;
}
.backend-field .text-input {
  width: calc(100% - var(--space-4) * 2 - 34px);
  margin-left: calc(var(--space-4) + 34px);
}
.credential-note {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: 0 var(--space-4) var(--space-3) calc(var(--space-4) + 34px);
  color: var(--text-tertiary);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-normal);
  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
  p {
    margin: 0;
  }
}
.backend-footer {
  padding: var(--space-4);
}
.configured-hint {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
}
.text-input {
  width: 100%;
  box-sizing: border-box;
  min-height: 48px;
  padding: 0 14px;
  border: 1px solid var(--input-border);
  border-radius: var(--radius-sm);
  background: var(--bg-input);
  color: var(--text-color);
  font: inherit;
  font-size: 16px;
  line-height: 1.4;
  transition:
    border-color var(--duration-fast) ease,
    box-shadow var(--duration-fast) ease;
}

.text-input:focus {
  outline: none;
  border-color: var(--primary-color);
  box-shadow: 0 0 0 3px var(--focus-ring);
}

.settings-error {
  margin: 0;
  color: var(--danger-color);
  font-size: var(--font-size-sm);
  line-height: 1.5;
}

.settings-success {
  margin: 0;
  color: var(--success-color);
  font-size: var(--font-size-sm);
  line-height: 1.5;
}

.backend-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding-top: var(--space-3);
}

.primary-action,
.secondary-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 44px;
  padding: 0 16px;
  border-radius: var(--radius-lg);
  font: inherit;
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition:
    transform var(--duration-fast) ease,
    opacity var(--duration-fast) ease,
    background-color var(--duration-fast) ease;
}

.primary-action {
  border: 1px solid var(--primary-color);
  background: var(--primary-color);
  color: var(--text-on-primary, #fff);
}

.secondary-action {
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-color);
}

.primary-action:disabled,
.secondary-action:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.primary-action:active:not(:disabled),
.secondary-action:active:not(:disabled) {
  transform: translateY(1px);
}
</style>

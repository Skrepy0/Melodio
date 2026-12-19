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
      <div class="settings-content backend-content">
        <p class="backend-intro">
          {{ $t('settings.online_search.custom_backend.desc') }}
        </p>
        <section class="settings-group backend-connection">
          <div class="backend-section-header">
            <h2 class="backend-section-title">
              {{ $t('settings.online_search.custom_backend.connection_heading') }}
            </h2>
            <span class="backend-status">
              <Icon
                v-if="configured"
                icon="mdi:check-circle-outline"
                :width="16"
                aria-hidden="true"
              />
              {{
                $t(
                  configured
                    ? 'settings.online_search.custom_backend.status_configured'
                    : 'settings.online_search.custom_backend.status_empty'
                )
              }}
            </span>
          </div>
          <div class="settings-form">
            <label class="settings-field">
              <span>{{ $t('settings.online_search.custom_backend.base_url') }}</span>
              <input
                v-model="baseUrl"
                autocomplete="url"
                class="text-input"
                inputmode="url"
                autocapitalize="none"
                :spellcheck="false"
                :disabled="busy"
                :placeholder="$t('settings.online_search.custom_backend.base_url_placeholder')"
                type="url"
              />
            </label>

            <div class="settings-field">
              <label for="custom-backend-secret">
                {{ $t('settings.online_search.custom_backend.secret') }}
              </label>
              <input
                id="custom-backend-secret"
                v-model="secret"
                aria-describedby="custom-secret-note"
                autocomplete="new-password"
                class="text-input"
                :disabled="busy"
                :placeholder="
                  $t(
                    configured
                      ? 'settings.online_search.custom_backend.secret_placeholder_configured'
                      : 'settings.online_search.custom_backend.secret_placeholder'
                  )
                "
                type="password"
              />
              <span id="custom-secret-note" class="settings-field-note">
                {{ $t('settings.online_search.custom_backend.secret_desc') }}
              </span>
              <span v-if="configured" class="settings-field-note">
                {{ $t('settings.online_search.custom_backend.configured') }}
              </span>
            </div>
          </div>
        </section>
        <section class="settings-group custom-backend-options">
          <h2 class="backend-section-title backend-network-title">
            {{ $t('settings.online_search.custom_backend.network_heading') }}
          </h2>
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
      </div>
      <footer class="backend-footer">
        <p v-if="errorMessage" aria-live="polite" class="settings-error" role="alert">
          {{ errorMessage }}
        </p>
        <p v-if="saved" aria-live="polite" class="settings-success" role="status">
          {{ $t('settings.online_search.custom_backend.saved') }}
        </p>

        <div class="settings-form-actions">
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
            v-if="configured"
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
      </footer>
    </div>
  </ion-page>
</template>

<style lang="scss" scoped>
@use '../../theme/settings.scss';

.backend-content {
  min-height: 0;
  padding-bottom: var(--space-5);
}
.backend-intro {
  margin: 0;
  padding: var(--space-2) var(--space-4) var(--space-5);
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-normal);
}
.backend-connection {
  padding-top: 0;
}
.backend-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 0 var(--space-4) var(--space-1);
}
.backend-section-title {
  margin: 0;
  color: var(--text-color);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}
.backend-status {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: var(--space-1);
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
}
.backend-network-title {
  padding: var(--space-3) var(--space-4) var(--space-1);
}
.backend-footer {
  flex-shrink: 0;
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  padding-bottom: calc(
    var(--space-4) + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))
  );
  border-top: 1px solid var(--hairline);
  background: var(--settings-bg);

  .settings-form-actions {
    display: flex;
    align-items: stretch;
  }

  .primary-action {
    flex: 1;
  }

  .secondary-action {
    flex-shrink: 0;
    font-size: var(--font-size-sm);
  }
}
</style>

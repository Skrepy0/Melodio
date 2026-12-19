<script setup lang="ts">
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import { trapTabKey, useDialogA11y } from '@/composables/useDialogA11y'
defineProps<{ title: string }>()
const emit = defineEmits<{ (event: 'close'): void }>()
const container = ref<HTMLElement | null>(null)
const titleId = `source-dialog-${Math.random().toString(36).slice(2)}`
useDialogA11y(container, () => emit('close'))
</script>

<template>
  <Teleport to="body">
    <div
      class="settings-dialog-overlay"
      @click.self="emit('close')"
      @keydown="trapTabKey($event, container)"
    >
      <div
        ref="container"
        class="settings-dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
      >
        <header class="settings-dialog-header">
          <h2 :id="titleId">{{ title }}</h2>
          <button
            class="dialog-close"
            type="button"
            :aria-label="$t('common.cancel')"
            @click="emit('close')"
          >
            <Icon icon="mdi:close" :width="22" aria-hidden="true" />
          </button>
        </header>
        <div class="settings-dialog-body"><slot /></div>
        <footer class="settings-dialog-footer"><slot name="footer" /></footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.settings-dialog-overlay {
  @include dialog-overlay;
  padding: var(--space-4);
  box-sizing: border-box;
  overscroll-behavior: contain;
}
.settings-dialog {
  @include dialog-container(480px);
  max-width: 100%;
  max-height: calc(100vh - var(--space-4) * 2);
  max-height: calc(
    100dvh - var(--space-4) *
      2 - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px)
  );
  display: flex;
  flex-direction: column;
  color: var(--text-color);
}
.settings-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--hairline);
  flex-shrink: 0;
  h2 {
    margin: 0;
    min-width: 0;
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-semibold);
    overflow-wrap: anywhere;
  }
}
.dialog-close {
  @include icon-button(44px);
  flex-shrink: 0;
}
.settings-dialog-body {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  @include custom-scrollbar(3px);
}
.settings-dialog-footer {
  padding: var(--space-4);
  border-top: 1px solid var(--hairline);
  flex-shrink: 0;
}
@media (prefers-reduced-motion: reduce) {
  .settings-dialog {
    animation: none;
  }
}
</style>

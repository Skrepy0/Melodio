<script lang="ts" setup>
import { Icon } from '@iconify/vue'

interface Props {
  icon: string
  title: string
  description?: string
  icon_width?: number
  checked: any[] | boolean | Set<any> | undefined
  disabled?: boolean
  change: (e: Event) => void
}
const props = defineProps<Props>()
</script>

<template>
  <div :class="{ unavailable: props.disabled }" class="setting-item">
    <div class="setting-row">
      <div class="item-left">
        <Icon :icon="props.icon" :width="props.icon_width ?? 22" class="item-icon" />
        <span class="item-label">{{ props.title }}</span>
      </div>
      <div class="item-right">
        <slot name="actions" />
        <label class="switch">
          <input
            :aria-label="props.title"
            :checked="props.checked"
            :disabled="props.disabled"
            type="checkbox"
            @change="props.change"
          />
          <span class="slider round"></span>
        </label>
      </div>
    </div>
    <div v-if="props.description" class="setting-desc">{{ props.description }}</div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/theme/settings.scss';

.unavailable {
  opacity: 0.6;
}
</style>

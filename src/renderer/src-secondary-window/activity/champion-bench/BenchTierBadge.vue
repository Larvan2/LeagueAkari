<template>
  <span
    class="pointer-events-none absolute top-0 left-0 flex h-3 items-center justify-center rounded-tl-sm rounded-br-xs px-0.5 text-[9px] leading-none font-bold tabular-nums"
    :class="{ 'opacity-75': muted }"
    :style="{ backgroundColor: colors.color, color: colors.badgeTextColor }"
    aria-hidden="true"
  >
    T{{ tier }}
  </span>
</template>

<script setup lang="ts">
import { useTierTheme } from '@secondary-window/components/champion-statistics/theme'
import { computed } from 'vue'

const props = defineProps<{
  tier: number
  muted?: boolean
}>()

const { getTierColors } = useTierTheme()
const colors = computed(() => getTierColors(props.tier))
</script>

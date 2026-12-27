<template>
  <SettingsSection>
    <div class="@container mx-auto box-border max-w-120 px-3 py-2">
      <div class="bench-strip">
        <NSpin :show="selecting" :delay="200" :size="16" :aria-busy="selecting">
          <BenchTooltip :text="currentLabel">
            <div class="relative size-(--bench-icon-size)">
              <ChampionIcon
                :champion-id="currentChampionId ?? -1"
                class="box-border size-full rounded-sm border border-solid"
                :class="currentChampionId ? 'border-la-link' : 'border-la-line/20'"
                role="img"
                :aria-label="t('activity.championBench.current')"
              />
              <BenchTierBadge
                v-if="currentChampionId && currentChampionTier != null"
                :tier="currentChampionTier"
              />
            </div>
          </BenchTooltip>
        </NSpin>

        <div class="bench-divider" aria-hidden="true" />

        <div
          class="flex min-w-0 flex-col motion-safe:transition-[row-gap] motion-safe:duration-240"
          :class="subset.length && champions.length ? 'gap-y-2' : 'gap-y-0'"
        >
          <BenchChampionPool
            personal
            :champions="subset"
            @select="(id, complete) => emit('select', id, complete)"
          />
          <BenchChampionPool
            :champions="champions"
            :fill-row="champions.length > 0 || subset.length === 0"
            @select="(id, complete) => emit('select', id, complete)"
          />
        </div>
      </div>
    </div>
  </SettingsSection>
</template>

<script setup lang="ts">
import SettingsSection from '@renderer-shared/components/settings-navigation/SettingsSection.vue'
import ChampionIcon from '@renderer-shared/components/widgets/ChampionIcon.vue'
import { useAkariResourceProvider } from '@renderer-shared/providers/akari-resource'
import { useTranslation } from 'i18next-vue'
import { NSpin } from 'naive-ui'
import { computed } from 'vue'

import BenchChampionPool from './BenchChampionPool.vue'
import BenchTierBadge from './BenchTierBadge.vue'
import BenchTooltip from './BenchTooltip.vue'
import type { BenchChampionOption } from './types'

const props = defineProps<{
  currentChampionId: number | null
  currentChampionTier?: number | null
  champions: readonly BenchChampionOption[]
  subset: readonly BenchChampionOption[]
  selecting?: boolean
}>()

const emit = defineEmits<{
  select: [championId: number, complete: boolean]
}>()

const { t } = useTranslation()
const resources = useAkariResourceProvider()

const currentLabel = computed(() => {
  if (!props.currentChampionId) {
    return undefined
  }

  const name = resources.champions.name(props.currentChampionId)

  return props.currentChampionTier != null ? `${name} · T${props.currentChampionTier}` : name
})
</script>

<style scoped>
.bench-strip {
  --bench-gutter: 1.5rem;

  /* Eleven portraits share the space left after the divider and nine bench gaps. */
  --bench-icon-size: min(2.25rem, calc((100cqi - var(--bench-gutter) - 2.25rem) / 11));
  display: grid;
  grid-template-columns: var(--bench-icon-size) var(--bench-gutter) minmax(0, 1fr);
  align-items: start;
}

.bench-divider {
  place-self: stretch center;
  width: 1px;
  background: rgb(var(--la-card-border-rgb) / 20%);
}
</style>

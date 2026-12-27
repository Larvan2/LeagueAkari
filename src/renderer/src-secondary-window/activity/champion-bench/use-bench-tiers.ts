import { useInstance } from '@renderer-shared/shards'
import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'
import { LoggerRenderer } from '@renderer-shared/shards/logger'
import { useChampionData } from '@secondary-window/context'
import { useChampionDataStore } from '@secondary-window/shards/champion-data/store'
import type { ChampionDataSourceId } from '@shared/types/champion-data'
import { formatError } from '@shared/utils/errors'
import { isAbortError } from '@shared/utils/queue-keeper'
import { type Ref, computed, onScopeDispose, shallowRef, watch } from 'vue'

export type BenchTierMode = 'aram' | 'aram_mayhem' | 'urf'

const BENCH_TIER_MODES: Partial<Record<string, BenchTierMode>> = {
  ARAM: 'aram',
  KIWI: 'aram_mayhem',
  URF: 'urf',
  ARURF: 'urf'
}

export function resolveBenchMode(gameMode: string | null | undefined): BenchTierMode | null {
  return gameMode ? (BENCH_TIER_MODES[gameMode] ?? null) : null
}

function supportsBenchTier(source: ChampionDataSourceId, mode: BenchTierMode) {
  return source === 'opgg' || mode === 'aram_mayhem'
}

export function resolveBenchTierSources(
  mode: BenchTierMode | null,
  defaultSource: ChampionDataSourceId | null,
  requestableSources: readonly ChampionDataSourceId[]
): ChampionDataSourceId[] {
  if (!mode) {
    return []
  }

  const supported = requestableSources.filter((source) => supportsBenchTier(source, mode))
  if (!defaultSource || !supported.includes(defaultSource)) {
    return supported
  }

  return [defaultSource, ...supported.filter((source) => source !== defaultSource)]
}

export function useBenchTiers(enabled: Ref<boolean>) {
  const lcs = useLeagueClientStore()
  const championDataStore = useChampionDataStore()
  const championData = useChampionData()
  const logger = useInstance(LoggerRenderer)

  const tiers = shallowRef<ReadonlyMap<number, number>>(new Map())
  let controller: AbortController | null = null

  const mode = computed(() => resolveBenchMode(lcs.gameflow.session?.gameData.queue.gameMode))

  const sources = computed(() =>
    resolveBenchTierSources(
      mode.value,
      championDataStore.effectiveDefaultSource,
      championDataStore.requestableSources
    )
  )

  const requestKey = computed(() => {
    if (!enabled.value || !mode.value || sources.value.length === 0) {
      return null
    }

    const opggFilter =
      mode.value === 'aram_mayhem'
        ? ''
        : `${championDataStore.settings.automation.opgg.region}:${championDataStore.settings.automation.opgg.tier}`

    return `${mode.value}|${sources.value.join(',')}|${opggFilter}`
  })

  const loadFromSource = (
    source: ChampionDataSourceId,
    targetMode: BenchTierMode,
    signal: AbortSignal
  ) => {
    if (source === 'qq101') {
      return championData.qq101.controller.loadMayhemChampionTiers(signal)
    }

    return championData.opgg.controller.loadModeTiers(targetMode, signal)
  }

  const cancel = () => {
    controller?.abort()
    controller = null
  }

  watch(
    requestKey,
    async (key) => {
      cancel()
      tiers.value = new Map()

      if (!key || !mode.value) {
        return
      }

      const targetMode = mode.value
      const candidates = [...sources.value]
      const current = new AbortController()
      controller = current

      for (const source of candidates) {
        try {
          const result = await loadFromSource(source, targetMode, current.signal)
          if (current.signal.aborted) {
            return
          }

          if (result.size > 0 || source === candidates[candidates.length - 1]) {
            tiers.value = result
            return
          }
        } catch (error) {
          if (current.signal.aborted || isAbortError(error)) {
            return
          }

          logger.warn(
            'ChampionBench',
            `Failed to load ${targetMode} tiers from ${source}`,
            formatError(error)
          )
        }
      }
    },
    { immediate: true }
  )

  onScopeDispose(cancel)

  return tiers
}

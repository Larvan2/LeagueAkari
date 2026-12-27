import { useLeagueClientStore } from '@renderer-shared/shards/league-client/store'
import { useChampionDataStore } from '@secondary-window/shards/champion-data/store'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'

import { resolveBenchMode, resolveBenchTierSources, useBenchTiers } from './use-bench-tiers'

const mockState = vi.hoisted(() => ({
  loadModeTiers: vi.fn(),
  loadMayhemChampionTiers: vi.fn(),
  warn: vi.fn()
}))

vi.mock('@renderer-shared/shards', () => ({
  useInstance: () => ({ warn: mockState.warn })
}))

vi.mock('@secondary-window/context', () => ({
  useChampionData: () => ({
    opgg: { controller: { loadModeTiers: mockState.loadModeTiers } },
    qq101: { controller: { loadMayhemChampionTiers: mockState.loadMayhemChampionTiers } }
  })
}))

function setGameMode(gameMode: string | null) {
  const lcs = useLeagueClientStore()
  lcs.gameflow.session = gameMode
    ? ({ gameData: { queue: { gameMode } } } as typeof lcs.gameflow.session)
    : null
}

afterEach(() => {
  mockState.loadModeTiers.mockReset()
  mockState.loadMayhemChampionTiers.mockReset()
  mockState.warn.mockReset()
  setActivePinia(undefined)
})

describe('resolveBenchMode', () => {
  it.each([
    ['ARAM', 'aram'],
    ['KIWI', 'aram_mayhem'],
    ['URF', 'urf'],
    ['ARURF', 'urf'],
    ['CLASSIC', null],
    ['CHERRY', null],
    [undefined, null]
  ])('maps %s to %s', (gameMode, expected) => {
    expect(resolveBenchMode(gameMode)).toBe(expected)
  })
})

describe('resolveBenchTierSources', () => {
  it('falls back to OP.GG for ARAM even when QQ101 is the default source', () => {
    expect(resolveBenchTierSources('aram', 'qq101', ['opgg', 'qq101'])).toEqual(['opgg'])
    expect(resolveBenchTierSources('aram', 'qq101', ['qq101'])).toEqual([])
  })

  it('prefers the configured default source for ARAM Mayhem and keeps the backup source', () => {
    expect(resolveBenchTierSources('aram_mayhem', 'qq101', ['opgg', 'qq101'])).toEqual([
      'qq101',
      'opgg'
    ])
    expect(resolveBenchTierSources('aram_mayhem', 'opgg', ['opgg', 'qq101'])).toEqual([
      'opgg',
      'qq101'
    ])
  })
})

describe('useBenchTiers', () => {
  it('loads ARAM tiers from OP.GG when QQ101 is preferred and clears on exit', async () => {
    setActivePinia(createPinia())

    const store = useChampionDataStore()
    store.settings.sourcePreferences.defaultSource = 'qq101'
    setGameMode('ARAM')

    mockState.loadModeTiers.mockResolvedValueOnce(
      new Map([
        [22, 0],
        [99, 1]
      ])
    )

    const enabled = ref(true)
    const scope = effectScope()
    const tiers = scope.run(() => useBenchTiers(enabled))!

    await vi.waitFor(() => expect(tiers.value.get(22)).toBe(0))
    expect(tiers.value.get(99)).toBe(1)
    expect(mockState.loadModeTiers).toHaveBeenCalledWith('aram', expect.any(AbortSignal))
    expect(mockState.loadMayhemChampionTiers).not.toHaveBeenCalled()

    enabled.value = false
    await vi.waitFor(() => expect(tiers.value.size).toBe(0))

    scope.stop()
  })

  it('falls back to the backup source when the primary Mayhem source fails', async () => {
    setActivePinia(createPinia())

    const store = useChampionDataStore()
    store.settings.sourcePreferences.defaultSource = 'qq101'
    setGameMode('KIWI')

    mockState.loadMayhemChampionTiers.mockRejectedValueOnce(new Error('network error'))
    mockState.loadModeTiers.mockResolvedValueOnce(new Map([[103, 0]]))

    const enabled = ref(true)
    const scope = effectScope()
    const tiers = scope.run(() => useBenchTiers(enabled))!

    await vi.waitFor(() => expect(tiers.value.get(103)).toBe(0))
    expect(mockState.loadMayhemChampionTiers).toHaveBeenCalledOnce()
    expect(mockState.loadModeTiers).toHaveBeenCalledWith('aram_mayhem', expect.any(AbortSignal))
    expect(mockState.warn).toHaveBeenCalledOnce()

    scope.stop()
  })

  it('aborts an in-flight request when switching modes and discards stale results', async () => {
    setActivePinia(createPinia())

    const store = useChampionDataStore()
    store.settings.sourcePreferences.defaultSource = 'opgg'
    setGameMode('ARAM')

    const pending = Promise.withResolvers<Map<number, number>>()
    mockState.loadModeTiers
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(new Map([[157, 1]]))

    const enabled = ref(true)
    const scope = effectScope()
    const tiers = scope.run(() => useBenchTiers(enabled))!

    await vi.waitFor(() => expect(mockState.loadModeTiers).toHaveBeenCalledTimes(1))
    const firstSignal = mockState.loadModeTiers.mock.calls[0][1] as AbortSignal

    setGameMode('KIWI')
    await vi.waitFor(() => expect(tiers.value.get(157)).toBe(1))
    expect(firstSignal.aborted).toBe(true)

    pending.resolve(new Map([[22, 0]]))
    await Promise.resolve()
    expect(tiers.value.get(22)).toBeUndefined()
    expect(tiers.value.get(157)).toBe(1)

    scope.stop()
  })
})

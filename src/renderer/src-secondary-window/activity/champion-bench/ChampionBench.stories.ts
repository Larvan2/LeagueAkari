import { sleep } from '@shared/utils/sleep'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import { NButton } from 'naive-ui'
import { useArgs } from 'storybook/preview-api'
import { fn } from 'storybook/test'
import { ref } from 'vue'

import ChampionBench from './ChampionBench.vue'
import type { BenchChampionOption } from './types'

function option(
  championId: number,
  availability: BenchChampionOption['availability'] = 'available',
  tier: number | null = null
): BenchChampionOption {
  return { championId, availability, tier }
}

const champions = [
  option(22, 'available', 0),
  option(99, 'available', 1),
  option(81, 'available', 2),
  option(103, 'available', 1),
  option(54, 'waiting', 3),
  option(53, 'available', 4),
  option(202, 'available', 0),
  option(117, 'locked', 2),
  option(161, 'available', 5),
  option(412, 'available', null)
]

const personalChoices = [
  option(89, 'available', 0),
  option(267, 'available', 1),
  option(254, 'available', 3)
]
const overflowBench = [
  ...champions,
  option(64, 'available', 2),
  option(1, 'available', 1),
  option(86, 'available', 4)
]

const meta = {
  id: 'secondary-window-activity-champion-bench',
  title: '副窗口/活动/英雄选择台',
  component: ChampionBench,
  parameters: { akariStoryPanelMaxWidth: 530 },
  args: {
    currentChampionId: 157,
    currentChampionTier: 2,
    champions,
    subset: [],
    onSelect: fn()
  },
  render: (args, { parameters }) => {
    const [, updateArgs] = useArgs()

    return {
      components: { ChampionBench },
      setup() {
        const selecting = ref(false)

        const select = async (championId: number, complete: boolean) => {
          if (selecting.value) {
            return
          }

          selecting.value = true
          await sleep(parameters.selectionDelay ?? 80)
          selecting.value = false

          if (!complete) {
            return
          }

          const pickedFromSubset = args.subset.find(
            (champion) => champion.championId === championId
          )
          if (pickedFromSubset) {
            const unchosen = args.subset.filter((champion) => champion.championId !== championId)

            updateArgs({
              currentChampionId: championId,
              currentChampionTier: pickedFromSubset.tier ?? null,
              subset: [],
              champions: [...args.champions, ...unchosen]
            })
            return
          }

          const pickedFromBench = args.champions.find(
            (champion) => champion.championId === championId
          )
          const previous = args.currentChampionId
          const previousTier = args.currentChampionTier ?? null

          updateArgs({
            currentChampionId: championId,
            currentChampionTier: pickedFromBench?.tier ?? null,
            champions: args.champions.flatMap((champion) => {
              if (champion.championId !== championId) {
                return [champion]
              }

              return previous === null ? [] : [option(previous, 'available', previousTier)]
            })
          })
        }

        return { args, selecting, select }
      },
      template: '<ChampionBench v-bind="args" :selecting="selecting" @select="select" />'
    }
  }
} satisfies Meta<typeof ChampionBench>

export default meta

type Story = StoryObj<typeof meta>

export const FullBench: Story = { name: '完整备战席' }

export const SlowSelection: Story = {
  name: '换英雄 · 慢请求',
  parameters: { selectionDelay: 900 },
  args: {
    currentChampionId: null,
    currentChampionTier: null,
    champions: [],
    subset: personalChoices
  }
}

export const OpeningHand: Story = {
  name: '开局手牌',
  args: {
    currentChampionId: null,
    currentChampionTier: null,
    champions: [],
    subset: personalChoices
  }
}

export const PersonalChoices: Story = {
  name: '手牌与公共备战席',
  args: {
    currentChampionId: null,
    currentChampionTier: null,
    champions: [option(22, 'waiting', 0), option(99, 'waiting', 1), option(117, 'locked', 2)],
    subset: personalChoices
  }
}

export const Overflow: Story = {
  name: '超过十名英雄',
  args: { champions: overflowBench }
}

export const HandMotion: Story = {
  name: '备战席占位与手牌进出场',
  args: {
    champions: overflowBench,
    subset: personalChoices
  },
  decorators: [
    (story, { args }) => {
      const [, updateArgs] = useArgs()

      return {
        components: { NButton, Story: story() },
        setup: () => ({
          args,
          toggleBench: () => updateArgs({ champions: args.champions.length ? [] : overflowBench }),
          toggleHand: () => updateArgs({ subset: args.subset.length ? [] : personalChoices })
        }),
        template: `
          <div class="flex flex-col gap-3">
            <div class="flex gap-2">
              <NButton size="small" secondary @click="toggleBench">
                {{ args.champions.length ? '清空备战席' : '填入英雄' }}
              </NButton>
              <NButton size="small" secondary :aria-expanded="!!args.subset.length" @click="toggleHand">
                {{ args.subset.length ? '收起手牌' : '展开手牌' }}
              </NButton>
            </div>
            <Story />
          </div>
        `
      }
    }
  ]
}

export const PartialBench: Story = {
  name: '少量备战英雄',
  args: { currentChampionId: null, currentChampionTier: null, champions: champions.slice(0, 4) }
}

export const EmptyBench: Story = {
  name: '空备战席',
  args: { champions: [] }
}

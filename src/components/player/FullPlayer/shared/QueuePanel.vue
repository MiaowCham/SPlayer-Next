<script setup lang="ts">
import type { Track } from "@shared/types/player";
import type { SVirtualListExposed } from "@/components/ui/SVirtualList.vue";
import * as player from "@/core/player";
import { useQueuePanel } from "@/composables/useQueuePanel";
import { queueEntries } from "@/stores/queue";
import { useHistoryStore } from "@/stores/history";
import { useSettingsStore } from "@/stores/settings";
import { isAutoMixReady } from "@/services/automix";
import QueueSectionHeader from "./QueueSectionHeader.vue";

/** 混合模式档位，按数组顺序循环切换 */
const MIX_SEQUENCE = ["none", "crossfade", "automix"] as const;
type MixMode = (typeof MIX_SEQUENCE)[number];
/** 历史记录最多展示条数，向上滚动时露出 */
const HISTORY_LIMIT = 8;
/** 分区标题统一高度，吸顶栏与列表行保持一致 */
const SECTION_TITLE_HEIGHT = 76;
/** 各类型条目的固定高度，交给虚拟列表跳过 DOM 测量 */
const ENTRY_HEIGHTS = {
  historyTitle: SECTION_TITLE_HEIGHT,
  queueTitle: SECTION_TITLE_HEIGHT,
  continueTitle: SECTION_TITLE_HEIGHT,
  row: 72,
  empty: 200,
} as const;

/** 面板条目：历史记录、插播队列与继续播放共用同一条滚动轴 */
type PanelEntry =
  | { kind: "historyTitle"; key: string }
  | { kind: "queueTitle"; key: string }
  | { kind: "continueTitle"; key: string }
  | { kind: "row"; key: string; track: Track; queueIndex?: number; section: "history" | "queue" }
  | { kind: "empty"; key: string };

const { t } = useI18n();
const settings = useSettingsStore();
const history = useHistoryStore();
const listRef = shallowRef<SVirtualListExposed | null>(null);
const { statusStore, queueLength, formatArtists, playAt, removeAt, clearConfirmOpen, clearAll } =
  useQueuePanel({ listRef });

/** 当前播放来源名称，缺失时回退为播放列表标题 */
const originName = computed(
  () => statusStore.currentPlaybackContext?.originName || t("playlist.title"),
);

/** 当前混合模式：gapless 与未就绪的 automix 都视为关闭 */
const mixMode = computed<MixMode>(() => {
  if (settings.player.transitionMode === "crossfade") return "crossfade";
  if (
    settings.player.transitionMode === "automix" &&
    settings.player.automixEnabled &&
    isAutoMixReady()
  )
    return "automix";
  return "none";
});

/** 自动过渡曾启用且模型就绪后，播放列表才允许切换 AutoMix */
const mixSequence = computed<MixMode[]>(() =>
  MIX_SEQUENCE.filter(
    (mode) => mode !== "automix" || (settings.player.automixEnabled && isAutoMixReady()),
  ),
);

/** 过渡按钮文案，关闭态只保留图标 */
const mixText = ref<HTMLElement>();
const mixMaskId = useId();
const { width: mixWidth } = useElementSize(mixText);
const mixLabel = computed(() => t(`playlist.mixMode.${mixMode.value}`));

/** 当前曲目唯一键，用于从历史记录里排除正在播放的歌 */
const currentTrackKey = computed(() => {
  const track = statusStore.currentTrack;
  return track ? `${track.source}:${track.id}` : "";
});

/** 历史记录：最近若干条且排除当前曲目 */
const historyEntries = computed(() =>
  history.entries
    .filter((entry) => `${entry.track.source}:${entry.track.id}` !== currentTrackKey.value)
    .slice(0, HISTORY_LIMIT),
);

/** 当前曲目之后的队列项，已在历史记录中出现过的曲目不重复展示 */
const upcoming = computed(() => {
  const from = Math.max(statusStore.playIndex + 1, 0);
  return queueEntries.value
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => index >= from);
});

/** 通过「下一首播放」手动插入的插播曲目 */
const insertedEntries = computed(() => upcoming.value.filter(({ item }) => item.inserted));

/** 来自当前来源、按顺序继续播放的曲目 */
const continueEntries = computed(() => upcoming.value.filter(({ item }) => !item.inserted));

/** 继续播放的来源名称，优先取接下来曲目携带的上下文 */
const continueOriginName = computed(
  () => continueEntries.value[0]?.item.context?.originName || originName.value,
);

/** 历史记录、插播队列与继续播放拼成同一条滚动序列 */
const entries = computed<PanelEntry[]>(() => {
  const list: PanelEntry[] = [];
  if (historyEntries.value.length > 0) {
    list.push({ kind: "historyTitle", key: "history-title" });
    for (const entry of historyEntries.value) {
      list.push({
        kind: "row",
        key: `history-${entry.track.source}:${entry.track.id}`,
        track: entry.track,
        section: "history",
      });
    }
  }
  if (insertedEntries.value.length > 0) {
    list.push({ kind: "queueTitle", key: "queue-title" });
    for (const { item, index } of insertedEntries.value) {
      list.push({
        kind: "row",
        key: `queue-${index}-${item.track.id}`,
        track: item.track,
        queueIndex: index,
        section: "queue",
      });
    }
  }
  list.push({ kind: "continueTitle", key: "continue-title" });
  if (continueEntries.value.length === 0) {
    list.push({ kind: "empty", key: "empty" });
    return list;
  }
  for (const { item, index } of continueEntries.value) {
    list.push({
      kind: "row",
      key: `queue-${index}-${item.track.id}`,
      track: item.track,
      queueIndex: index,
      section: "queue",
    });
  }
  return list;
});

/** 各条目高度，定高数组供虚拟列表跳过 DOM 测量 */
const entryHeights = computed(() => entries.value.map((entry) => ENTRY_HEIGHTS[entry.kind]));

/** 各条目的顶部偏移，由固定高度累加得到，与虚拟列表坐标系一致 */
const entryTops = computed(() => {
  const tops: number[] = [];
  let top = 0;
  for (const entry of entries.value) {
    tops.push(top);
    top += ENTRY_HEIGHTS[entry.kind];
  }
  return tops;
});

/** 判断条目是否为分区标题 */
const isTitleEntry = (entry: PanelEntry): boolean =>
  entry.kind === "historyTitle" || entry.kind === "queueTitle" || entry.kind === "continueTitle";

/** 全部分区标题在条目序列中的索引 */
const titleIndexes = computed(() =>
  entries.value.reduce<number[]>((indexes, entry, index) => {
    if (isTitleEntry(entry)) indexes.push(index);
    return indexes;
  }, []),
);

/** 待播区标题在条目序列中的位置，打开面板时定位到这里 */
const anchorIndex = computed(() =>
  entries.value.findIndex((entry) => entry.kind === "queueTitle" || entry.kind === "continueTitle"),
);

/** 当前滚动位置，驱动吸顶标题计算 */
const scrollTop = ref(entryTops.value[anchorIndex.value] ?? 0);
const historyReady = ref(false);

/** 等待历史记录就绪，使吸顶标题和虚拟列表首次渲染使用同一锚点 */
onMounted(async () => {
  await history.load();
  scrollTop.value = entryTops.value[anchorIndex.value] ?? 0;
  historyReady.value = true;
});

/** 吸顶分区索引：最后一个已经滚到顶部之上的分区标题 */
const pinnedTitleIndex = computed(() => {
  if (!historyReady.value) return anchorIndex.value;
  let pinned = titleIndexes.value[0] ?? -1;
  for (const index of titleIndexes.value) {
    if ((entryTops.value[index] ?? 0) <= scrollTop.value + 1) pinned = index;
  }
  return pinned;
});

/** 吸顶栏展示的分区标题 */
const pinnedEntry = computed<PanelEntry | null>(
  () => entries.value[pinnedTitleIndex.value] ?? null,
);

/**
 * 列表内分区标题是否可见：已滚到顶部时交给吸顶栏渲染，避免重影
 * @param index - 条目索引
 * @returns 是否渲染标题内容
 */
const isTitleVisible = (index: number): boolean =>
  (entryTops.value[index] ?? 0) - scrollTop.value > 0;

/** 分区标题主文案 */
const titleOf = (entry: PanelEntry): string => {
  if (entry.kind === "continueTitle") return t("playlist.continuePlaying");
  if (entry.kind === "queueTitle") return t("playlist.queueTitle");
  return t("playlist.historyTitle");
};

/** 分区标题次要说明：继续播放展示来源 */
const subtitleOf = (entry: PanelEntry): string =>
  entry.kind === "continueTitle" ? t("playlist.from", { name: continueOriginName.value }) : "";

/** 分区标题操作文案：历史记录与队列提供清除 */
const actionLabelOf = (entry: PanelEntry): string =>
  entry.kind === "continueTitle" ? "" : t("playlist.historyClear");

/**
 * 执行分区标题上的操作
 * @param entry - 分区标题条目
 */
const handleTitleAction = (entry: PanelEntry): void => {
  if (entry.kind === "historyTitle") history.clear();
  else if (entry.kind === "queueTitle") void clearInserted();
};

/** 最近一次滚动的方向：向上滚动时切页动画反向播放 */
const scrollDirection = ref<"down" | "up">("down");

/** 同步吸顶标题和滚动方向 */
const handleListScroll = (): void => {
  const next = listRef.value?.getScrollTop() ?? 0;
  scrollDirection.value = next >= scrollTop.value ? "down" : "up";
  scrollTop.value = next;
};

/** 列表是否停在分区标题处：到顶或标题精准吸顶时，下方第一行无需淡出 */
const isSnappedToTitle = computed(
  () =>
    scrollTop.value <= 1 ||
    titleIndexes.value.some(
      (index) => Math.abs((entryTops.value[index] ?? 0) - scrollTop.value) <= 1,
    ),
);

/** 顶部遮罩：到顶或精准吸顶时只保留底部淡出，其余位置淡出吸顶栏下方区域 */
const listMaskImage = computed(() =>
  isSnappedToTitle.value
    ? "linear-gradient(to bottom, black calc(100% - 48px), transparent)"
    : "linear-gradient(to bottom, transparent 0px, transparent 76px, black 184px, black calc(100% - 48px), transparent)",
);

/**
 * 播放列表中的条目：历史记录重新播放，队列条目跳转到对应索引
 * @param entry - 面板条目
 */
const playEntry = (entry: PanelEntry): void => {
  if (entry.kind !== "row") return;
  if (entry.queueIndex === undefined) {
    void player.playNow(entry.track);
    return;
  }
  void playAt(entry.queueIndex);
};

/**
 * 移除队列条目
 * @param entry - 面板条目
 */
const removeEntry = (entry: PanelEntry): void => {
  if (entry.kind === "row" && entry.queueIndex !== undefined) removeAt(entry.queueIndex);
};

/** 清空插播队列：从后往前删除，避免索引前移 */
const clearInserted = async (): Promise<void> => {
  const indexes = insertedEntries.value.map(({ index }) => index).sort((a, b) => b - a);
  for (const index of indexes) await player.removeFromQueue(index);
};

/** 循环切换混合模式，开启过渡时同步打开预加载与歌曲缓存，与设置项行为保持一致 */
const cycleMixMode = async (): Promise<void> => {
  const sequence = mixSequence.value;
  const next = sequence[(sequence.indexOf(mixMode.value) + 1) % sequence.length] ?? "none";
  settings.player.transitionMode = next;
  if (next === "none") return;
  settings.player.preloadNextTrack = true;
  if (!settings.system.cache.songCache.enabled) {
    await settings.setSystem("cache.songCache.enabled", true);
  }
  if (!settings.system.cache.songCache.cacheStreaming) {
    await settings.setSystem("cache.songCache.cacheStreaming", true);
  }
};

/** 滚动到待播区标题，当前曲目由面板头部展示，不在列表内 */
const scrollToUpcoming = (): void => {
  if (anchorIndex.value >= 0) listRef.value?.scrollToIndex(anchorIndex.value);
};
</script>

<template>
  <div class="relative flex flex-col h-full text-cover">
    <!-- 吸顶栏：分区标题与操作按钮固定在顶部，标题被下一个分区向上顶出 -->
    <div
      data-player-blend
      style="opacity: var(--queue-opacity, 1)"
      class="pointer-events-none absolute inset-x-0 top-0 z-10 h-[76px] overflow-hidden"
    >
      <Transition :name="scrollDirection === 'down' ? 'sticky-title' : 'sticky-title-up'">
        <div :key="pinnedEntry?.key" class="absolute inset-x-0 top-0 h-[76px]">
          <QueueSectionHeader
            v-if="pinnedEntry"
            :title="titleOf(pinnedEntry)"
            :subtitle="subtitleOf(pinnedEntry)"
            :action-label="actionLabelOf(pinnedEntry)"
            @action="handleTitleAction(pinnedEntry)"
          />
        </div>
      </Transition>

      <!-- 右上角操作：定位 / 清空 / 过渡档位 -->
      <div
        class="pointer-events-none absolute right-0 top-0 h-[76px] flex items-center gap-3 pr-20"
      >
        <SButton
          type="cover"
          variant="secondary"
          round
          :size="40"
          class="pointer-events-auto"
          :aria-label="t('playlist.locateCurrent')"
          :disabled="queueLength === 0"
          @click="scrollToUpcoming"
        >
          <template #icon><IconLucideLocate /></template>
        </SButton>
        <SButton
          type="cover"
          variant="secondary"
          round
          :size="40"
          class="pointer-events-auto"
          :disabled="queueLength === 0"
          @click="clearConfirmOpen = true"
        >
          <template #icon><IconLucideTrash2 /></template>
        </SButton>
        <!-- 过渡按钮：关闭态只留图标，开启后向左展开文案并点亮 -->
        <SButton
          type="cover"
          variant="secondary"
          round
          :size="40"
          class="pointer-events-auto"
          style="gap: 0"
          :class="mixMode === 'none' ? '' : 'relative overflow-hidden !bg-transparent'"
          :aria-pressed="mixMode !== 'none'"
          :aria-label="mixLabel"
          @click="cycleMixMode"
        >
          <template #icon><IconLucideBlend :class="{ invisible: mixMode !== 'none' }" /></template>
          <!-- 保留原有内容测宽，在同尺寸的圆角底色上挖出图标和文字 -->
          <svg
            v-if="mixMode !== 'none'"
            aria-hidden="true"
            class="pointer-events-none absolute inset-0 size-full text-cover"
          >
            <defs>
              <mask :id="mixMaskId" mask-type="luminance">
                <rect width="100%" height="100%" fill="white" />
                <IconLucideBlend x="14" y="10" width="20" height="20" color="black" />
                <text x="40" y="50%" dominant-baseline="central" fill="black">{{ mixLabel }}</text>
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="currentColor" :mask="`url(#${mixMaskId})`" />
          </svg>
          <span
            class="invisible overflow-hidden transition-[width] duration-300 ease-out"
            :style="{
              width: mixMode === 'none' ? '0px' : mixWidth + 6 + 'px',
            }"
          >
            <span ref="mixText" class="block w-max whitespace-nowrap pl-1.5">{{ mixLabel }}</span>
          </span>
        </SButton>
      </div>
    </div>

    <!-- 历史记录、插播队列与继续播放共用一条滚动轴，顶部内容随吸顶栏淡出 -->
    <div
      class="flex-1 min-h-0"
      :style="{
        opacity: 'var(--queue-opacity, 1)',
        maskImage: listMaskImage,
        WebkitMaskImage: listMaskImage,
      }"
    >
      <SVirtualList
        v-if="historyReady"
        ref="listRef"
        :items="entries"
        :item-height="72"
        :exact-item-heights="entryHeights"
        :default-scroll-index="Math.max(anchorIndex, 0)"
        :padding-bottom="24"
        cover
        height="100%"
        :get-item-key="(entry: PanelEntry) => entry.key"
        @scroll="handleListScroll"
      >
        <template #default="{ item, index }: { item: PanelEntry; index: number }">
          <!-- 分区标题：滚到顶部后由吸顶栏接管 -->
          <QueueSectionHeader
            v-if="isTitleEntry(item)"
            v-show="isTitleVisible(index)"
            :title="titleOf(item)"
            :subtitle="subtitleOf(item)"
            :action-label="actionLabelOf(item)"
            @action="handleTitleAction(item)"
          />

          <!-- 曲目行：历史记录带半透明黑色背景，队列保持透明 -->
          <div
            v-else-if="item.kind === 'row'"
            :class="item.section === 'history' ? 'bg-black/20' : ''"
          >
            <div
              class="group h-[72px] flex items-center gap-3 pl-[18px] pr-20 cursor-pointer transition-colors duration-150 hover:bg-cover/8 active:bg-cover/12"
              @click="playEntry(item)"
            >
              <SImg :src="item.track.cover" class="size-12 rounded-lg shrink-0" />
              <div class="flex-1 min-w-0">
                <div class="text-base font-medium truncate leading-snug">
                  {{ item.track.title }}
                </div>
                <div class="text-sm truncate leading-snug mt-0.5 text-cover/55">
                  {{ formatArtists(item.track.artists) }}
                </div>
              </div>
              <SButton
                v-if="item.queueIndex !== undefined"
                type="cover"
                variant="ghost"
                circle
                size="tiny"
                class="opacity-0 group-hover:opacity-100"
                @click.stop="removeEntry(item)"
              >
                <template #icon><IconLucideX /></template>
              </SButton>
            </div>
          </div>

          <div v-else class="h-[200px] flex items-center justify-center text-cover/35">
            <div class="text-center">
              <IconLucideListMusic class="size-10 mx-auto mb-2 opacity-40" />
              <div class="text-sm">{{ t("playlist.empty") }}</div>
            </div>
          </div>
        </template>
      </SVirtualList>
    </div>

    <!-- 清空确认 -->
    <SDialog v-model:open="clearConfirmOpen" :title="t('playlist.clearConfirmTitle')">
      {{ t("playlist.clearConfirmContent") }}
      <template #footer="{ close }">
        <SButton variant="secondary" @click="close">
          {{ t("common.cancel") }}
        </SButton>
        <SButton type="error" variant="secondary" @click="clearAll">
          {{ t("common.confirm") }}
        </SButton>
      </template>
    </SDialog>
  </div>
</template>
<style scoped>
.sticky-title-enter-active,
.sticky-title-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.sticky-title-enter-from {
  opacity: 0;
  transform: translateY(14px);
}

.sticky-title-leave-to {
  opacity: 0;
  transform: translateY(-14px);
}

.sticky-title-up-enter-active,
.sticky-title-up-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.sticky-title-up-enter-from {
  opacity: 0;
  transform: translateY(-14px);
}

.sticky-title-up-leave-to {
  opacity: 0;
  transform: translateY(14px);
}
</style>

<script setup lang="ts">
import type { Track } from "@shared/types/player";
import type { SVirtualListExposed } from "@/components/ui/SVirtualList.vue";
import { useQueuePanel } from "@/composables/useQueuePanel";
import { useDragSort } from "@/composables/useDragSort";
import { queueEntries } from "@/stores/queue";
import { useHistoryStore } from "@/stores/history";
import QueueSectionHeader from "@/components/player/FullPlayer/shared/QueueSectionHeader.vue";
import * as player from "@/core/player";

const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const listRef = shallowRef<SVirtualListExposed | null>(null);
const { statusStore, queueLength, formatArtists, playAt, removeAt, clearConfirmOpen, clearAll } =
  useQueuePanel({ listRef });
const history = useHistoryStore();

/** 历史记录最多展示条数，向上滚动时露出 */
const HISTORY_LIMIT = 5;
/** 分区标题高度，与吸顶栏保持一致 */
const SECTION_TITLE_HEIGHT = 56;
/** 各类型条目的固定高度，交给虚拟列表跳过 DOM 测量 */
const ENTRY_HEIGHTS = {
  historyTitle: SECTION_TITLE_HEIGHT,
  queueTitle: SECTION_TITLE_HEIGHT,
  continueTitle: SECTION_TITLE_HEIGHT,
  row: 56,
  empty: 120,
} as const;

/** 面板条目：历史记录、插播队列与继续播放共用同一条滚动轴 */
type PanelEntry =
  | { kind: "historyTitle"; key: string }
  | { kind: "queueTitle"; key: string }
  | { kind: "continueTitle"; key: string }
  | { kind: "row"; key: string; track: Track; queueIndex?: number; section: "history" | "queue" };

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

/** 当前曲目之后的队列项 */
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

/** 继续播放的来源名称 */
const continueOriginName = computed(
  () =>
    continueEntries.value[0]?.item.context?.originName ||
    statusStore.currentPlaybackContext?.originName ||
    t("playlist.title"),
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

/** 各条目的顶部偏移，由固定高度累加得到 */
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
const scrollTop = ref(0);

/** 吸顶分区索引：最后一个已经滚到顶部之上的分区标题 */
const pinnedTitleIndex = computed(() => {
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
 * 列表内分区标题是否可见：已滚到顶部时交给吸顶栏渲染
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

/** 记录列表滚动位置 */
/** 最近一次滚动的方向：向上滚动时切页动画反向播放 */
const scrollDirection = ref<"down" | "up">("down");

const handleListScroll = (): void => {
  const next = listRef.value?.getScrollTop() ?? 0;
  scrollDirection.value = next >= scrollTop.value ? "down" : "up";
  scrollTop.value = next;
};

/** 待播区标题的顶部偏移 */
const anchorTop = computed(() => entryTops.value[anchorIndex.value] ?? 0);

/** 滚动到待播区标题 */
const scrollToUpcoming = (): void => {
  if (anchorIndex.value >= 0) listRef.value?.scrollToIndex(anchorIndex.value);
};

/** 打开时锚点定位：内容高度动画未结束时首次滚动会被钳制，下滑不足时补一次 */
const correctAnchorScroll = (): void => {
  if (anchorIndex.value <= 0) return;
  const current = listRef.value?.getScrollTop() ?? 0;
  if (current < anchorTop.value - 1) scrollToUpcoming();
};

/**
 * 播放条目：历史记录直接播放，队列条目跳到对应索引
 * @param entry - 面板条目
 */
const playEntry = (entry: PanelEntry): void => {
  if (entry.kind !== "row") return;
  if (entry.queueIndex === undefined) void player.playNow(entry.track);
  else void playAt(entry.queueIndex);
  emit("close");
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

/**
 * 执行分区标题上的操作
 * @param entry - 分区标题条目
 */
const handleTitleAction = (entry: PanelEntry): void => {
  if (entry.kind === "historyTitle") history.clear();
  else if (entry.kind === "queueTitle") void clearInserted();
};

const {
  isDragging,
  draggedIndex,
  dropIndicator,
  dragLabelData,
  dragLabelPosition,
  handlePointerDown,
} = useDragSort({
  virtualListRef: listRef,
  itemCount: computed(() => entries.value.length),
  onReorder: (from, to) => {
    const source = entries.value[from];
    const target = entries.value[to];
    if (source?.kind !== "row" || source.queueIndex === undefined) return;
    if (target?.kind !== "row" || target.queueIndex === undefined) return;
    player.moveInQueue(source.queueIndex, target.queueIndex);
  },
  triggerMode: "longpress",
});

/** 清空后关闭弹层 */
const onClear = (): void => {
  clearAll();
  emit("close");
};

/** 打开弹层时先露出待播区，历史记录留在上方等待向上滚动 */
onMounted(async () => {
  await history.load();
  await nextTick();
  scrollToUpcoming();
  requestAnimationFrame(correctAnchorScroll);
  window.setTimeout(correctAnchorScroll, 340);
});
</script>

<template>
  <div class="relative h-full">
    <!-- 顶栏：分区标题 + 操作按钮，实色底遮挡其下滚动的曲目 -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 z-20 h-14 overflow-hidden bg-surface-bright"
    >
      <Transition :name="scrollDirection === 'down' ? 'sticky-title' : 'sticky-title-up'">
        <div :key="pinnedTitleIndex" class="absolute inset-x-0 top-0">
          <QueueSectionHeader
            v-if="pinnedEntry"
            size="compact"
            :title="titleOf(pinnedEntry)"
            :subtitle="subtitleOf(pinnedEntry)"
            :action-label="actionLabelOf(pinnedEntry)"
            @action="handleTitleAction(pinnedEntry)"
          />
        </div>
      </Transition>
      <div
        class="pointer-events-auto absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5"
      >
        <SButton
          variant="ghost"
          circle
          size="small"
          :disabled="queueLength === 0"
          @click="scrollToUpcoming"
        >
          <template #icon><IconLucideLocate /></template>
        </SButton>
        <SButton
          variant="ghost"
          circle
          size="small"
          :disabled="queueLength === 0"
          @click="clearConfirmOpen = true"
        >
          <template #icon><IconLucideTrash2 /></template>
        </SButton>
        <SButton variant="ghost" circle size="small" @click="emit('close')">
          <template #icon><IconLucideX /></template>
        </SButton>
      </div>
    </div>

    <!-- 列表：历史记录、插播队列与继续播放共用一条滚动轴 -->
    <div
      v-if="queueLength > 0"
      class="h-full"
      :class="{ 'cursor-grabbing select-none': isDragging }"
    >
      <SVirtualList
        ref="listRef"
        :items="entries"
        :item-height="56"
        :exact-item-heights="entryHeights"
        :default-scroll-index="Math.max(anchorIndex, 0)"
        height="100%"
        :padding-bottom="16"
        :get-item-key="(entry: PanelEntry) => entry.key"
        @scroll="handleListScroll"
      >
        <template #default="{ item, index }: { item: PanelEntry; index: number }">
          <!-- 分区标题：滚到顶部后由吸顶栏接管 -->
          <QueueSectionHeader
            v-if="isTitleEntry(item)"
            v-show="isTitleVisible(index)"
            size="compact"
            :title="titleOf(item)"
            :subtitle="subtitleOf(item)"
            :action-label="actionLabelOf(item)"
            @action="handleTitleAction(item)"
          />

          <div v-else-if="item.kind === 'row'" class="relative px-2 py-0.5">
            <div
              v-if="isDragging && dropIndicator.index === index"
              :class="[
                'absolute left-3 right-3 h-0.5 rounded-full z-10 pointer-events-none bg-primary',
                dropIndicator.position === 'top' ? 'top-0' : 'bottom-0',
              ]"
            />
            <div
              class="group flex items-center gap-2.5 px-2 h-13 rounded-md cursor-pointer transition-[background-color,opacity] duration-150"
              :class="[
                item.queueIndex !== undefined && item.queueIndex === statusStore.playIndex
                  ? 'bg-primary/15 text-primary'
                  : 'hover:bg-on-surface/8 active:bg-on-surface/14',
                isDragging && draggedIndex === index ? 'opacity-30' : 'opacity-100',
              ]"
              @click="playEntry(item)"
              @mousedown="
                item.queueIndex !== undefined && handlePointerDown($event, index, item.track.title)
              "
              @touchstart.passive="
                item.queueIndex !== undefined && handlePointerDown($event, index, item.track.title)
              "
            >
              <SImg :src="item.track.cover" class="size-9 rounded shrink-0" />
              <div class="flex-1 min-w-0">
                <div class="text-xs truncate font-medium leading-tight">
                  {{ item.track.title }}
                </div>
                <div
                  class="text-[11px] truncate leading-tight mt-0.5"
                  :class="
                    item.queueIndex !== undefined && item.queueIndex === statusStore.playIndex
                      ? 'text-primary/70'
                      : 'text-on-surface-variant'
                  "
                >
                  {{ formatArtists(item.track.artists) }}
                </div>
              </div>
              <SButton
                v-if="item.queueIndex !== undefined"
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
        </template>
      </SVirtualList>
    </div>
    <!-- 空 -->
    <div v-else class="flex h-full items-center justify-center text-on-surface-variant/50">
      <div class="text-center">
        <IconLucideListMusic class="size-8 mx-auto mb-1.5 opacity-40" />
        <div class="text-xs">{{ t("playlist.empty") }}</div>
      </div>
    </div>

    <!-- 清空确认 -->
    <SDialog v-model:open="clearConfirmOpen" :title="t('playlist.clearConfirmTitle')">
      {{ t("playlist.clearConfirmContent") }}
      <template #footer="{ close }">
        <SButton variant="secondary" @click="close">
          {{ t("common.cancel") }}
        </SButton>
        <SButton type="error" variant="secondary" @click="onClear">
          {{ t("common.confirm") }}
        </SButton>
      </template>
    </SDialog>

    <!-- 拖拽标签 -->
    <Teleport to="body">
      <Transition
        enter-active-class="transition-opacity duration-150"
        enter-from-class="opacity-0"
        leave-active-class="transition-opacity duration-200"
        leave-to-class="opacity-0"
      >
        <div
          v-if="isDragging && dragLabelData"
          class="fixed z-9999 pointer-events-none max-w-60 truncate px-4 py-2 rounded-full text-sm font-medium shadow-lg bg-surface-bright text-on-surface"
          :style="{
            top: `${dragLabelPosition.top + 12}px`,
            left: `${dragLabelPosition.left + 12}px`,
          }"
        >
          {{ dragLabelData.name }}
        </div>
      </Transition>
    </Teleport>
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
  transform: translateY(10px);
}

.sticky-title-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

.sticky-title-up-enter-active,
.sticky-title-up-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.sticky-title-up-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}

.sticky-title-up-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>

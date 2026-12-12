<script setup lang="ts">
import type { LyricMatchCandidate, LyricSearchSong, LyricSearchSource } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import { lyricMatchQuality } from "@shared/utils/lyricSource";
import { lyricVersionOffsetKey } from "@shared/utils/lyricVersion";
import { searchLyricVersions } from "@/services/lyric/sourceSearch";
import { toast } from "@/composables/useToast";
import { formatTime } from "@/utils/time";
import { useSettingsStore } from "@/stores/settings";

interface SourceTab {
  key: string;
  source: LyricSearchSource;
  label: string;
}

interface TabResultState {
  items: LyricSearchSong[];
  loading: boolean;
  offset: number;
  total: number | null;
  hasMore: boolean;
}

const props = defineProps<{
  open: boolean;
  track: Track;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [track: Track, candidate: LyricMatchCandidate];
}>();

const { t } = useI18n();
const settings = useSettingsStore();

const keyword = ref(
  [props.track.title, props.track.artists.map((artist) => artist.name).join(" ")].join(" ").trim(),
);
const activeTabKey = ref("netease");
const selectedSong = shallowRef<LyricSearchSong | null>(null);
const selectedSourceKey = ref("");
const candidate = shallowRef<LyricMatchCandidate | null>(null);
const lyricLoading = ref(false);
const saving = ref(false);
const sourceFileOpen = ref(false);
const tabStates = ref<Record<string, TabResultState>>({});
let searchToken = 0;
let lyricToken = 0;

/** 启用的全部可搜索歌词来源 */
const sources = computed<SourceTab[]>(() => [
  {
    key: "netease",
    source: { origin: "netease", platform: "netease" },
    label: t("lyricManager.matchSource.netease"),
  },
  {
    key: "qqmusic",
    source: { origin: "qqmusic", platform: "qqmusic" },
    label: t("lyricManager.matchSource.qqmusic"),
  },
  {
    key: "kugou",
    source: { origin: "kugou", platform: "kugou" },
    label: t("lyricManager.matchSource.kugou"),
  },
  {
    key: "amll",
    source: { origin: "amll", platform: "netease" },
    label: t("lyricManager.matchSource.amll"),
  },
  ...(settings.system.lyric.enableAppleMusicTTMLLyric
    ? [
        {
          key: "appleMusic",
          source: { origin: "appleMusic" as const },
          label: t("lyricManager.matchSource.appleMusic"),
        },
      ]
    : []),
  ...(settings.system.localLyric.enableLocalLyricOverride
    ? [
        {
          key: "localTtml",
          source: { origin: "localTtml" as const },
          label: t("lyricManager.matchSource.localTtml"),
        },
      ]
    : []),
]);

const activeTab = computed(
  () => sources.value.find((item) => item.key === activeTabKey.value) ?? sources.value[0],
);

const activeState = computed<TabResultState>(
  () =>
    tabStates.value[activeTab.value.key] ?? {
      items: [],
      loading: false,
      offset: 0,
      total: null,
      hasMore: false,
    },
);

const anySearching = computed(() => Object.values(tabStates.value).some((state) => state.loading));

/** 归一化名称用于匹配原因判定 */
const normalizeName = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, "");

const resultRows = computed(() => {
  const trackTitle = normalizeName(props.track.title);
  const trackArtists = new Set(
    props.track.artists.map((artist) => normalizeName(artist.name)).filter(Boolean),
  );
  return activeState.value.items.map((song, index) => {
    const quality = lyricMatchQuality(props.track, song);
    const difference = Math.round((song.duration - props.track.duration) / 1000) * 1000;
    const titleMatched = !!trackTitle && normalizeName(song.title) === trackTitle;
    const artistMatched =
      trackArtists.size > 0 && song.artists.some((name) => trackArtists.has(normalizeName(name)));
    const durationClose =
      song.duration > 0 &&
      props.track.duration > 0 &&
      Math.abs(song.duration - props.track.duration) <= 3000;
    const isBest = index === 0 && (quality === "perfect" || quality === "high");
    return {
      song,
      quality,
      isBest,
      titleMatched,
      artistMatched,
      durationClose,
      delta:
        song.duration && props.track.duration && difference
          ? `${difference > 0 ? "+" : "−"}${formatTime(Math.abs(difference))}`
          : "",
    };
  });
});

const previewSourceLabel = computed(
  () =>
    sources.value.find((item) => item.key === selectedSourceKey.value)?.label ??
    activeTab.value.label,
);

/**
 * 加载某条搜索结果的完整歌词供右侧预览
 * @param tab - 所属来源标签页
 * @param song - 选中的候选曲目
 */
const choose = async (tab: SourceTab, song: LyricSearchSong): Promise<void> => {
  const token = ++lyricToken;
  selectedSong.value = song;
  selectedSourceKey.value = tab.key;
  candidate.value = null;
  lyricLoading.value = true;
  try {
    const result = await window.api.lyrics.loadSourceVersion(toRaw(tab.source), toRaw(song));
    if (token !== lyricToken) return;
    candidate.value = result;
    if (!result) toast.warning(t("lyricManager.versionHasNoLyrics"));
  } catch {
    if (token === lyricToken) toast.error(t("lyricManager.refetchFailed"));
  } finally {
    if (token === lyricToken) lyricLoading.value = false;
  }
};

/**
 * 搜索单个来源标签页指定偏移的结果
 * @param tab - 来源标签页
 * @param nextOffset - 分页起点
 * @param token - 并发搜索竞态令牌
 */
const searchOneTab = async (tab: SourceTab, nextOffset: number, token: number): Promise<void> => {
  const query = keyword.value.trim();
  if (!query) return;
  tabStates.value = {
    ...tabStates.value,
    [tab.key]: {
      ...(tabStates.value[tab.key] ?? {
        items: [],
        total: null,
        hasMore: false,
        offset: 0,
      }),
      loading: true,
    },
  };
  try {
    const page = await searchLyricVersions(tab.source, query, nextOffset);
    if (token !== searchToken) return;
    tabStates.value = {
      ...tabStates.value,
      [tab.key]: {
        items: page.items,
        loading: false,
        offset: nextOffset,
        hasMore: page.hasMore,
        total: page.total ?? null,
      },
    };
    if (tab.key === activeTab.value.key && !selectedSong.value && page.items[0]) {
      void choose(tab, page.items[0]);
    }
  } catch {
    if (token !== searchToken) return;
    tabStates.value = {
      ...tabStates.value,
      [tab.key]: {
        items: [],
        loading: false,
        offset: nextOffset,
        hasMore: false,
        total: 0,
      },
    };
  }
};

/** 并发检索全部已启用歌词来源 */
const searchAll = async (): Promise<void> => {
  if (!keyword.value.trim()) return;
  const token = ++searchToken;
  lyricToken++;
  selectedSong.value = null;
  selectedSourceKey.value = "";
  candidate.value = null;
  lyricLoading.value = false;
  await Promise.allSettled(sources.value.map((tab) => searchOneTab(tab, 0, token)));
};

/**
 * 切换来源标签页，若该标签尚无选定曲目则自动预览第一条
 * @param tab - 目标来源标签页
 */
const selectTab = (tab: SourceTab): void => {
  activeTabKey.value = tab.key;
  const first = tabStates.value[tab.key]?.items[0];
  if (first && selectedSourceKey.value !== tab.key) {
    void choose(tab, first);
  }
};

/** 保存当前预览版本到托管歌词库并立即应用 */
const save = async (): Promise<void> => {
  if (!candidate.value || saving.value) return;
  const token = lyricToken;
  const track = toRaw(props.track);
  const picked = toRaw(candidate.value);
  saving.value = true;
  try {
    const saved = await window.api.lyrics.saveSourceVersion(track, picked);
    if (token !== lyricToken) return;
    const spacing = settings.lyric.lyricVersionSpacing[lyricVersionOffsetKey(track, picked.id)];
    if (spacing) {
      settings.lyric.lyricVersionSpacing[lyricVersionOffsetKey(track, saved.id)] = spacing;
    }
    emit("saved", track, saved);
    emit("update:open", false);
  } catch {
    toast.error(t("lyricManager.optimizeSaveFailed"));
  } finally {
    saving.value = false;
  }
};

onMounted(() => {
  void searchAll();
});

onBeforeUnmount(() => {
  searchToken++;
  lyricToken++;
});
</script>

<template>
  <SDialog
    :open="open"
    :title="t('lyricManager.multiSourceSearchTitle')"
    variant="settings"
    width="min(1200px,94vw)"
    height="min(820px,90vh)"
    :content-style="{
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      padding: '16px',
    }"
    @update:open="emit('update:open', $event)"
  >
    <div class="mb-3 shrink-0">
      <p class="m-0 text-xs text-on-surface-variant/65">
        {{ track.title }} · {{ track.artists.map((artist) => artist.name).join(" / ") }}
      </p>
      <div class="mt-2.5 flex gap-2">
        <SInput
          v-model="keyword"
          class="flex-1"
          clearable
          :placeholder="t('lyricManager.sourceSearchPlaceholder')"
          @keydown.enter="searchAll"
        />
        <SButton type="primary" :loading="anySearching" @click="searchAll">
          {{ t("common.search") }}
        </SButton>
      </div>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <button
          v-for="tab in sources"
          :key="tab.key"
          type="button"
          class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-solid px-3 py-1.5 text-xs font-medium transition-colors"
          :class="
            activeTab.key === tab.key
              ? 'border-primary/45 bg-primary/14 text-primary'
              : 'border-outline-variant/20 bg-surface-panel text-on-surface-variant hover:bg-on-surface/5'
          "
          @click="selectTab(tab)"
        >
          <span>{{ tab.label }}</span>
          <span
            v-if="tabStates[tab.key]?.loading"
            class="size-2.5 animate-spin rounded-full border border-solid border-current border-t-transparent"
          />
          <span v-else-if="tabStates[tab.key]" class="opacity-65 tabular-nums">
            {{ tabStates[tab.key].total ?? tabStates[tab.key].items.length }}
          </span>
        </button>
      </div>
    </div>

    <div
      class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[220px_minmax(350px,1fr)] gap-3 overflow-y-auto md:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.4fr)] md:grid-rows-1 md:overflow-y-visible"
    >
      <div class="flex min-h-0 flex-col gap-2">
        <SVirtualList
          class="min-h-0 flex-1 pr-1 [scrollbar-gutter:stable]"
          :items="resultRows"
          :item-height="86"
          :get-item-key="({ song }) => song.id"
        >
          <template #default="{ item }">
            <SCard
              size="small"
              variant="settings"
              radius="md"
              flush
              :selected="selectedSong?.id === item.song.id && selectedSourceKey === activeTab.key"
              class="mb-1 hover:border-primary/50"
            >
              <button
                type="button"
                class="flex min-h-[80px] w-full cursor-pointer flex-col items-start justify-center gap-0.5 rounded-md border-0 bg-transparent px-3 py-2 text-left focus-visible:outline-primary"
                :aria-pressed="
                  selectedSong?.id === item.song.id && selectedSourceKey === activeTab.key
                "
                :disabled="saving"
                @click="choose(activeTab, item.song)"
              >
                <span class="flex w-full min-w-0 items-center gap-1.5">
                  <span class="truncate text-sm font-semibold text-on-surface">
                    {{ item.song.title }}
                  </span>
                </span>
                <span class="w-full truncate text-xs text-on-surface-variant">
                  {{ item.song.artists.join(" / ") }}
                  <template v-if="item.song.album">· {{ item.song.album }}</template>
                </span>
                <span
                  class="mt-0.5 flex w-full flex-wrap items-center gap-1 text-xs tabular-nums text-on-surface-variant/70"
                >
                  <template v-if="item.song.duration">
                    <span>
                      {{ formatTime(item.song.duration) }}
                      <template v-if="item.delta">({{ item.delta }})</template>
                    </span>
                  </template>
                  <STag v-if="item.isBest" size="tiny" type="success">
                    {{ t("lyricManager.matchReason.bestMatch") }}
                  </STag>
                  <STag v-if="item.titleMatched" size="tiny">
                    {{ t("lyricManager.matchReason.titleMatch") }}
                  </STag>
                  <STag v-if="item.artistMatched" size="tiny">
                    {{ t("lyricManager.matchReason.artistMatch") }}
                  </STag>
                  <STag v-if="item.durationClose" size="tiny">
                    {{ t("lyricManager.matchReason.durationClose") }}
                  </STag>
                </span>
              </button>
            </SCard>
          </template>
          <template #empty>
            <div class="p-6 text-center text-on-surface-variant/60">
              {{ t(activeState.loading ? "lyricManager.matching" : "lyricManager.noMatchResults") }}
            </div>
          </template>
        </SVirtualList>
        <div
          class="flex shrink-0 items-center justify-between gap-2 text-xs text-on-surface-variant/65"
        >
          <span>
            {{
              t("lyricManager.searchResultCount", {
                count: activeState.total ?? activeState.items.length,
              })
            }}
          </span>
          <div class="flex gap-1">
            <SButton
              variant="ghost"
              size="tiny"
              circle
              :disabled="activeState.offset === 0 || activeState.loading"
              @click="searchOneTab(activeTab, Math.max(0, activeState.offset - 50), searchToken)"
            >
              <template #icon><IconLucideChevronLeft /></template>
            </SButton>
            <SButton
              variant="ghost"
              size="tiny"
              circle
              :disabled="!activeState.hasMore || activeState.loading"
              @click="searchOneTab(activeTab, activeState.offset + 50, searchToken)"
            >
              <template #icon><IconLucideChevronRight /></template>
            </SButton>
          </div>
        </div>
      </div>

      <LyricCandidateDetails
        v-if="candidate"
        :candidate="candidate"
        :track="track"
        :source-label="previewSourceLabel"
        :in-use="false"
        :selected="false"
        :loading="false"
        :can-delete="false"
        :source-url="null"
        :search-preview="true"
        @edit="sourceFileOpen = true"
      />
      <div
        v-else
        class="flex min-h-60 items-center justify-center rounded-xl border border-solid border-outline-variant/20 text-on-surface-variant/60"
      >
        {{ t(lyricLoading ? "lyricManager.matching" : "lyricManager.chooseVersion") }}
      </div>
    </div>

    <template #footer>
      <SButton variant="secondary" @click="emit('update:open', false)">
        {{ t("common.close") }}
      </SButton>
      <SButton
        type="primary"
        :disabled="!candidate || lyricLoading || activeState.loading"
        :loading="saving"
        @click="save"
      >
        {{ t("lyricManager.saveSelectedVersion") }}
      </SButton>
    </template>
  </SDialog>

  <SDialog
    v-model:open="sourceFileOpen"
    :title="t('lyricManager.optimize')"
    width="min(760px,90vw)"
  >
    <SInput
      type="textarea"
      :model-value="candidate?.content ?? ''"
      readonly
      :rows="18"
      class="font-mono"
    />
    <template #footer>
      <SButton variant="secondary" @click="sourceFileOpen = false">{{ t("common.close") }}</SButton>
    </template>
  </SDialog>
</template>

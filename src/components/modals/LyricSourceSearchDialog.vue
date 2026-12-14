<script setup lang="ts">
import type { LyricMatchCandidate, LyricSearchSong, LyricSearchSource } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import { lyricMatchQuality, parseLyricSourceId } from "@shared/utils/lyricSource";
import { lyricVersionOffsetKey } from "@shared/utils/lyricVersion";
import { searchLyricVersions } from "@/services/lyric/sourceSearch";
import { toast } from "@/composables/useToast";
import { formatTime } from "@/utils/time";
import { useSettingsStore } from "@/stores/settings";

const props = defineProps<{
  open: boolean;
  source: LyricSearchSource;
  track: Track;
  mode: "auto" | "search" | "id";
}>();
const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [track: Track, candidate: LyricMatchCandidate];
}>();
const { t } = useI18n();
const settings = useSettingsStore();
const sourceFileOpen = ref(false);
const keyword = ref(
  [props.track.title, props.track.artists.map((artist) => artist.name).join(" ")].join(" ").trim(),
);
const identifier = ref("");
const items = shallowRef<LyricSearchSong[]>([]);
const selected = shallowRef<LyricSearchSong | null>(null);
const candidate = shallowRef<LyricMatchCandidate | null>(null);
const loading = ref(false);
const lyricLoading = ref(false);
const saving = ref(false);
const offset = ref(0);
const total = ref<number | null>(null);
const hasMore = ref(false);
let searchToken = 0;
let lyricToken = 0;
const sourceLabel = computed(
  () =>
    t(`lyricManager.matchSource.${props.source.origin}`) +
    (props.source.origin === "amll" && props.source.platform
      ? ` · ${t("lyricManager.matchSource." + props.source.platform)}`
      : ""),
);
const resultRows = computed(() =>
  items.value.map((song) => {
    const difference = Math.round((song.duration - props.track.duration) / 1000) * 1000;
    return {
      song,
      quality: lyricMatchQuality(props.track, song),
      delta:
        song.duration && props.track.duration && difference
          ? `${difference > 0 ? "+" : "−"}${formatTime(Math.abs(difference))}`
          : "",
    };
  }),
);

/**
 * 按所选曲目加载单个来源的歌词，旧请求不得覆盖后选版本
 * @param song - 来源曲目元数据或精确 ID
 */
const choose = async (song: LyricSearchSong | string): Promise<void> => {
  const token = ++lyricToken;
  selected.value = typeof song === "string" ? null : song;
  candidate.value = null;
  lyricLoading.value = true;
  try {
    const result = await window.api.lyrics.loadSourceVersion(toRaw(props.source), song);
    if (token !== lyricToken) return;
    candidate.value = result;
    if (!result) toast.warning(t("lyricManager.versionHasNoLyrics"));
  } catch {
    if (token === lyricToken) toast.error(t("lyricManager.refetchFailed"));
  } finally {
    if (token === lyricToken) lyricLoading.value = false;
  }
};

/** 保存并请求父面板仅替换当前来源的版本 */
const save = async (): Promise<void> => {
  if (!candidate.value || saving.value) return;
  const token = lyricToken;
  const track = toRaw(props.track);
  const selected = toRaw(candidate.value);
  saving.value = true;
  try {
    const saved = await window.api.lyrics.saveSourceVersion(track, selected);
    if (token !== lyricToken) return;
    const spacing = settings.lyric.lyricVersionSpacing[lyricVersionOffsetKey(track, selected.id)];
    if (spacing)
      settings.lyric.lyricVersionSpacing[lyricVersionOffsetKey(track, saved.id)] = spacing;
    emit("saved", track, saved);
    if (props.mode !== "auto") emit("update:open", false);
  } catch {
    toast.error(t("lyricManager.optimizeSaveFailed"));
  } finally {
    saving.value = false;
  }
};

/**
 * 搜索当前来源的指定页面，保留所有模糊命中供用户判断
 * @param nextOffset - 分页起点
 * @param automatic - 是否自动选取可靠的最佳版本
 */
const search = async (nextOffset = 0, automatic = false): Promise<void> => {
  if (!keyword.value.trim()) return;
  const token = ++searchToken;
  lyricToken++;
  candidate.value = null;
  selected.value = null;
  lyricLoading.value = false;
  loading.value = true;
  try {
    const page = await searchLyricVersions(props.source, keyword.value.trim(), nextOffset);
    if (token !== searchToken) return;
    items.value = page.items;
    offset.value = nextOffset;
    hasMore.value = page.hasMore;
    total.value = page.total ?? null;
    if (automatic) {
      const best =
        page.items.find((song) => lyricMatchQuality(props.track, song) === "perfect") ??
        page.items.find((song) => lyricMatchQuality(props.track, song) === "high");
      if (!best) {
        toast.info(t("lyricManager.noReliableVersion"));
        return;
      }
      await choose(best);
      if (token === searchToken && candidate.value) await save();
    } else if (page.items[0]) await choose(page.items[0]);
  } catch {
    if (token === searchToken) toast.error(t("lyricManager.refreshFailed"));
  } finally {
    if (token === searchToken) loading.value = false;
  }
};

/** 仅解析当前来源的官方链接或 ID，并在保存前先展示歌词 */
const parseIdentifier = async (): Promise<void> => {
  const id = parseLyricSourceId(props.source, identifier.value);
  if (!id) {
    toast.warning(t("lyricManager.invalidSourceId"));
    return;
  }
  await choose(id);
};

onMounted(() => {
  if (props.mode === "auto") {
    void search(0, true).finally(() => emit("update:open", false));
  } else if (props.mode === "search") void search();
});
onBeforeUnmount(() => {
  searchToken++;
  lyricToken++;
});
</script>

<template>
  <SDialog
    v-if="mode !== 'auto'"
    :open="open"
    :title="t(mode === 'id' ? 'lyricManager.importVersionId' : 'lyricManager.chooseOnlineVersion')"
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
    <div class="mb-4 shrink-0">
      <h3 class="m-0 text-xl font-semibold">{{ sourceLabel }}</h3>
      <p class="mt-1 text-xs text-on-surface-variant/65">
        {{ track.title }} · {{ track.artists.map((artist) => artist.name).join(" / ") }}
      </p>
      <div v-if="mode === 'id'" class="mt-3 flex gap-2">
        <SInput
          v-model="identifier"
          class="flex-1"
          :placeholder="t('lyricManager.sourceIdPlaceholder')"
          @keydown.enter="parseIdentifier"
        />
        <SButton variant="secondary" :loading="lyricLoading" @click="parseIdentifier">
          {{ t("lyricManager.parseVersion") }}
        </SButton>
      </div>
      <div v-else class="mt-3 flex gap-2">
        <SInput
          v-model="keyword"
          class="flex-1"
          clearable
          :placeholder="t('lyricManager.sourceSearchPlaceholder')"
          @keydown.enter="search(0)"
        />
        <SButton type="primary" :loading="loading" @click="search(0)">
          {{ t("common.search") }}
        </SButton>
      </div>
    </div>
    <div
      class="grid min-h-0 flex-1 gap-3"
      :class="
        mode === 'id'
          ? 'grid-cols-1'
          : 'grid-cols-1 grid-rows-[220px_minmax(350px,1fr)] overflow-y-auto md:grid-cols-[minmax(230px,0.8fr)_minmax(0,1.4fr)] md:grid-rows-1 md:overflow-y-visible'
      "
    >
      <div v-if="mode !== 'id'" class="flex min-h-0 flex-col gap-2">
        <SVirtualList
          class="min-h-0 flex-1"
          :items="resultRows"
          :item-height="80"
          :get-item-key="({ song }) => song.id"
        >
          <template #default="{ item }">
            <SCard
              size="small"
              variant="settings"
              radius="md"
              flush
              :selected="selected?.id === item.song.id"
              class="mb-1 hover:border-primary/50"
            >
              <button
                type="button"
                class="flex min-h-[74px] w-full cursor-pointer flex-col items-start justify-center gap-0.5 rounded-md border-0 bg-transparent px-3 py-2 text-left focus-visible:outline-primary"
                :aria-pressed="selected?.id === item.song.id"
                :disabled="saving"
                @click="choose(item.song)"
              >
                <span class="flex w-full min-w-0 items-center gap-1.5">
                  <span class="truncate text-sm font-semibold text-on-surface">
                    {{ item.song.title }}
                  </span>
                  <STag
                    size="tiny"
                    class="shrink-0"
                    :type="
                      item.quality === 'perfect' || item.quality === 'high' ? 'success' : 'default'
                    "
                  >
                    {{ t("lyricManager.matchQuality." + item.quality) }}
                  </STag>
                </span>
                <span class="w-full truncate text-xs text-on-surface-variant">
                  {{ item.song.artists.join(" / ") }}
                  <template v-if="item.song.album">· {{ item.song.album }}</template>
                </span>
                <span class="w-full truncate text-xs tabular-nums text-on-surface-variant/70">
                  <template v-if="item.song.duration">
                    {{ formatTime(item.song.duration) }}
                    <template v-if="item.delta">({{ item.delta }})</template>
                    ·
                  </template>
                  ID: {{ item.song.id }}
                </span>
              </button>
            </SCard>
          </template>
          <template #empty>
            <div class="p-6 text-center text-on-surface-variant/60">
              {{ t(loading ? "lyricManager.matching" : "lyricManager.noMatchResults") }}
            </div>
          </template>
        </SVirtualList>
        <div
          class="flex shrink-0 items-center justify-between gap-2 text-xs text-on-surface-variant/65"
        >
          <span>{{ t("lyricManager.searchResultCount", { count: total ?? items.length }) }}</span>
          <div class="flex gap-1">
            <SButton
              variant="ghost"
              size="tiny"
              circle
              :disabled="offset === 0 || loading"
              @click="search(Math.max(0, offset - 50))"
            >
              <template #icon><IconLucideChevronLeft /></template>
            </SButton>
            <SButton
              variant="ghost"
              size="tiny"
              circle
              :disabled="!hasMore || loading"
              @click="search(offset + 50)"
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
        :source-label="sourceLabel"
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
        {{
          t(
            lyricLoading
              ? "lyricManager.matching"
              : mode === "id"
                ? "lyricManager.sourceIdHint"
                : "lyricManager.chooseVersion",
          )
        }}
      </div>
    </div>
    <template #footer>
      <SButton variant="secondary" @click="emit('update:open', false)">
        {{ t("common.close") }}
      </SButton>
      <SButton
        type="primary"
        :disabled="!candidate || lyricLoading || loading"
        :loading="saving"
        @click="save"
      >
        {{ t("lyricManager.saveSelectedVersion") }}
      </SButton>
    </template>
  </SDialog>
  <SDialog
    v-if="mode !== 'auto'"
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

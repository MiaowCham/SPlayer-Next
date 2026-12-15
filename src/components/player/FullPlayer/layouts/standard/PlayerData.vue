<script setup lang="ts">
import type { Artist } from "@shared/types/player";
import { useLyricTrackManagerDialog } from "@/composables/useLyricTrackManagerDialog";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";
import {
  canNavigateToResource,
  navigateToResource,
  type ResourceNavigationTarget,
} from "@/utils/navigate";
import { getValidArtists } from "@shared/utils/track";
import { setPlayerExpanded } from "@/services/playerTransition";
import PlayerQualityTag from "../../shared/PlayerQualityTag.vue";

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    /** 对齐方式 */
    align?: "center" | "left" | "right";
    /** 简单模式 */
    simple?: boolean;
    /** 隐藏专辑行 */
    hideAlbum?: boolean;
    /** 隐藏元信息标签行 */
    hideTags?: boolean;
  }>(),
  {
    align: "center",
    simple: false,
    hideAlbum: false,
    hideTags: false,
  },
);

const media = useMediaStore();
const settings = useSettingsStore();
const status = useStatusStore();
const lyricManager = useLyricTrackManagerDialog();

/** 加载中的歌曲 */
const displayTrack = computed(() => media.track ?? status.currentTrack);
const artists = computed(() => getValidArtists(displayTrack.value?.artists));

/** 当前歌曲是否手动选择过歌词，此时来源偏好不生效 */
const manualPicked = ref(false);

// 歌词每次重新加载（切歌、应用或恢复手动选择）都会变，借此刷新
watch(
  () => media.activeLyric,
  async () => {
    const track = media.track;
    const picked = track ? Boolean(await window.api.lyrics.getManualMatch(toRaw(track))) : false;
    if (track === media.track) manualPicked.value = picked;
  },
  { immediate: true },
);

/**
 * 生成歌手详情页跳转目标
 * @param artist - 当前歌曲的歌手
 * @returns 携带服务器身份的详情页目标
 */
const artistTarget = (artist: Artist): ResourceNavigationTarget => ({
  type: "artist",
  source: displayTrack.value?.source,
  serverId: displayTrack.value?.serverId,
  id: artist.id,
  name: artist.name,
});

/**
 * 判断歌手是否具有可跳转的详情页
 * @param artist - 当前歌曲的歌手
 * @returns 是否支持跳转
 */
const isArtistLinkable = (artist: Artist): boolean => canNavigateToResource(artistTarget(artist));

/** 当前专辑详情页跳转目标 */
const albumTarget = computed<ResourceNavigationTarget | null>(() => {
  const track = displayTrack.value;
  if (!track?.album?.name) return null;
  return {
    type: "album",
    source: track.source,
    serverId: track.serverId,
    id: track.album.id,
    name: track.album.name,
  };
});

/** 专辑是否可跳转 */
const isAlbumLinkable = computed(() =>
  albumTarget.value ? canNavigateToResource(albumTarget.value) : false,
);

/**
 * 跳转详情页并收起全屏播放器
 * @param target - 详情页目标
 */
const goToResource = (target: ResourceNavigationTarget | null): void => {
  if (target && navigateToResource(target)) setPlayerExpanded(false);
};

/** 来源标签 */
const sourceLabel = computed(() => {
  if (displayTrack.value?.cloud) return "CLOUD";
  const source = displayTrack.value?.source;
  if (!source) return "LOCAL";
  if (source === "local") return "LOCAL";
  if (source === "streaming") return "STREAMING";
  return source.toUpperCase();
});

/** 当前展示内容的自动生成来源 */
const generatedLyricLabels = computed(() => {
  const labels: string[] = [];
  if (media.parsedLyric.some((line) => line.generatedTranslation))
    labels.push(t("settings.lyricEnhancement.generatedTranslation"));
  if (media.parsedLyric.some((line) => line.generatedPronunciation?.method === "llm"))
    labels.push(t("settings.lyricEnhancement.generatedPronunciation"));
  if (media.parsedLyric.some((line) => line.generatedPronunciation?.method === "dictionary"))
    labels.push(t("settings.lyricEnhancement.dictionaryPronunciation"));
  if (media.parsedLyric.some((line) => line.generatedPronunciation?.alignment === "line"))
    labels.push(t("settings.lyricEnhancement.lineFallback"));
  return labels;
});

/** 当前歌词来源标签 */
const lyricLabel = computed(() => {
  const lyric = media.activeLyric;
  if (!lyric) return "NO-LRC";
  if (lyric.source === "managed") return t("lyricManager.sourceDisplay.managed");
  if (lyric.provider === "amll") return t("lyricManager.sourceDisplay.amll");
  if (lyric.provider === "localTtml") return t("lyricManager.sourceDisplay.localTtml");
  if (lyric.provider === "appleMusic") return t("lyricManager.sourceDisplay.appleMusic");
  if (lyric.source === "online" && lyric.platform) {
    return t(`lyricManager.sourceDisplay.${lyric.platform}`);
  }
  return t(`lyricManager.sourceDisplay.${lyric.source}`);
});

/** 打开当前歌曲的歌词管理面板。 */
const openLyricManager = (): void => {
  const track = displayTrack.value;
  if (track) lyricManager.show(toRaw(track), "player");
};

/** 专辑文本 */
const albumText = computed(() => displayTrack.value?.album?.name ?? "");

/** 当前实际加载歌曲的播放来源 */
const playbackSource = computed(() => media.playbackContext);
const playbackSourceTarget = computed<ResourceNavigationTarget | null>(() => {
  const context = playbackSource.value;
  const name = context?.originName?.trim();
  if (!context || !name || context.originType === "track") return null;
  if (context.originType === "page") {
    return { type: "page", id: context.originId, name };
  }
  if (!context.provider) return null;
  return {
    type: context.originType,
    source: context.provider,
    serverId: displayTrack.value?.serverId,
    id: context.originId,
    name,
  };
});
const playbackSourceText = computed(() => playbackSourceTarget.value?.name ?? "");
const isPlaybackSourceLinkable = computed(() =>
  playbackSourceTarget.value ? canNavigateToResource(playbackSourceTarget.value) : false,
);

const alignItems = computed(() => {
  if (props.align === "left") return "items-start";
  if (props.align === "right") return "items-end";
  return "items-center";
});
</script>

<template>
  <div
    v-if="displayTrack"
    data-player-blend
    class="w-full flex flex-col gap-[0.5em] overflow-x-clip overflow-y-visible px-2"
    style="font-size: clamp(12px, calc(14 / 1080 * 100vh), 16px)"
    :class="alignItems"
  >
    <!-- 标题 -->
    <SMarquee fit class="max-w-full text-[2em] font-semibold leading-tight">
      {{ displayTrack.title }}
      <IconSpExplicit
        v-if="displayTrack.explicit && !settings.preset.hideExplicitTag"
        :aria-label="t('songList.explicitTagLabel')"
        class="shrink-0 ml-1.5 size-[0.75em] translate-y-[0.04em] text-cover/75"
      />
    </SMarquee>
    <!-- 副标题/注释 -->
    <div
      v-if="!simple && displayTrack.comment"
      class="max-w-full text-[1.4em] text-cover/40 truncate"
    >
      {{ displayTrack.comment }}
    </div>
    <!-- 元信息标签行 -->
    <div v-if="!hideTags" class="flex items-center gap-1.5 text-[1em] my-1 text-cover/60">
      <span
        class="inline-flex items-center justify-center leading-none px-1.5 py-1.2 rounded-md border border-solid border-cover/30"
      >
        {{ sourceLabel }}
      </span>
      <PlayerQualityTag />
      <SPopover side="top" :side-offset="8" cover trigger="hover">
        <template #trigger>
          <button
            type="button"
            class="appearance-none bg-transparent text-inherit font-inherit inline-flex items-center justify-center leading-none px-1.5 py-1.2 rounded-md border border-solid border-cover/30 cursor-pointer transition-colors hover:border-cover/60"
            @click="openLyricManager"
          >
            {{ lyricLabel }}
          </button>
        </template>
        <div class="max-w-56 text-xs text-cover/70">
          {{ t("lyricManager.sourceDisplayHint") }}
        </div>
      </SPopover>
    </div>
    <!-- 歌手 -->
    <div class="max-w-full flex items-center gap-1.5 text-[1.2em] text-cover/60">
      <IconLucideMic class="shrink-0 translate-y-px text-cover/40" />
      <span class="truncate">
        <template v-if="artists.length">
          <template v-for="(artist, index) in artists" :key="`${artist.id ?? ''}-${index}`">
            <span
              :class="
                isArtistLinkable(artist) ? 'cursor-pointer transition-colors hover:text-cover' : ''
              "
              @click="goToResource(artistTarget(artist))"
            >
              {{ artist.name }}
            </span>
            <span v-if="index < artists.length - 1" class="mx-0.5 opacity-50">/</span>
          </template>
        </template>
        <span v-else class="opacity-50">{{ t("playlist.unknownArtist") }}</span>
      </span>
    </div>
    <!-- 专辑 -->
    <div
      v-if="!hideAlbum && albumText"
      class="max-w-full flex items-center gap-1.5 text-[1.2em] text-cover/60"
    >
      <IconLucideDisc3 class="shrink-0 translate-y-px text-cover/40" />
      <span
        class="truncate"
        :class="isAlbumLinkable ? 'cursor-pointer transition-colors hover:text-cover' : ''"
        @click="goToResource(albumTarget)"
      >
        {{ albumText }}
      </span>
    </div>
    <div
      v-if="
        !simple &&
        (generatedLyricLabels.length ||
          media.lyricEnhancementPending ||
          media.lyricEnhancementWarnings.length)
      "
      class="flex max-w-full flex-wrap items-center gap-1.5 text-xs text-cover/70"
      aria-live="polite"
    >
      <span
        v-for="label in generatedLyricLabels"
        :key="label"
        class="rounded border border-solid border-cover/25 px-1.5 py-0.5"
      >
        {{ label }}
      </span>
      <span v-if="media.lyricEnhancementPending">
        {{ t("settings.lyricEnhancement.processing") }}
      </span>
      <span
        v-if="media.lyricEnhancementWarnings.length"
        :title="media.lyricEnhancementWarnings.join(' · ')"
      >
        {{ t("settings.lyricEnhancement.failed") }}
      </span>
    </div>
    <!-- 播放来源 -->
    <div
      v-if="!simple && settings.player.showPlaybackSource && playbackSourceText"
      class="max-w-full flex items-center gap-1.5 text-[1.2em] text-cover/60"
    >
      <IconLucideLink2 class="shrink-0 translate-y-px text-cover/40" />
      <span
        class="truncate"
        :class="isPlaybackSourceLinkable ? 'cursor-pointer transition-colors hover:text-cover' : ''"
        @click="goToResource(playbackSourceTarget)"
      >
        {{ playbackSourceText }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useFavorite } from "@/composables/useFavorite";
import { useProgressLyric } from "@/composables/useProgressLyric";
import * as player from "@/core/player";
import { setPlayerExpanded } from "@/services/playerTransition";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";
import { useFullPlayer } from "../../context";

const { t } = useI18n();
const status = useStatusStore();
const media = useMediaStore();
const settings = useSettingsStore();
const fav = useFavorite();
const { showLyric } = storeToRefs(status);
const { snapToNearestLyric } = useProgressLyric();
const { immersive, onBarEnter, onBarLeave, requestLyricLocate, setProgressLyricPreviewTime } =
  useFullPlayer();

const displayTrack = computed(() => media.track ?? status.currentTrack);
const hasTrack = computed(() => !!displayTrack.value);
const hasLyric = computed(() => media.parsedLyric.length > 0 || media.lyricLoading);
const translatePopoverOpen = ref(false);

const hasTranslation = computed(() =>
  media.parsedLyric.some((line) => line.translatedLyric.trim().length > 0),
);
const hasRuby = computed(() =>
  media.parsedLyric.some((line) => line.words.some((word) => word.ruby?.length)),
);
const hasPronunciation = computed(() =>
  media.parsedLyric.some(
    (line) =>
      line.romanLyric.trim().length > 0 ||
      line.words.some((word) => (word.romanWord?.trim().length ?? 0) > 0),
  ),
);
const isSecondaryTextShown = computed<boolean>({
  get: () =>
    settings.lyric.largerLyricText === "pronunciation"
      ? settings.lyric.showOriginal
      : settings.lyric.showRomanization,
  set: (value) => {
    if (settings.lyric.largerLyricText === "pronunciation") {
      settings.lyric.showOriginal = value;
      return;
    }
    settings.lyric.showRomanization = value;
  },
});

/** 不看队列时信息列是否居中 */
const centeredWithoutQueue = computed(() => !showLyric.value || !hasLyric.value);

/** 歌词隐藏或无歌词时，信息列平移到屏幕中央 */
const infoCentered = computed(() => !status.fullQueueOpen && centeredWithoutQueue.value);

const lyricVisible = computed(() => showLyric.value && hasLyric.value && !status.fullQueueOpen);

const toggleLyric = (): void => {
  if (status.fullQueueOpen) {
    status.fullQueueOpen = false;
    showLyric.value = true;
  } else {
    showLyric.value = !showLyric.value;
  }
};

const onSeekDragStart = (value: number): void => {
  if (settings.player.followLyricOnProgressDrag) setProgressLyricPreviewTime(value);
};

const onSeekDragChange = (value: number): void => {
  if (settings.player.followLyricOnProgressDrag) setProgressLyricPreviewTime(value);
};

const onSeekDragEnd = (value: number): void => {
  setProgressLyricPreviewTime(null);
  player.seek(snapToNearestLyric(value));
};
</script>

<template>
  <PlayerTopBar />
  <!-- 收起把手 -->
  <button
    type="button"
    data-player-blend
    class="group/handle app-no-drag appearance-none border-0 bg-transparent absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-3 cursor-pointer"
    :aria-label="t('player.collapse')"
    @click="setPlayerExpanded(false)"
    @mouseenter="onBarEnter"
    @mouseleave="onBarLeave"
  >
    <span
      class="flex items-center opacity-40 transition-opacity duration-200 ease-out group-hover/handle:opacity-80"
    >
      <span
        class="h-[4.5px] w-6 -mr-[2.25px] rounded-full bg-cover/100 transition-transform duration-200 ease-out group-hover/handle:translate-y-[2px] group-hover/handle:rotate-[22deg]"
        style="transform-origin: calc(100% - 2.25px) 50%"
      />
      <span
        class="h-[4.5px] w-6 -ml-[2.25px] rounded-full bg-cover/100 transition-transform duration-200 ease-out group-hover/handle:translate-y-[2px] group-hover/handle:-rotate-[22deg]"
        style="transform-origin: 2.25px 50%"
      />
    </span>
  </button>
  <!-- SPAM 右上角歌词显示快捷按钮 -->
  <div
    data-player-blend
    class="absolute top-15 right-5 z-15 app-no-drag transition-opacity duration-400"
    :class="immersive && !translatePopoverOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'"
    @mouseenter="onBarEnter"
    @mouseleave="onBarLeave"
  >
    <SPopover v-model:open="translatePopoverOpen" side="bottom" align="end" cover>
      <template #trigger>
        <SButton
          type="cover"
          variant="ghost"
          circle
          :size="36"
          :disabled="!hasLyric"
          :aria-label="t('player.appleMenu.lyricDisplay')"
          :title="t('player.appleMenu.lyricDisplay')"
        >
          <template #icon>
            <IconLucideLanguages />
          </template>
        </SButton>
      </template>
      <div class="flex min-w-40 flex-col gap-3">
        <SCheckbox
          v-model:checked="settings.lyric.showTranslation"
          size="small"
          cover
          :disabled="!hasTranslation"
          :label="
            t(
              settings.lyric.showTranslation
                ? 'player.lyricActions.hideTranslation'
                : 'player.lyricActions.showTranslation',
            )
          "
        />
        <SCheckbox
          v-model:checked="isSecondaryTextShown"
          size="small"
          cover
          :disabled="!hasPronunciation"
          :label="
            t(
              settings.lyric.largerLyricText === 'pronunciation'
                ? isSecondaryTextShown
                  ? 'player.lyricActions.hideOriginal'
                  : 'player.lyricActions.showOriginal'
                : isSecondaryTextShown
                  ? 'player.lyricActions.hidePronunciation'
                  : 'player.lyricActions.showPronunciation',
            )
          "
        />
        <SCheckbox
          v-model:checked="settings.lyric.showRuby"
          size="small"
          cover
          :disabled="!hasRuby"
          :label="
            t(
              settings.lyric.showRuby
                ? 'player.lyricActions.hideRuby'
                : 'player.lyricActions.showRuby',
            )
          "
        />
      </div>
    </SPopover>
  </div>
  <div class="absolute top-14 inset-x-0 bottom-16">
    <!-- 左侧封面与控制 -->
    <div
      class="absolute inset-y-0 left-0 w-[45%] flex items-center justify-center transition-[left] ease-[cubic-bezier(0.5,0,0.5,1)]"
      :class="infoCentered ? 'delay-150 duration-400' : 'duration-500'"
      :style="{ left: infoCentered ? '27.5%' : '0%' }"
    >
      <div
        class="w-[min(50vh,38vw)] flex flex-col gap-[2.8vh]"
        @mouseenter="onBarEnter"
        @mouseleave="onBarLeave"
      >
        <PlayerCover
          class="w-full aspect-square rounded-[24px] shadow-[0_16px_40px_rgba(0,0,0,0.28)] [transition:transform_500ms_cubic-bezier(0.34,1.56,0.64,1),box-shadow_500ms_ease-out]"
          :class="status.isPlaying ? 'scale-100' : 'scale-90'"
        />
        <div data-player-blend class="flex min-w-0 items-center gap-2">
          <PlayerData align="left" simple hide-tags hide-album class="min-w-0 flex-1" />
          <SButton
            v-if="displayTrack?.source !== 'plugin'"
            class="[&>span]:overflow-visible"
            type="cover"
            variant="secondary"
            :size="32"
            circle
            :disabled="!hasTrack || !fav.isSupported(displayTrack)"
            :aria-label="
              t(
                fav.isLiked(displayTrack)
                  ? 'player.appleMenu.unfavorite'
                  : 'player.appleMenu.favorite',
              )
            "
            @click="fav.toggle(displayTrack)"
          >
            <PlayerFavoriteIcon
              :key="`${displayTrack?.source}:${displayTrack?.id}`"
              :active="fav.isLiked(displayTrack)"
              heart
            />
          </SButton>
          <ApplePlayerMenu :track="displayTrack" @locate="requestLyricLocate" />
        </div>
        <AppleTransport
          :has-track="hasTrack"
          @preview="onSeekDragChange"
          @start="onSeekDragStart"
          @seek="onSeekDragEnd"
        />
      </div>
    </div>
    <!-- 右侧歌词 -->
    <div
      class="group absolute inset-y-0 right-0 w-[55%] pr-20 flex flex-col transition-opacity ease-[cubic-bezier(0.5,0,0.5,1)]"
      :class="
        lyricVisible
          ? 'delay-375 duration-200 opacity-100'
          : 'duration-150 opacity-0 pointer-events-none'
      "
    >
      <PlayerLyric :visible="lyricVisible" />
    </div>
    <!-- 播放队列 -->
    <div
      class="absolute inset-y-0 right-0 w-[55%] pl-4 py-6 flex items-center"
      :class="status.fullQueueOpen ? '' : 'pointer-events-none'"
    >
      <!-- 等封面让出右栏或歌词淡出后再显示队列 -->
      <Transition
        :enter-active-class="
          centeredWithoutQueue
            ? 'queue-fade delay-375 duration-200'
            : 'queue-fade delay-150 duration-200'
        "
        enter-from-class="queue-hidden"
        leave-active-class="queue-fade duration-150"
        leave-to-class="queue-hidden"
      >
        <div v-if="status.fullQueueOpen" class="w-full h-full">
          <QueuePanel />
        </div>
      </Transition>
    </div>
  </div>
  <!-- 左下角输出设备 -->
  <div
    data-player-blend
    class="absolute bottom-4 left-5 z-10 flex items-center transition-opacity duration-400"
    :class="immersive ? 'opacity-0 pointer-events-none' : 'opacity-100'"
    @mouseenter="onBarEnter"
    @mouseleave="onBarLeave"
  >
    <PlayerOutputMenu cover />
  </div>
  <!-- 右下角开关 -->
  <div
    data-player-layout="bottom-bar"
    class="absolute bottom-4 right-5 z-10 flex items-center gap-3 transition-opacity duration-400"
    :class="immersive ? 'opacity-0 pointer-events-none' : 'opacity-100'"
    @mouseenter="onBarEnter"
    @mouseleave="onBarLeave"
  >
    <SButton
      type="cover"
      :variant="lyricVisible ? 'secondary' : 'ghost'"
      circle
      :size="36"
      :aria-label="t('player.appleMenu.lyrics')"
      :aria-pressed="lyricVisible"
      :disabled="!hasLyric"
      @click="toggleLyric"
    >
      <template #icon><IconLucideTextQuote /></template>
    </SButton>
    <!-- FM模式下无播放列表，应禁用此按钮 -->
    <SButton
      v-if="!status.fmMode"
      type="cover"
      :variant="status.fullQueueOpen ? 'secondary' : 'ghost'"
      circle
      :size="36"
      :aria-label="t('player.appleMenu.queue')"
      :aria-pressed="status.fullQueueOpen"
      @click="status.toggleFullQueue()"
    >
      <template #icon><IconLucideListMusic /></template>
    </SButton>
  </div>
</template>

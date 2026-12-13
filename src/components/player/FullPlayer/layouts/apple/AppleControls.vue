<script setup lang="ts">
import type { Artist } from "@shared/types/player";
import { useStatusStore } from "@/stores/status";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useFavorite } from "@/composables/useFavorite";
import { useTimeFormat } from "@/composables/useTimeFormat";
import { useProgressLyric } from "@/composables/useProgressLyric";
import * as player from "@/core/player";
import { volumeGainToPosition, volumePositionToGain } from "@/utils/volume";
import { isLosslessQuality } from "@/utils/quality";
import { getValidArtists } from "@shared/utils/track";
import {
  canNavigateToResource,
  navigateToResource,
  type ResourceNavigationTarget,
} from "@/utils/navigate";
import { setPlayerExpanded } from "@/services/playerTransition";
import { useFullPlayer } from "../../context";

const { t } = useI18n();
const status = useStatusStore();
const media = useMediaStore();
const settings = useSettingsStore();
const fav = useFavorite();
const { isPlaying, isLoading, position, duration, repeatMode, shuffleMode, heartMode, fmMode } =
  storeToRefs(status);
const { timeDisplay, toggleTimeFormat } = useTimeFormat();
const { snapToNearestLyric } = useProgressLyric();
const { requestLyricLocate, setProgressLyricPreviewTime } = useFullPlayer();

/** 加载中的歌曲使用队列当前项兜底 */
const displayTrack = computed(() => media.track ?? status.currentTrack);
const hasTrack = computed(() => !!displayTrack.value);

const artists = computed(() => getValidArtists(displayTrack.value?.artists));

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
 * 跳转歌手详情页并收起全屏播放器
 * @param artist - 当前歌曲的歌手
 */
const goToArtist = (artist: Artist): void => {
  if (navigateToResource(artistTarget(artist))) setPlayerExpanded(false);
};

const quality = computed(() => media.detail?.quality ?? displayTrack.value?.quality);

const volumePosition = computed(() => volumeGainToPosition(status.volume));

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
  <div class="w-full flex flex-col gap-[1.6vh] text-[max(2vh,14px)]">
    <!-- 标题与歌手 -->
    <div class="flex items-center gap-1 leading-[1.25em]">
      <div class="flex-1 min-w-0">
        <SMarquee fit class="max-w-full font-medium tracking-[0.4px] text-cover/90">
          {{ displayTrack?.title }}
          <IconSpExplicit
            v-if="displayTrack?.explicit && !settings.preset.hideExplicitTag"
            :aria-label="t('songList.explicitTagLabel')"
            class="shrink-0 ml-1 size-[0.85em] translate-y-[0.05em] text-cover/70"
          />
        </SMarquee>
        <div class="truncate tracking-[0.4px] text-cover/45">
          <template v-if="artists.length">
            <template v-for="(artist, index) in artists" :key="`${artist.id ?? ''}-${index}`">
              <span
                :class="
                  canNavigateToResource(artistTarget(artist))
                    ? 'cursor-pointer transition-colors hover:text-cover/80'
                    : ''
                "
                @click="goToArtist(artist)"
              >
                {{ artist.name }}
              </span>
              <template v-if="index < artists.length - 1">{{ ", " }}</template>
            </template>
          </template>
          <template v-else>{{ t("playlist.unknownArtist") }}</template>
        </div>
      </div>
      <SButton
        v-if="displayTrack?.source !== 'plugin'"
        type="cover"
        variant="ghost"
        circle
        :size="32"
        :disabled="!hasTrack || !fav.isSupported(displayTrack)"
        @click="fav.toggle(displayTrack)"
      >
        <template #icon>
          <SIconSwap :active="fav.isLiked(displayTrack)">
            <template #on><IconSpAmStarFilled /></template>
            <template #off><IconSpAmStar /></template>
          </SIconSwap>
        </template>
      </SButton>
      <ApplePlayerMenu :track="displayTrack" ghost-trigger @locate="requestLyricLocate" />
    </div>
    <!-- 进度与音质 -->
    <div>
      <SSlider
        :model-value="position"
        :glow="status.transitioning"
        :min="0"
        :max="duration"
        :step="100"
        :track-height="8"
        :hover-track-height="20"
        hide-thumb
        cover
        @drag-start="onSeekDragStart"
        @change="onSeekDragChange"
        @drag-end="onSeekDragEnd"
      />
      <div
        class="mt-1.5 h-[1.5em] grid grid-cols-[1fr_auto_1fr] items-center text-[max(1.5vh,13px)] font-medium tabular-nums"
      >
        <span class="text-cover/50 cursor-pointer select-none" @click="toggleTimeFormat">
          {{ timeDisplay[0] }}
        </span>
        <div v-if="quality || status.transitioning" class="inline-grid place-items-center">
          <QualityControl v-if="quality && !status.transitioning" cover>
            <template #trigger="{ label }">
              <span
                class="inline-flex cursor-pointer items-center gap-1 rounded-[4px] bg-cover/15 px-1.5 py-0.5 text-[max(1.5vh,13px)] leading-none text-cover/80 transition-colors hover:bg-cover/20"
              >
                <IconSpLossless v-if="isLosslessQuality(quality)" class="text-[1.2em]" />
                {{ label }}
              </span>
            </template>
          </QualityControl>
          <span
            v-else-if="status.transitioning"
            class="apple-transition-shine whitespace-nowrap rounded-[4px] bg-cover/15 px-1.5 py-0.5 text-[max(1.5vh,13px)] leading-none text-cover/80"
            role="status"
          >
            {{
              status.transitionMode === "automix"
                ? t("player.automixing")
                : t("player.transitioning")
            }}
          </span>
        </div>
        <span v-else />
        <span class="text-right text-cover/50 cursor-pointer select-none" @click="toggleTimeFormat">
          {{ timeDisplay[1] }}
        </span>
      </div>
    </div>
    <!-- 播放控制 -->
    <div class="flex items-center justify-between text-cover">
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="auto"
        class="w-[18%] aspect-square hover:!bg-transparent"
        :class="!fmMode && !heartMode && shuffleMode === 'off' ? 'opacity-45' : 'opacity-100'"
        :aria-label="t(shuffleMode === 'on' ? 'player.shuffleMode.on' : 'player.shuffleMode.off')"
        @click="
          fmMode
            ? player.dislikeFmTrack()
            : heartMode
              ? player.exitHeartMode()
              : player.toggleShuffleMode()
        "
      >
        <IconLucideHeartOff v-if="fmMode" class="size-[clamp(26px,4vh,48px)]" />
        <IconSpHeartMode v-else-if="heartMode" class="size-[clamp(26px,4vh,48px)]" />
        <IconSpAmShuffle v-else class="size-[clamp(26px,4vh,48px)]" />
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="auto"
        class="w-[18%] aspect-square hover:!bg-transparent"
        :disabled="!hasTrack || fmMode"
        @click="player.prevTrack()"
      >
        <IconSpAmRewind class="size-[clamp(40px,6.4vh,80px)]" />
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="auto"
        class="w-[18%] aspect-square hover:!bg-transparent"
        :disabled="!hasTrack && !isLoading"
        @click="player.togglePlay()"
      >
        <SLoading v-if="isLoading" class="size-[clamp(28px,4.4vh,56px)]" />
        <SIconSwap v-else :active="isPlaying" class="size-[clamp(28px,4.4vh,56px)]">
          <template #on><IconSpAmPause /></template>
          <template #off><IconSpAmPlay /></template>
        </SIconSwap>
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="auto"
        class="w-[18%] aspect-square hover:!bg-transparent"
        :disabled="!hasTrack || !status.hasNextTrack"
        @click="player.nextTrack()"
      >
        <IconSpAmForward class="size-[clamp(40px,6.4vh,80px)]" />
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="auto"
        class="w-[18%] aspect-square hover:!bg-transparent"
        :class="fmMode || repeatMode === 'off' ? 'opacity-45' : 'opacity-100'"
        :disabled="fmMode"
        :aria-label="t(`player.repeatMode.${repeatMode}`)"
        @click="player.cycleRepeatMode()"
      >
        <IconLucideInfinity v-if="fmMode" class="size-[clamp(26px,4vh,48px)]" />
        <IconSpAmRepeatOnePlain
          v-else-if="repeatMode === 'one'"
          class="size-[clamp(26px,4vh,48px)]"
        />
        <IconSpAmRepeat v-else class="size-[clamp(26px,4vh,48px)]" />
      </SButton>
    </div>
    <!-- 音量 -->
    <div class="flex items-center gap-1 text-cover/50">
      <IconSpAmSpeaker class="shrink-0 w-8 h-10" />
      <SSlider
        :model-value="volumePosition"
        :min="0"
        :max="1"
        :step="0.01"
        :track-height="8"
        :hover-track-height="20"
        hide-thumb
        cover
        class="flex-1"
        @change="player.setVolume(volumePositionToGain($event))"
      />
      <IconSpAmSpeakerMax class="shrink-0 w-[43px] h-10" />
    </div>
  </div>
</template>

<style scoped>
.apple-transition-shine {
  color: transparent;
  background: linear-gradient(
    100deg,
    rgb(var(--s-cover) / 0.6) 40%,
    rgb(var(--s-cover)) 50%,
    rgb(var(--s-cover) / 0.6) 60%
  );
  background-size: 200% 100%;
  background-clip: text;
  animation: apple-transition-shine 1.4s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
    background: none;
    color: rgb(var(--s-cover));
  }
}

@keyframes apple-transition-shine {
  from {
    background-position: 100% center;
  }
  to {
    background-position: -100% center;
  }
}
</style>

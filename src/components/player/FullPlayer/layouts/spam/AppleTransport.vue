<script setup lang="ts">
import { useTimeFormat } from "@/composables/useTimeFormat";
import * as player from "@/core/player";
import { useStatusStore } from "@/stores/status";
import { VOLUME_STEP, volumeGainToPosition, volumePositionToGain } from "@/utils/volume";
import PlayerQualityTag from "../../shared/PlayerQualityTag.vue";

defineProps<{
  /** 是否有当前曲目 */
  hasTrack: boolean;
}>();

const emit = defineEmits<{
  start: [value: number];
  preview: [value: number];
  seek: [value: number];
}>();

const { t } = useI18n();
const status = useStatusStore();
const { timeDisplay, toggleTimeFormat } = useTimeFormat();
const volume = computed(() => volumeGainToPosition(status.volume));
const lastVolume = ref(status.volume || 0.7);

/** 根据当前播放模式执行随机键的操作 */
const shuffle = (): void => {
  if (status.fmMode) player.dislikeFmTrack();
  else if (status.heartMode) player.exitHeartMode();
  else player.toggleShuffleMode();
};

/** 切换静音状态 */
const toggleMute = (): void => {
  if (status.volume > 0) {
    lastVolume.value = status.volume;
    player.setVolume(0);
  } else {
    player.setVolume(lastVolume.value || 0.7);
  }
};

/**
 * 滚轮微调音量
 * @param e - 滚轮事件
 */
const onVolumeWheel = (e: WheelEvent): void => {
  const delta = e.deltaY < 0 ? VOLUME_STEP : -VOLUME_STEP;
  player.setVolume(volumePositionToGain(volume.value + delta));
};
</script>

<template>
  <div data-player-blend class="flex w-full flex-col gap-[1.6vh]">
    <div>
      <SSlider
        :model-value="status.position"
        :glow="status.transitioning"
        :min="0"
        :max="status.duration"
        :step="100"
        :always-show-thumb="false"
        :track-height="5"
        cover
        :aria-label="t('player.appleMenu.progress')"
        @change="emit('preview', $event)"
        @drag-start="emit('start', $event)"
        @drag-end="emit('seek', $event)"
      />
      <div
        class="mt-1.5 h-[1.5em] grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[max(1.5vh,13px)] font-medium tabular-nums text-cover/60"
      >
        <button
          type="button"
          class="justify-self-start cursor-pointer border-0 bg-transparent p-0 text-inherit transition-colors hover:text-cover"
          @click="toggleTimeFormat"
        >
          {{ timeDisplay[0] }}
        </button>
        <PlayerTransitionBadge v-if="status.transitioning" />
        <PlayerQualityTag v-else />
        <button
          type="button"
          class="justify-self-end cursor-pointer border-0 bg-transparent p-0 text-inherit transition-colors hover:text-cover"
          @click="toggleTimeFormat"
        >
          {{ timeDisplay[1] }}
        </button>
      </div>
    </div>
    <div class="flex items-center justify-between py-0.5 text-cover">
      <SButton
        type="cover"
        variant="ghost"
        circle
        :size="44"
        class="hover:!bg-transparent"
        :class="
          !status.fmMode && !status.heartMode && status.shuffleMode === 'off'
            ? 'opacity-45'
            : 'opacity-100'
        "
        :aria-label="
          t(status.shuffleMode === 'on' ? 'player.shuffleMode.on' : 'player.shuffleMode.off')
        "
        @click="shuffle"
      >
        <template #icon>
          <IconLucideHeartOff v-if="status.fmMode" />
          <IconSpHeartMode v-else-if="status.heartMode" />
          <IconLucideShuffle v-else />
        </template>
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        :size="44"
        class="hover:!bg-transparent"
        :disabled="!hasTrack || status.fmMode"
        :aria-label="t('player.prev')"
        @click="player.prevTrack()"
      >
        <template #icon><IconLucideSkipBack /></template>
      </SButton>
      <SButton
        type="cover"
        variant="secondary"
        circle
        :size="44"
        :loading="status.isLoading"
        :disabled="!hasTrack && !status.isLoading"
        :aria-label="t(status.isPlaying ? 'player.appleMenu.pause' : 'songList.context.play')"
        @click="player.togglePlay()"
      >
        <template #icon>
          <SIconSwap :active="status.isPlaying" class="size-7">
            <template #on><IconLucidePause /></template>
            <template #off><IconLucidePlay /></template>
          </SIconSwap>
        </template>
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        :size="44"
        class="hover:!bg-transparent"
        :disabled="!hasTrack || !status.hasNextTrack"
        :aria-label="t('player.next')"
        @click="player.nextTrack()"
      >
        <template #icon><IconLucideSkipForward /></template>
      </SButton>
      <SButton
        type="cover"
        variant="ghost"
        circle
        :size="44"
        class="hover:!bg-transparent"
        :class="status.fmMode || status.repeatMode === 'off' ? 'opacity-45' : 'opacity-100'"
        :aria-label="t(`player.repeatMode.${status.repeatMode}`)"
        :title="status.fmMode ? undefined : t(`player.repeatMode.${status.repeatMode}`)"
        @click="player.cycleRepeatMode()"
      >
        <template #icon>
          <IconLucideInfinity v-if="status.fmMode" />
          <IconLucideRepeat1 v-else-if="status.repeatMode === 'one'" />
          <IconLucideRepeat v-else />
        </template>
      </SButton>
    </div>
    <div class="mt-[0.8vh] flex items-center gap-2 text-cover/60" @wheel.prevent="onVolumeWheel">
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="small"
        :aria-label="t('player.appleMenu.volume')"
        @click="toggleMute"
      >
        <template #icon>
          <IconLucideVolumeX v-if="volume === 0" />
          <IconLucideVolume1 v-else />
        </template>
      </SButton>
      <SSlider
        :model-value="volume"
        :min="0"
        :max="1"
        :step="0.01"
        :always-show-thumb="false"
        :track-height="4"
        :aria-label="t('player.appleMenu.volume')"
        class="flex-1"
        cover
        @change="player.setVolume(volumePositionToGain($event))"
      />
      <SButton
        type="cover"
        variant="ghost"
        circle
        size="small"
        :aria-label="t('player.appleMenu.volume')"
        @click="player.setVolume(1)"
      >
        <template #icon><IconLucideVolume2 class="size-4 shrink-0" /></template>
      </SButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useStatusStore } from "@/stores/status";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";

const status = useStatusStore();
const media = useMediaStore();
const settings = useSettingsStore();
const { isPlaying, showLyric } = storeToRefs(status);

/** 加载中的歌曲使用队列当前项兜底 */
const displayTrack = computed(() => media.track ?? status.currentTrack);
const hasLyric = computed(() => media.parsedLyric.length > 0 || media.lyricLoading);
const coverWidth = computed(() => `${settings.player.coverLyricRatio * 100}%`);

/** 不看队列时封面是否居中 */
const centeredWithoutQueue = computed(
  () => !showLyric.value || (settings.player.autoCenterCover && !hasLyric.value),
);

const coverCentered = computed(() => !status.fullQueueOpen && centeredWithoutQueue.value);

const lyricVisible = computed(() => showLyric.value && hasLyric.value && !status.fullQueueOpen);

const toggleLyric = (): void => {
  if (status.fullQueueOpen) {
    status.fullQueueOpen = false;
    showLyric.value = true;
  } else {
    showLyric.value = !showLyric.value;
  }
};
</script>

<template>
  <PlayerTopBar>
    <template #left>
      <SButton
        type="cover"
        variant="ghost"
        circle
        :size="40"
        :disabled="!hasLyric"
        :class="lyricVisible ? 'opacity-100' : 'opacity-40'"
        @click="toggleLyric"
      >
        <template #icon><IconLucideTextQuote /></template>
      </SButton>
    </template>
  </PlayerTopBar>
  <div class="absolute top-14 inset-x-0 bottom-20">
    <!-- 左侧封面与信息 -->
    <div
      class="absolute inset-y-0 left-0 flex items-center justify-center px-12 transition-[left] ease-[cubic-bezier(0.4,0,0.2,1)]"
      :class="coverCentered ? 'delay-150 duration-400' : 'duration-500'"
      :style="{
        width: coverWidth,
        left: coverCentered ? `calc((100% - ${coverWidth}) / 2)` : '0%',
      }"
    >
      <div class="relative w-[clamp(200px,85%,50vh)] -top-[11vh]">
        <Transition name="scale-switch" mode="out-in">
          <div :key="displayTrack?.id">
            <PlayerCover
              class="w-full aspect-square rounded-[32px] shadow-[0_0_20px_10px_rgba(0,0,0,0.1)] [transition:transform_500ms_cubic-bezier(0.34,1.56,0.64,1),box-shadow_500ms_ease-out]"
              :class="isPlaying ? 'scale-100' : 'scale-90'"
            />
            <div class="absolute top-full left-0 w-full pt-6">
              <PlayerData align="left" />
            </div>
          </div>
        </Transition>
      </div>
    </div>
    <!-- 右侧歌词 -->
    <div
      class="group absolute inset-y-0 right-0 pr-20 flex flex-col transition-opacity ease-[cubic-bezier(0.4,0,0.2,1)]"
      :class="
        coverCentered || status.fullQueueOpen
          ? 'duration-150 opacity-0 pointer-events-none'
          : 'delay-375 duration-200 opacity-100'
      "
      :style="{ width: `calc(100% - ${coverWidth})` }"
    >
      <PlayerLyric :visible="lyricVisible" />
      <LyricActions />
    </div>
    <!-- 播放队列 -->
    <div
      class="absolute inset-y-0 right-0 pl-4 py-6 flex items-center"
      :class="status.fullQueueOpen ? '' : 'pointer-events-none'"
      :style="{ width: `calc(100% - ${coverWidth})` }"
    >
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
  <PlayerBottomBar />
</template>

<script setup lang="ts">
import type { AudioQuality } from "@shared/types/player";

const props = withDefaults(
  defineProps<{
    /** 当前播放音质信息 */
    quality: AudioQuality;
    /** 是否使用封面主题 */
    cover?: boolean;
  }>(),
  { cover: true },
);

const { t } = useI18n();

/** 音质条目行对齐样式 */
const rowClass = computed(() => (props.cover ? "text-cover/70" : "text-on-surface-variant/80"));

/** 条目名称颜色 */
const labelClass = computed(() => (props.cover ? "text-cover/40" : "text-on-surface-variant/50"));

/** 声道布局描述 */
const channelText = computed<string>(() => {
  const channels = props.quality.channels;
  if (channels === 2) return t("quality.stereo");
  if (channels === 1) return t("quality.mono");
  return t("quality.multiChannel");
});
</script>

<template>
  <div class="flex flex-col gap-1.5" :class="rowClass">
    <div class="flex justify-between gap-4">
      <span :class="labelClass">{{ t("quality.codec") }}</span>
      <span>{{ quality.codec.toUpperCase() }}</span>
    </div>
    <div class="flex justify-between gap-4">
      <span :class="labelClass">{{ t("quality.sampleRate") }}</span>
      <span>{{ (quality.sampleRate / 1000).toFixed(1) }} kHz</span>
    </div>
    <div v-if="quality.bitsPerSample > 0" class="flex justify-between gap-4">
      <span :class="labelClass">{{ t("quality.bitDepth") }}</span>
      <span>{{ quality.bitsPerSample }} bit</span>
    </div>
    <div class="flex justify-between gap-4">
      <span :class="labelClass">{{ t("quality.bitRate") }}</span>
      <span>{{ Math.round(quality.bitRate / 1000) }} kbps</span>
    </div>
    <div class="flex justify-between gap-4">
      <span :class="labelClass">{{ t("quality.channels") }}</span>
      <span>{{ channelText }} · {{ quality.channels }}</span>
    </div>
  </div>
</template>

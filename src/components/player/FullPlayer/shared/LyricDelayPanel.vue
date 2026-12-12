<script setup lang="ts">
import { useDeviceLatencyDialog } from "@/composables/useDeviceLatencyDialog";
import { useMediaStore } from "@/stores/media";
import { useStatusStore } from "@/stores/status";
import { DELAY_ALT_STEP, DELAY_SHIFT_STEP, DELAY_STEP } from "@/utils/delayStep";

withDefaults(
  defineProps<{
    /** 是否使用封面主题 */
    cover?: boolean;
  }>(),
  { cover: true },
);

const emit = defineEmits<{
  /** 请求父级关闭承载弹层 */
  "request-close": [];
}>();

const { t } = useI18n();
const media = useMediaStore();
const status = useStatusStore();
const latency = useDeviceLatencyDialog();

/** 当前曲目歌词偏移（ms） */
const offset = computed<number | null>({
  get: () => status.lyricOffsetMs,
  set: (value) => {
    const id = media.track?.id;
    if (id) void window.api.nowPlaying.setLyricOffset(id, value ?? 0);
  },
});

/** 打开设备延迟设置，先收起承载弹层 */
const openLatency = (): void => {
  emit("request-close");
  latency.show();
};
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between gap-2">
      <span
        class="text-xs font-medium"
        :class="cover ? 'text-cover/80' : 'text-on-surface-variant'"
      >
        {{ t("player.lyricOffset.title") }}
      </span>
      <SButton
        :type="cover ? 'cover' : 'default'"
        variant="ghost"
        size="tiny"
        :disabled="!offset || !media.track"
        @click="offset = 0"
      >
        {{ t("common.reset") }}
      </SButton>
    </div>
    <p v-if="cover" class="m-0 text-xs text-cover/50">{{ t("player.lyricOffset.hint") }}</p>
    <SNumberInput
      v-model="offset"
      :disabled="!media.track"
      :min="-60000"
      :max="60000"
      :step="DELAY_STEP"
      :alt-step="DELAY_ALT_STEP"
      :shift-step="DELAY_SHIFT_STEP"
      size="small"
      unit="ms"
      placeholder="0"
      update-on="blur"
      :cover="cover"
      class="w-full"
    />
    <button
      type="button"
      class="flex w-full cursor-pointer items-center gap-2.5 rounded-md border-0 bg-transparent px-1.5 py-1.5 text-left transition-colors"
      :class="
        cover
          ? 'text-cover hover:bg-cover/15 focus-visible:bg-cover/15'
          : 'text-on-surface hover:bg-on-surface/10 focus-visible:bg-on-surface/10'
      "
      @click="openLatency"
    >
      <IconLucideTimer class="size-4 opacity-60" />
      <span class="flex-1">{{ t("deviceLatency.title") }}</span>
      <span class="text-xs" :class="cover ? 'text-cover/60' : 'text-on-surface-variant/70'">
        {{ status.deviceLatencyMs }} ms
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { SSelectOption } from "@/components/ui/SSelect.vue";
import type { QualityLevel } from "@/utils/quality";
import { isPlatform } from "@shared/types/platform";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";
import { getQualityLabel, getQualityLevel } from "@/utils/quality";
import * as player from "@/core/player";

const { t } = useI18n();
const media = useMediaStore();
const status = useStatusStore();
const settings = useSettingsStore();
const displayTrack = computed(() => media.track ?? status.currentTrack);

/** 音质等级标签 */
const quality = computed(() => media.detail?.quality ?? displayTrack.value?.quality);
const qualityLabel = computed(() => getQualityLabel(quality.value));

/** 是否支持切换在线音质。 */
const canSwitchQuality = computed(
  () => isPlatform(displayTrack.value?.source) && !displayTrack.value?.cloud,
);

/** 是否在播放页显示快捷音质切换。 */
const showQualitySwitch = computed(
  () => settings.appearance.showQualitySwitch && canSwitchQuality.value,
);

/** 音质偏好下拉选项。 */
const qualityOptions = computed<SSelectOption[]>(() => [
  { value: "lq", label: t("settings.songLevel.lq") },
  { value: "sq", label: t("settings.songLevel.sq") },
  { value: "hq", label: t("settings.songLevel.hq") },
  { value: "lossless", label: t("settings.songLevel.lossless") },
  { value: "hi-res", label: t("settings.songLevel.hi-res") },
]);

/** 切换当前歌曲的在线音质。 */
const onQualityChange = (value: string | number | boolean): void => {
  settings.player.songLevel = value as QualityLevel;
  void player.reloadCurrentTrack();
};

/** 是否为无损级别（显示图标） */
const showLosslessIcon = computed(() => {
  const level = getQualityLevel(quality.value);
  return level === "hi-res" || level === "lossless";
});
</script>

<template>
  <SPopselect
    v-if="showQualitySwitch"
    :model-value="settings.player.songLevel"
    :options="qualityOptions"
    side="top"
    :side-offset="8"
    cover
    @update:model-value="onQualityChange"
  >
    <template #header>
      <div class="w-0 min-w-full px-2.5 pt-2 pb-1.5 border-b border-b-solid border-b-white/10">
        <div class="mb-0.5 text-sm font-medium text-cover">
          {{ t("settings.songLevel.switchTitle") }}
        </div>
        <div class="text-xs leading-snug text-cover/55">
          {{ t("settings.songLevel.switchHint") }}
        </div>
        <div v-if="quality" class="mt-2 pt-2 border-t border-t-solid border-t-white/10 text-xs">
          <QualityDetails :quality="quality" />
        </div>
      </div>
    </template>
    <template #trigger>
      <span
        class="inline-flex items-center gap-1 leading-none px-1.5 py-1.2 rounded-md border border-solid border-cover/30 cursor-pointer transition-colors hover:border-cover/60"
      >
        <IconSpLossless v-if="showLosslessIcon" class="text-[1.4em] -my-[0.4em]" />
        {{ qualityLabel }}
      </span>
    </template>
  </SPopselect>
  <SPopover v-else side="top" :side-offset="8" cover trigger="hover">
    <template #trigger>
      <span
        class="inline-flex items-center gap-1 leading-none px-1.5 py-1.2 rounded-md border border-solid border-cover/30 cursor-pointer transition-colors hover:border-cover/60"
      >
        <IconSpLossless v-if="showLosslessIcon" class="text-[1.4em] -my-[0.4em]" />
        {{ qualityLabel }}
      </span>
    </template>
    <div v-if="quality" class="min-w-48 text-xs">
      <div class="font-medium text-sm mb-2 text-cover">{{ t("quality.details") }}</div>
      <QualityDetails :quality="quality" />
    </div>
  </SPopover>
</template>

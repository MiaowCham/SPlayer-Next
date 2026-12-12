<script setup lang="ts">
import type { LyricMatchCandidate } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import { lyricVersionOffsetKey } from "@shared/utils/lyricVersion";
import { useSettingsStore } from "@/stores/settings";

const props = defineProps<{ track: Track; candidate: LyricMatchCandidate }>();
const { t } = useI18n();
const settings = useSettingsStore();
const versionKey = computed(() => lyricVersionOffsetKey(props.track, props.candidate.id));
const options = computed(() => [
  { value: "auto", label: t("settings.lyricVersionSpacing.auto") },
  { value: "original", label: t("settings.lyricVersionSpacing.original") },
  { value: "spaces", label: t("settings.lyricVersionSpacing.spaces") },
]);

/**
 * 保存当前版本的分词覆盖，跟随全局时清除覆盖
 * @param value - 选中的分词方式
 */
const selectSpacing = (value: unknown): void => {
  if (value === "original" || value === "spaces") {
    settings.lyric.lyricVersionSpacing[versionKey.value] = value;
  } else {
    delete settings.lyric.lyricVersionSpacing[versionKey.value];
  }
};
</script>

<template>
  <label v-if="candidate.content" class="flex items-center gap-2 text-sm text-on-surface-variant">
    <span class="shrink-0 whitespace-nowrap">{{ t("settings.lyricVersionSpacing.label") }}</span>
    <div class="w-32 shrink-0">
      <SSelect
        :aria-label="t('settings.lyricVersionSpacing.label')"
        :model-value="settings.lyric.lyricVersionSpacing[versionKey] ?? 'auto'"
        :options="options"
        @update:model-value="selectSpacing"
      />
    </div>
  </label>
</template>

<script setup lang="ts">
import { useThemeStore } from "@/stores/theme";
import { DEFAULT_PRIMARY } from "@/utils/color";

const { t } = useI18n();
const theme = useThemeStore();

/** 主题模式快捷选项 */
const modeOptions = [
  { value: "system" as const, labelKey: "settings.themeMode.system" },
  { value: "light" as const, labelKey: "settings.themeMode.light" },
  { value: "dark" as const, labelKey: "settings.themeMode.dark" },
];

/** 预设强调色列表 */
const PRESET_COLORS = [
  DEFAULT_PRIMARY,
  "#FF6B6B",
  "#FFA94D",
  "#FFD43B",
  "#51CF66",
  "#22B8CF",
  "#5C7CFA",
  "#CC5DE8",
];

/** 当前预览强调色 */
const previewAccent = computed(() => theme.activeColor);

/**
 * 判断色块是否处于当前选中状态
 * @param hex - 预设色值
 * @returns 是否选中
 */
const isColorActive = (hex: string): boolean => {
  if (hex === DEFAULT_PRIMARY) {
    return (
      theme.source === "default" ||
      (theme.source === "custom" && theme.customColor.toUpperCase() === hex.toUpperCase())
    );
  }
  return theme.source === "custom" && theme.customColor.toUpperCase() === hex.toUpperCase();
};

/**
 * 选择预设强调色
 * @param hex - 目标色值
 */
const selectPresetColor = (hex: string): void => {
  if (hex === DEFAULT_PRIMARY) {
    theme.setCustomColor(hex);
    theme.setSource("default");
    return;
  }
  theme.setCustomColor(hex);
  theme.setSource("custom");
};
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-6 rounded-2xl border border-solid border-outline-variant/15 bg-surface-panel p-4"
  >
    <!-- 左侧迷你界面预览 -->
    <div
      class="relative h-32 w-56 shrink-0 overflow-hidden rounded-xl border border-solid shadow-sm"
      :class="
        theme.isDark ? 'border-white/12 bg-[#16181d] text-white' : 'border-black/10 bg-[#f6f7f9]'
      "
    >
      <img
        v-if="theme.effectiveStyle === 'image' && theme.imageBackground.src"
        :src="theme.imageBackground.src"
        alt=""
        class="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
      />
      <div
        v-if="theme.effectiveStyle === 'image' && theme.imageBackground.src"
        class="pointer-events-none absolute inset-0 bg-black/45"
      />

      <div class="relative z-1 flex h-full flex-col p-2.5">
        <div class="flex flex-1 gap-2 overflow-hidden">
          <!-- 迷你侧边栏 -->
          <div
            class="flex w-13 shrink-0 flex-col gap-1.5 rounded-lg p-1.5"
            :class="theme.isDark ? 'bg-white/7' : 'bg-black/5'"
          >
            <div class="h-2.5 w-full rounded" :style="{ backgroundColor: previewAccent }" />
            <div class="h-2 w-4/5 rounded" :class="theme.isDark ? 'bg-white/18' : 'bg-black/12'" />
            <div class="h-2 w-3/5 rounded" :class="theme.isDark ? 'bg-white/14' : 'bg-black/10'" />
          </div>

          <!-- 迷你主内容 -->
          <div
            class="flex flex-1 flex-col justify-between rounded-lg p-2"
            :class="theme.isDark ? 'bg-white/5' : 'bg-white/85'"
          >
            <div class="flex items-center gap-1.5">
              <div
                class="size-6 shrink-0 rounded-md"
                :style="{ backgroundColor: previewAccent, opacity: 0.9 }"
              />
              <div class="flex flex-1 flex-col gap-1">
                <div
                  class="h-2 w-3/4 rounded"
                  :class="theme.isDark ? 'bg-white/25' : 'bg-black/20'"
                />
                <div
                  class="h-1.5 w-1/2 rounded"
                  :class="theme.isDark ? 'bg-white/14' : 'bg-black/12'"
                />
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              <div
                class="h-1.5 flex-1 rounded-full"
                :class="theme.isDark ? 'bg-white/14' : 'bg-black/10'"
              >
                <div
                  class="h-full w-2/3 rounded-full"
                  :style="{ backgroundColor: previewAccent }"
                />
              </div>
              <div
                class="size-3.5 shrink-0 rounded-full"
                :style="{ backgroundColor: previewAccent }"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 右侧快捷切换 -->
    <div class="flex min-w-52 flex-1 flex-col gap-3">
      <div>
        <div class="mb-1.5 text-xs font-medium text-on-surface-variant/80">
          {{ t("settings.appearancePreview.mode") }}
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="opt in modeOptions"
            :key="opt.value"
            type="button"
            :disabled="theme.appearanceStyle === 'image'"
            class="cursor-pointer rounded-lg border border-solid px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            :class="
              theme.mode === opt.value
                ? 'border-primary/40 bg-primary/14 text-primary'
                : 'border-outline-variant/25 bg-surface text-on-surface-variant hover:bg-on-surface/5'
            "
            @click="theme.mode = opt.value"
          >
            {{ t(opt.labelKey) }}
          </button>
        </div>
      </div>

      <div>
        <div class="mb-1.5 text-xs font-medium text-on-surface-variant/80">
          {{ t("settings.appearancePreview.accentColor") }}
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="hex in PRESET_COLORS"
            :key="hex"
            type="button"
            class="flex size-6.5 cursor-pointer items-center justify-center rounded-full border-2 border-solid transition-transform hover:scale-108"
            :class="isColorActive(hex) ? 'border-on-surface' : 'border-transparent'"
            :style="{ backgroundColor: hex }"
            :aria-label="hex"
            @click="selectPresetColor(hex)"
          >
            <IconLucideCheck v-if="isColorActive(hex)" class="size-3.5 text-white drop-shadow" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

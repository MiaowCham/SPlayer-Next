<script setup lang="ts">
import LyricDatabaseManager from "./LyricDatabaseManager.vue";

defineOptions({ inheritAttrs: false });

const { t } = useI18n();

/** 打开手动导入的歌词目录 */
const openManagedDirectory = async (): Promise<void> => {
  await window.api.lyrics.openManagedDir();
};
</script>

<template>
  <div
    class="rounded-xl bg-surface-panel border border-solid border-outline-variant/15 px-4 py-3.5 flex items-center justify-between gap-4"
  >
    <div class="min-w-0 flex-1">
      <div class="text-base">{{ t("settings.managedLyrics.label") }}</div>
      <div class="text-sm text-on-surface-variant/70 mt-0.5">
        {{ t("settings.managedLyrics.openDirectoryDescription") }}
      </div>
    </div>
    <div class="flex shrink-0 flex-wrap justify-end gap-2">
      <LyricDatabaseManager />
      <SButton variant="secondary" @click="openManagedDirectory">
        {{ t("settings.managedLyrics.openDirectoryButton") }}
      </SButton>
    </div>
  </div>
</template>

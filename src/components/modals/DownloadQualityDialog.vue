<script setup lang="ts">
import type { Track } from "@shared/types/player";
import type { QualityLevel } from "@/utils/quality";
import { buildDownloadQualityItems, useDownload } from "@/composables/useDownload";
import { useSettingsStore } from "@/stores/settings";

const props = defineProps<{
  /** 弹窗打开状态 */
  open: boolean;
  /** 待下载歌曲 */
  track: Track | null | undefined;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();

const { t } = useI18n();
const settings = useSettingsStore();
const { enqueue } = useDownload();

const selectedQuality = ref<string>("");
const dontAskAgain = ref(false);

const options = computed(() => buildDownloadQualityItems(t("download.qualityDefault")));

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    selectedQuality.value = "";
    dontAskAgain.value = false;
  },
);

/** 确认音质并加入下载队列 */
const confirm = (): void => {
  if (!props.track) return;
  if (dontAskAgain.value) {
    settings.system.download.askQualityBeforeDownload = false;
  }
  const quality = selectedQuality.value ? (selectedQuality.value as QualityLevel) : undefined;
  void enqueue(props.track, { quality });
  emit("update:open", false);
};
</script>

<template>
  <SDialog
    :open="open"
    :title="t('download.qualityDialog.title')"
    :description="
      track ? t('download.qualityDialog.description', { title: track.title }) : undefined
    "
    variant="settings"
    width="400px"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-2">
      <button
        v-for="item in options"
        :key="item.key"
        type="button"
        class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-solid px-3.5 py-2.5 text-left text-sm transition-colors"
        :class="
          selectedQuality === item.key
            ? 'border-primary/60 bg-primary/10 font-medium text-on-surface'
            : 'border-outline-variant/15 bg-surface-panel text-on-surface hover:bg-on-surface/5'
        "
        @click="selectedQuality = item.key"
      >
        <span>{{ item.label }}</span>
        <IconLucideCheck v-if="selectedQuality === item.key" class="size-4 text-primary" />
      </button>

      <SCheckbox
        v-model:checked="dontAskAgain"
        size="small"
        :label="t('download.qualityDialog.dontAskAgain')"
        class="mt-2"
      />
    </div>

    <template #footer>
      <SButton variant="secondary" @click="emit('update:open', false)">
        {{ t("common.cancel") }}
      </SButton>
      <SButton type="primary" :disabled="!track" @click="confirm">
        {{ t("download.qualityDialog.confirm") }}
      </SButton>
    </template>
  </SDialog>
</template>

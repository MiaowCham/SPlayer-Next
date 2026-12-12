<script setup lang="ts">
import { useDeviceLatencyDialog } from "@/composables/useDeviceLatencyDialog";
import { refreshDevices, switchDevice } from "@/core/player";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";

withDefaults(
  defineProps<{
    /** 是否使用封面主题 */
    cover?: boolean;
    /** 是否使用 Apple 音频隔空播放图标 */
    appleIcon?: boolean;
  }>(),
  { cover: true, appleIcon: false },
);

const { t } = useI18n();
const media = useMediaStore();
const settings = useSettingsStore();
const status = useStatusStore();
const latency = useDeviceLatencyDialog();
const open = ref(false);
const refreshing = ref(false);
const switching = ref(false);
const switchFailed = ref(false);

const lyricOffset = computed<number | null>({
  get: () => status.lyricOffsetMs,
  set: (value) => {
    if (media.track) void window.api.nowPlaying.setLyricOffset(media.track.id, value ?? 0);
  },
});

const devices = computed(() => [
  {
    id: null,
    name: t("settings.outputDevice.default"),
    defaultName: status.outputDevices.find((device) => device.isDefault)?.name,
  },
  ...status.outputDevices.map((device) => ({
    id: device.id,
    name: device.name,
    defaultName: undefined,
  })),
]);

/** 打开时刷新系统输出设备，已连接的设备沿用现有状态 */
watch(open, (value) => {
  if (!value) return;
  switchFailed.value = false;
  refreshing.value = true;
  void refreshDevices()
    .catch(() => {})
    .finally(() => {
      refreshing.value = false;
    });
});

/**
 * 切换主播放器输出设备并反馈结果
 * @param id - 选中的设备 ID，null 跟随系统
 */
const selectDevice = async (id: string | null): Promise<void> => {
  if (switching.value || refreshing.value) return;
  switching.value = true;
  switchFailed.value = false;
  try {
    await switchDevice(id);
    switchFailed.value = settings.player.outputDevice !== id;
  } catch {
    switchFailed.value = true;
  } finally {
    if (switchFailed.value) void refreshDevices().catch(() => {});
    switching.value = false;
  }
};

/** 打开当前音频输出的延迟设置 */
const openLatency = (): void => {
  open.value = false;
  latency.show();
};
</script>

<template>
  <SPopover
    v-model:open="open"
    side="top"
    align="start"
    :cover="cover"
    content-class="w-68 max-w-[90vw] p-2"
  >
    <template #trigger>
      <SButton
        v-if="cover && appleIcon"
        type="cover"
        variant="text"
        size="auto"
        circle
        class="size-10 !p-0"
        :class="open ? '!text-cover/85 hover:!text-cover' : '!text-cover/70 hover:!text-cover'"
        :aria-label="t('settings.outputDevice.label')"
        :title="t('settings.outputDevice.label')"
      >
        <IconSpAmAirplayActive v-if="open" class="size-10" />
        <IconSpAmAirplay v-else class="size-6" />
      </SButton>
      <SButton
        v-else
        :type="cover ? 'cover' : 'default'"
        variant="ghost"
        circle
        :size="cover ? 42 : 'large'"
        :class="cover ? undefined : 'text-on-surface-variant'"
        :aria-label="t('settings.outputDevice.label')"
        :title="t('settings.outputDevice.label')"
      >
        <template #icon><IconLucideAirplay /></template>
      </SButton>
    </template>
    <div
      class="px-2.5 pb-2 pt-1 text-sm font-semibold"
      :class="cover ? 'text-cover' : 'text-on-surface'"
    >
      {{ t("settings.outputDevice.label") }}
    </div>
    <div
      class="max-h-[32vh] overflow-y-auto"
      role="group"
      :aria-label="t('settings.outputDevice.label')"
    >
      <button
        v-for="device in devices"
        :key="device.id ?? 'system'"
        type="button"
        class="flex w-full min-h-10 cursor-pointer items-center gap-2.5 rounded-md border-0 bg-transparent px-2.5 py-1.5 text-left transition-colors disabled:opacity-40"
        :class="
          cover
            ? 'text-cover hover:bg-cover/15 focus-visible:bg-cover/15'
            : 'text-on-surface hover:bg-on-surface/10 focus-visible:bg-on-surface/10'
        "
        :aria-pressed="device.id === settings.player.outputDevice"
        :disabled="switching || refreshing"
        @click="selectDevice(device.id)"
      >
        <IconLucideSpeaker class="size-4 shrink-0 opacity-60" />
        <span class="min-w-0 flex-1">
          <span class="block truncate">{{ device.name }}</span>
          <span
            v-if="device.defaultName"
            class="block truncate text-xs"
            :class="cover ? 'text-cover/65' : 'text-on-surface-variant/70'"
          >
            {{ device.defaultName }}
          </span>
        </span>
        <IconLucideCheck
          v-if="device.id === settings.player.outputDevice"
          class="size-4 shrink-0"
          aria-hidden="true"
        />
      </button>
    </div>
    <p
      v-if="switchFailed"
      class="m-0 px-2.5 py-1.5 text-xs"
      :class="cover ? 'text-red-400' : 'text-red-500 dark:text-red-400'"
      role="alert"
    >
      {{ t("player.appleMenu.outputSwitchFailed") }}
    </p>
    <template v-if="media.track">
      <SDivider :class="cover ? 'my-1 !bg-cover/15' : 'my-1'" />
      <div class="flex flex-col gap-1.5 px-2.5 py-1.5">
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
            :disabled="!lyricOffset"
            @click="lyricOffset = 0"
          >
            {{ t("common.reset") }}
          </SButton>
        </div>
        <SNumberInput
          v-model="lyricOffset"
          :min="-60000"
          :max="60000"
          :step="100"
          :shift-step="10"
          :ctrl-step="1"
          size="small"
          unit="ms"
          placeholder="0"
          update-on="blur"
          :cover="cover"
          class="w-full"
        />
      </div>
    </template>
    <SDivider :class="cover ? 'my-1 !bg-cover/15' : 'my-1'" />
    <button
      type="button"
      class="flex w-full cursor-pointer items-center gap-2.5 rounded-md border-0 bg-transparent px-2.5 py-2 text-left transition-colors"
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
  </SPopover>
</template>

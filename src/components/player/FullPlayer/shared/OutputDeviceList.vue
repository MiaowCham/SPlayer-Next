<script setup lang="ts">
import { refreshDevices, switchDevice } from "@/core/player";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";

withDefaults(defineProps<{ cover?: boolean }>(), { cover: true });

const { t } = useI18n();
const settings = useSettingsStore();
const status = useStatusStore();
const refreshing = ref(false);
const switching = ref(false);
const switchFailed = ref(false);

/** 可选输出设备列表，首项为跟随系统 */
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

/** 刷新系统输出设备，已连接的设备沿用现有状态 */
const refresh = async (): Promise<void> => {
  switchFailed.value = false;
  refreshing.value = true;
  try {
    await refreshDevices();
  } catch {
    // 刷新失败保留现有列表，切换时会再次刷新
  } finally {
    refreshing.value = false;
  }
};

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

onMounted(() => {
  void refresh();
});

defineExpose({ refresh });
</script>

<template>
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
</template>

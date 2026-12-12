<script setup lang="ts">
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
const open = ref(false);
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
        class="size-9 !p-0 hover:!bg-transparent"
        :class="open ? '!text-cover/85' : '!text-cover/70'"
        :aria-label="t('settings.outputDevice.label')"
        :title="t('settings.outputDevice.label')"
      >
        <IconSpAmAirplayOfficial class="size-4.5" />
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
    <OutputDeviceList :cover="cover" />
    <SDivider :class="cover ? 'my-1 !bg-cover/15' : 'my-1'" />
    <div class="px-2.5 py-1.5">
      <LyricDelayPanel :cover="cover" @request-close="open = false" />
    </div>
  </SPopover>
</template>

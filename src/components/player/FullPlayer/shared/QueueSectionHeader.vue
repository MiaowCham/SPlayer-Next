<script setup lang="ts">
/** 队列面板分区标题：主标题 + 清除操作或来源说明 */
interface QueueSectionHeaderProps {
  /** 分区主标题 */
  title: string;
  /** 次要说明，继续播放展示来源 */
  subtitle?: string;
  /** 次要操作文案，为空时不渲染按钮 */
  actionLabel?: string;
  /** 尺寸与配色：播放页用 panel，气泡用小号 compact */
  size?: "panel" | "compact";
}

const props = withDefaults(defineProps<QueueSectionHeaderProps>(), {
  subtitle: "",
  actionLabel: "",
  size: "panel",
});

const emit = defineEmits<{ action: [] }>();

/** 根容器样式，保证 Tailwind 能静态收集完整类名 */
const rootClass = computed(() =>
  props.size === "compact"
    ? "flex h-14 flex-col justify-center gap-0.5 pl-3 pr-24"
    : "flex h-[76px] flex-col justify-center gap-0.5 pl-3.5 pr-36",
);

/** 标题样式 */
const titleClass = computed(() =>
  props.size === "compact"
    ? "truncate text-base font-semibold leading-tight"
    : "m-0 truncate text-xl font-semibold leading-tight",
);

/** 次要操作与说明的文字样式 */
const mutedClass = computed(() =>
  props.size === "compact"
    ? "text-xs text-on-surface-variant transition-colors duration-150 hover:text-on-surface"
    : "text-sm text-cover/55 transition-colors duration-150 hover:text-cover",
);
</script>

<template>
  <div :class="rootClass">
    <h2 :class="titleClass">{{ title }}</h2>
    <button
      v-if="actionLabel"
      type="button"
      :class="['pointer-events-auto w-fit border-0 bg-transparent p-0 cursor-pointer', mutedClass]"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </button>
    <span v-else-if="subtitle" :class="['truncate', mutedClass]">{{ subtitle }}</span>
  </div>
</template>

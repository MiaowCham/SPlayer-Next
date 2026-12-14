<script setup lang="ts">
export interface SNumberInputProps {
  id?: string;
  modelValue?: number | null;
  placeholder?: string;
  disabled?: boolean;
  round?: boolean;
  min?: number;
  max?: number;
  step?: number;
  /** 按住 Alt 点击步进按钮的步长 */
  altStep?: number;
  /** 按住 Shift 点击步进按钮的步长 */
  shiftStep?: number;
  /** 按住 Ctrl 点击步进按钮的步长 */
  ctrlStep?: number;
  /** 单位后缀 */
  unit?: string;
  size?: "small" | "medium" | "large";
  status?: "default" | "error";
  /** 封面主题模式 */
  cover?: boolean;
  /** 更新时机：input 立即更新；blur 在失焦或回车时提交 */
  updateOn?: "input" | "blur";
}

const props = withDefaults(defineProps<SNumberInputProps>(), {
  modelValue: null,
  placeholder: "",
  disabled: false,
  round: false,
  size: "medium",
  status: "default",
  cover: false,
  updateOn: "input",
});

const emit = defineEmits<{
  "update:modelValue": [value: number | null];
  focus: [];
  blur: [];
}>();

const isFocused = ref(false);
const draftValue = ref<number | null>(props.modelValue);

const sizeClasses = computed(() => {
  if (props.size === "small") return "h-7 text-xs";
  if (props.size === "large") return "h-10 text-base";
  return "h-8.5 text-sm";
});

/** 步进按钮尺寸（与高度相同，呈正方形） */
const stepperClass = computed(() => {
  if (props.size === "small") return "w-7";
  if (props.size === "large") return "w-10";
  return "w-8.5";
});

/** NumberField modelValue 是 number；null/undefined 走 undefined 让组件内部判断 */
const displayValue = computed(() =>
  props.updateOn === "blur" ? draftValue.value : props.modelValue,
);
const innerValue = computed<number | undefined>(() =>
  displayValue.value == null ? undefined : displayValue.value,
);

watch(
  () => props.modelValue,
  (value) => {
    if (props.updateOn === "input" || !isFocused.value) draftValue.value = value;
  },
);

/**
 * 同步 NumberField 的值，清空时归一为 null
 * @param value - NumberField 输出的数值
 */
const onUpdate = (value: number | undefined): void => {
  const next = value ?? null;
  if (props.updateOn === "blur") {
    draftValue.value = next;
    return;
  }
  emit("update:modelValue", next);
};

/** 失焦或回车时提交草稿值，支持清空为 null */
const commitValue = (): void => {
  if (draftValue.value !== props.modelValue) {
    emit("update:modelValue", draftValue.value);
  }
};

const rollbackValue = (): void => {
  draftValue.value = props.modelValue;
};

const handleBlur = (): void => {
  isFocused.value = false;
  if (props.updateOn === "blur") commitValue();
  emit("blur");
};

const handleEnter = (event: KeyboardEvent): void => {
  if (props.updateOn !== "blur") return;
  commitValue();
  (event.currentTarget as HTMLInputElement).blur();
};

const handleEscape = (event: KeyboardEvent): void => {
  if (props.updateOn !== "blur") return;
  rollbackValue();
  (event.currentTarget as HTMLInputElement).blur();
};

const commitAfterStep = (): void => {
  if (props.updateOn === "blur") void nextTick(commitValue);
};

const hasModifierStep = computed(
  () =>
    props.altStep !== undefined || props.shiftStep !== undefined || props.ctrlStep !== undefined,
);
const isDecrementDisabled = computed(
  () => props.disabled || (props.min !== undefined && (displayValue.value ?? 0) <= props.min),
);
const isIncrementDisabled = computed(
  () => props.disabled || (props.max !== undefined && (displayValue.value ?? 0) >= props.max),
);

/**
 * 计算按住组合键时的步长
 * @param event - 点击事件
 * @returns 实际步长
 */
const resolveStep = (event: MouseEvent): number => {
  if (event.altKey && props.altStep !== undefined) return props.altStep;
  if (event.shiftKey && props.shiftStep !== undefined) return props.shiftStep;
  if (event.ctrlKey && props.ctrlStep !== undefined) return props.ctrlStep;
  return props.step ?? 1;
};

/**
 * 按当前组合键步长增减数值
 * @param direction - 步进方向（1 增加，-1 减少）
 * @param event - 点击事件
 */
const stepBy = (direction: 1 | -1, event: MouseEvent): void => {
  if (props.disabled) return;
  const step = resolveStep(event);
  const base = displayValue.value ?? 0;
  let next = Math.round((base + direction * step) * 1e9) / 1e9;
  if (props.min !== undefined) next = Math.max(props.min, next);
  if (props.max !== undefined) next = Math.min(props.max, next);
  if (props.updateOn === "blur") {
    draftValue.value = next;
    commitValue();
  } else {
    emit("update:modelValue", next);
  }
};
</script>

<template>
  <NumberFieldRoot
    :id="id"
    :model-value="innerValue"
    :min="min"
    :max="max"
    :step="hasModifierStep ? 1 : (step ?? 1)"
    :disabled="disabled"
    :format-options="{ useGrouping: false }"
    class="inline-flex items-center border border-solid overflow-hidden transition-[border-color,box-shadow,background-color,width,opacity] duration-250"
    :class="[
      sizeClasses,
      cover ? 'text-cover' : 'text-on-surface',
      round ? 'rounded-full' : 'rounded-lg',
      status === 'error'
        ? isFocused
          ? 'bg-on-surface/8 border-red-500 ring-2 ring-red-500/20'
          : 'bg-on-surface/3 border-red-500/60 hover:bg-on-surface/10'
        : cover
          ? isFocused
            ? 'bg-cover/15 border-cover/60 ring-2 ring-cover/20'
            : 'bg-cover/8 border-cover/30 hover:bg-cover/15 hover:border-cover/45'
          : isFocused
            ? 'bg-on-surface/8 border-primary ring-2 ring-primary/20'
            : 'bg-on-surface/3 border-on-surface/15 hover:bg-on-surface/10 hover:border-on-surface/25',
      disabled ? 'opacity-50 cursor-not-allowed' : '',
    ]"
    @update:model-value="onUpdate"
  >
    <button
      v-if="hasModifierStep"
      type="button"
      :disabled="isDecrementDisabled"
      :class="[
        stepperClass,
        'h-full inline-flex items-center justify-center shrink-0 bg-transparent border-none outline-none cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent',
        cover
          ? 'text-cover/70 hover:text-cover hover:bg-cover/10 disabled:hover:text-cover/70'
          : 'text-on-surface-variant/70 hover:text-on-surface hover:bg-on-surface/8 disabled:hover:text-on-surface-variant/70',
      ]"
      @click="stepBy(-1, $event)"
    >
      <IconLucideMinus class="size-3.5" />
    </button>
    <NumberFieldDecrement
      v-else
      :class="[
        stepperClass,
        'h-full inline-flex items-center justify-center shrink-0 bg-transparent border-none outline-none cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent',
        cover
          ? 'text-cover/70 hover:text-cover hover:bg-cover/10 disabled:hover:text-cover/70'
          : 'text-on-surface-variant/70 hover:text-on-surface hover:bg-on-surface/8 disabled:hover:text-on-surface-variant/70',
      ]"
      @click="commitAfterStep"
    >
      <IconLucideMinus class="size-3.5" />
    </NumberFieldDecrement>
    <slot name="prefix" />
    <!-- 中：输入 -->
    <NumberFieldInput
      :placeholder="placeholder"
      class="flex-1 min-w-0 h-full px-1 bg-transparent outline-none border-none shadow-none text-center disabled:cursor-not-allowed"
      :class="
        cover
          ? 'text-cover placeholder:text-cover/40 !selection:bg-cover/35 !selection:text-cover'
          : 'text-on-surface placeholder:text-on-surface-variant/40'
      "
      @focus="
        isFocused = true;
        emit('focus');
      "
      @blur="handleBlur()"
      @keydown.enter="handleEnter"
      @keydown.esc="handleEscape"
    />

    <slot name="suffix" />
    <span
      v-if="unit"
      class="text-xs mr-1"
      :class="cover ? 'text-cover/60' : 'text-on-surface-variant/60'"
    >
      {{ unit }}
    </span>
    <button
      v-if="hasModifierStep"
      type="button"
      :disabled="isIncrementDisabled"
      :class="[
        stepperClass,
        'h-full inline-flex items-center justify-center shrink-0 bg-transparent border-none outline-none cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent',
        cover
          ? 'text-cover/70 hover:text-cover hover:bg-cover/10 disabled:hover:text-cover/70'
          : 'text-on-surface-variant/70 hover:text-on-surface hover:bg-on-surface/8 disabled:hover:text-on-surface-variant/70',
      ]"
      @click="stepBy(1, $event)"
    >
      <IconLucidePlus class="size-3.5" />
    </button>
    <NumberFieldIncrement
      v-else
      :class="[
        stepperClass,
        'h-full inline-flex items-center justify-center shrink-0 bg-transparent border-none outline-none cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent',
        cover
          ? 'text-cover/70 hover:text-cover hover:bg-cover/10 disabled:hover:text-cover/70'
          : 'text-on-surface-variant/70 hover:text-on-surface hover:bg-on-surface/8 disabled:hover:text-on-surface-variant/70',
      ]"
      @click="commitAfterStep"
    >
      <IconLucidePlus class="size-3.5" />
    </NumberFieldIncrement>
  </NumberFieldRoot>
</template>

<script setup lang="ts">
import type { Component } from "vue";
import { usePopupZIndex } from "@/composables/useZIndex";

export interface DropdownMenuItem {
  /** 唯一标识 */
  key: string;
  /** 显示文本 */
  label: string;
  /** 图标组件 */
  icon?: Component;
  /** 是否禁用 */
  disabled?: boolean;
  /** 是否显示 */
  show?: boolean;
  /** 分割线：在此项上方显示分割线 */
  separator?: boolean;
  /** 在快捷操作区优先显示 */
  featured?: boolean;
  /** 子菜单 */
  children?: DropdownMenuItem[];
}

const props = withDefaults(
  defineProps<{
    /** 菜单项列表 */
    items: DropdownMenuItem[];
    /** 弹出位置 */
    side?: "top" | "right" | "bottom" | "left";
    /** 对齐方式 */
    align?: "start" | "center" | "end";
    /** 与触发元素的距离（px） */
    sideOffset?: number;
    /** 封面主题模式 */
    cover?: boolean;
    /** 使用不透明面板和横排快捷操作 */
    actionPanel?: boolean;
    /** 触发器自定义类名 */
    triggerClass?: string;
  }>(),
  {
    side: "bottom",
    align: "center",
    sideOffset: 4,
    cover: false,
  },
);

const emit = defineEmits<{
  select: [key: string];
}>();

const { zIndex, onOpenChange } = usePopupZIndex();

/** 显示的项 */
const visibleItems = computed(() =>
  props.items
    .map((item) => {
      if (item.children) {
        return { ...item, children: item.children.filter((child) => child.show !== false) };
      }
      return item;
    })
    .filter((item) => item.show !== false && (item.children?.length ?? 1) > 0),
);

const featuredCount = computed(() =>
  props.actionPanel ? visibleItems.value.filter((item) => item.featured).length : 0,
);
const orderedItems = computed(() =>
  featuredCount.value
    ? [
        ...visibleItems.value.filter((item) => item.featured),
        ...visibleItems.value.filter((item) => !item.featured),
      ]
    : visibleItems.value,
);

/**
 * 派发菜单操作
 * @param item - 被选中的菜单项
 */
const handleSelect = (item: DropdownMenuItem): void => {
  if (item.disabled) return;
  emit("select", item.key);
};

/** 内容区域样式 */
const contentClass = computed(() =>
  [
    "min-w-32 rounded-lg shadow-lg p-1 text-sm data-[state=open]:animate-popover-in data-[state=closed]:animate-popover-out",
    props.cover
      ? "bg-black/55 backdrop-blur-xl backdrop-saturate-160 border border-solid border-white/10"
      : props.actionPanel
        ? "bg-surface-bright border border-solid border-on-surface/10"
        : "bg-surface-bright",
  ].join(" "),
);

/** 菜单项样式 */
const menuItemClass = computed(() =>
  [
    "flex items-center gap-2 px-2 py-1.5 rounded-md outline-none select-none cursor-pointer data-[disabled]:opacity-40 data-[disabled]:pointer-events-none",
    props.cover
      ? "text-cover data-[highlighted]:bg-cover/15"
      : "text-on-surface data-[highlighted]:bg-on-surface/12",
  ].join(" "),
);

/**
 * 在操作面板中区分横排快捷项和整行命令
 * @param item - 需要排版的菜单项
 * @returns 对应的操作面板样式
 */
const actionItemClass = (item: DropdownMenuItem): string | undefined => {
  if (!props.actionPanel) return;
  return item.featured
    ? "h-17 min-w-0 flex-col justify-center gap-1.5 px-1 text-center text-xs"
    : "col-span-full min-h-8 px-2.5";
};
</script>

<template>
  <DropdownMenuRoot @update:open="onOpenChange">
    <DropdownMenuTrigger as="div" :class="['inline-flex', triggerClass]">
      <slot name="trigger" />
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <DropdownMenuContent
        :side="side"
        :align="align"
        :side-offset="sideOffset"
        :avoid-collisions="true"
        :collision-padding="12"
        :style="{
          zIndex,
          gridTemplateColumns: actionPanel
            ? `repeat(${featuredCount || 1}, minmax(0, 1fr))`
            : undefined,
        }"
        :class="[
          contentClass,
          actionPanel &&
            'grid w-[min(17.5rem,calc(100vw-1.5rem))] max-h-[var(--reka-dropdown-menu-content-available-height)] overflow-y-auto rounded-xl p-2',
        ]"
      >
        <template v-for="(item, index) in orderedItems" :key="item.key">
          <SDivider
            v-if="index > 0 && ((item.separator && !item.featured) || index === featuredCount)"
            class="col-span-full mx-1.5 my-1"
            :class="cover && '!bg-cover/15'"
          />
          <!-- 子菜单 -->
          <DropdownMenuSub v-if="item.children">
            <DropdownMenuSubTrigger
              :disabled="item.disabled"
              :class="[menuItemClass, actionItemClass(item), item.featured && 'relative']"
            >
              <component
                :is="item.icon"
                v-if="item.icon"
                :class="item.featured ? 'size-5 shrink-0' : 'size-3.5 opacity-60 shrink-0'"
              />
              <span :class="item.featured ? 'line-clamp-2 leading-tight' : 'flex-1'">
                {{ item.label }}
              </span>
              <IconLucideChevronRight
                :class="
                  item.featured
                    ? 'absolute right-1.5 top-1.5 size-3 opacity-45'
                    : 'size-3 opacity-40 shrink-0'
                "
              />
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent
                :side-offset="4"
                :avoid-collisions="true"
                :collision-padding="12"
                :style="{ zIndex }"
                :class="[contentClass, 'max-h-60 overflow-y-auto']"
              >
                <template v-for="(child, childIndex) in item.children" :key="child.key">
                  <SDivider
                    v-if="child.separator && childIndex > 0"
                    class="mx-1.5 my-0.5"
                    :class="cover && '!bg-cover/15'"
                  />
                  <DropdownMenuItem
                    :disabled="child.disabled"
                    :class="menuItemClass"
                    @select="handleSelect(child)"
                  >
                    <component
                      :is="child.icon"
                      v-if="child.icon"
                      class="size-3.5 opacity-60 shrink-0"
                    />
                    <span>{{ child.label }}</span>
                  </DropdownMenuItem>
                </template>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
          <!-- 普通菜单项 -->
          <DropdownMenuItem
            v-else
            :disabled="item.disabled"
            :class="[menuItemClass, actionItemClass(item)]"
            @select="handleSelect(item)"
          >
            <component
              :is="item.icon"
              v-if="item.icon"
              :class="item.featured ? 'size-5 shrink-0' : 'size-3.5 opacity-60 shrink-0'"
            />
            <span :class="item.featured ? 'line-clamp-2 leading-tight' : undefined">
              {{ item.label }}
            </span>
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

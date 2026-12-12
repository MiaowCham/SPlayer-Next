<script setup lang="ts">
import type { DropdownMenuItem } from "./SDropdownMenu.vue";
import { usePopupZIndex } from "@/composables/useZIndex";

const props = withDefaults(
  defineProps<{
    /** 菜单项列表 */
    items: DropdownMenuItem[];
    /** 对齐方式 */
    alignOffset?: number;
    /** 封面主题模式 */
    cover?: boolean;
  }>(),
  {
    alignOffset: 0,
    cover: false,
  },
);

/** 选择菜单项事件 */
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

/** 选择菜单项 */
const handleSelect = (item: DropdownMenuItem): void => {
  if (item.disabled) return;
  emit("select", item.key);
};

/** 内容区域样式 */
const contentClass = computed(() =>
  [
    "min-w-32 max-w-52 rounded-lg shadow-lg p-1 text-sm data-[state=open]:animate-popover-in data-[state=closed]:animate-popover-out",
    props.cover
      ? "bg-black/55 backdrop-blur-xl backdrop-saturate-160 border border-solid border-white/10"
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
</script>

<template>
  <ContextMenuRoot @update:open="onOpenChange">
    <ContextMenuTrigger as="div" class="contents">
      <slot />
    </ContextMenuTrigger>

    <ContextMenuPortal>
      <ContextMenuContent
        :align-offset="alignOffset"
        :avoid-collisions="true"
        :collision-padding="12"
        :style="{ zIndex }"
        :class="contentClass"
      >
        <slot name="header" />
        <SDivider v-if="$slots.header" class="mx-1.5 my-0.5" :class="cover && '!bg-cover/15'" />
        <template v-for="(item, index) in visibleItems" :key="item.key">
          <SDivider
            v-if="item.separator && index > 0"
            class="mx-1.5 my-0.5"
            :class="cover && '!bg-cover/15'"
          />
          <!-- 子菜单 -->
          <ContextMenuSub v-if="item.children">
            <ContextMenuSubTrigger :disabled="item.disabled" :class="menuItemClass">
              <component :is="item.icon" v-if="item.icon" class="size-3.5 opacity-60 shrink-0" />
              <span class="flex-1">{{ item.label }}</span>
              <IconLucideChevronRight class="size-3 opacity-40 shrink-0" />
            </ContextMenuSubTrigger>
            <ContextMenuPortal>
              <ContextMenuSubContent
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
                  <ContextMenuItem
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
                  </ContextMenuItem>
                </template>
              </ContextMenuSubContent>
            </ContextMenuPortal>
          </ContextMenuSub>
          <!-- 普通菜单项 -->
          <ContextMenuItem
            v-else
            :disabled="item.disabled"
            :class="menuItemClass"
            @select="handleSelect(item)"
          >
            <component :is="item.icon" v-if="item.icon" class="size-3.5 opacity-60 shrink-0" />
            <span>{{ item.label }}</span>
          </ContextMenuItem>
        </template>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

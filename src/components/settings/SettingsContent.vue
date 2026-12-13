<script setup lang="ts">
import type { SettingSection } from "@/types/settings-schema";
import { getSettingEntries } from "@/settings/navigation";
import { settingsSchema } from "@/settings/schema";
import { isInlineSection, visibleSectionItems } from "@/settings/sectionLayout";
import { useSettingsDialog } from "@/settings/useSettingsDialog";
import { useSettingsStore } from "@/stores/settings";
import { openExternal } from "@/utils/url";
import { REPO_URL, REPO_NAME, APP_VERSION, IS_APPX } from "@/utils/config";

const { open, initialCategory, initialHighlight, rememberCategory } = useSettingsDialog();

/** 旧版设置分类到合并后分类的映射 */
const LEGACY_CATEGORY_MAP: Record<string, string> = {
  download: "storageDownload",
  localCache: "storageDownload",
  hotkeys: "servicesMore",
  services: "servicesMore",
  other: "servicesMore",
};

/**
 * 解析兼容旧入口的分类 ID
 * @param categoryId - 请求的分类 ID
 * @returns 当前有效分类 ID
 */
const resolveCategoryId = (categoryId: string): string =>
  LEGACY_CATEGORY_MAP[categoryId] ?? categoryId;

// 同步后端配置
useSettingsStore().syncSystem();
const { t } = useI18n();

const activeId = ref(resolveCategoryId(initialCategory.value));
const highlightKey = ref<string>();
const scrollRef = ref<HTMLElement>();
const scrolled = ref(false);
const isSearchActive = ref(false);
const sectionPath = shallowRef<SettingSection[]>([]);
const activeCategory = computed(() =>
  settingsSchema.find((category) => category.id === activeId.value),
);
const activeSection = computed(() => sectionPath.value.at(-1));
const categoryItems = computed(
  () => activeCategory.value?.items?.filter((item) => !item.visible || item.visible()) ?? [],
);
const childSections = computed(
  () =>
    (activeSection.value ? activeSection.value.sections : activeCategory.value?.sections)?.filter(
      (section) => !section.visible || section.visible(),
    ) ?? [],
);

/** 将子分区按 group 连续分桶，保留原有排列顺序 */
const groupedChildSections = computed(() => {
  const buckets: { group?: string; sections: SettingSection[] }[] = [];
  for (const section of childSections.value) {
    const last = buckets.at(-1);
    if (last && last.group === section.group) {
      last.sections.push(section);
    } else {
      buckets.push({ group: section.group, sections: [section] });
    }
  }
  return buckets;
});
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * 切到分类首页并记忆侧栏选择
 * @param id - 分类 ID
 */
const onCategorySelect = (id: string): void => {
  activeId.value = id;
  rememberCategory(id);
  openSection([]);
};

/**
 * 切换分区，沿面包屑逐级返回
 * @param path - 从分类开始的分区路径
 */
const openSection = (path: SettingSection[]): void => {
  sectionPath.value = path;
  highlightKey.value = undefined;
  clearTimeout(highlightTimer);
  scrollRef.value?.scrollTo({ top: 0 });
  scrolled.value = false;
};

/**
 * 跟踪内容区滚动状态，驱动顶部渐变遮罩
 */
const onScroll = (): void => {
  scrolled.value = (scrollRef.value?.scrollTop ?? 0) > 2;
};

/**
 * 打开设置所在的分区，兼容旧分类入口和折叠的父控件
 * @param categoryId - 请求定位的分类 ID
 * @param itemKey - 设置项 ID
 */
const onSearchSelect = async (categoryId: string, itemKey: string): Promise<void> => {
  const resolvedId = resolveCategoryId(categoryId);
  const categories = [...settingsSchema].sort(
    (a, b) => Number(b.id === resolvedId) - Number(a.id === resolvedId),
  );
  for (const category of categories) {
    const entry = Array.from(getSettingEntries(category)).find(({ item }) => item.key === itemKey);
    if (!entry) continue;
    activeId.value = category.id;
    const target = entry.sections.at(-1);
    openSection(target && isInlineSection(target) ? entry.sections.slice(0, -1) : entry.sections);
    highlightKey.value = itemKey;
    await nextTick();
    if (highlightKey.value !== itemKey) return;
    const keys = [itemKey, ...entry.parents.map((item) => item.key).reverse()];
    const element = keys.map((key) => document.getElementById(`setting-${key}`)).find(Boolean);
    if (element) highlightKey.value = element.id.slice("setting-".length);
    element?.scrollIntoView({ block: "center", behavior: "smooth" });
    highlightTimer = setTimeout(() => (highlightKey.value = undefined), 2500);
    return;
  }
  onCategorySelect(resolvedId);
};

/** 从应用入口打开设置时恢复分类或定位指定控件 */
const applyInitialTarget = (): void => {
  const resolvedId = resolveCategoryId(initialCategory.value);
  const categoryId = settingsSchema.some(({ id }) => id === resolvedId) ? resolvedId : "general";
  if (initialHighlight.value) {
    void onSearchSelect(categoryId, initialHighlight.value);
    return;
  }
  activeId.value = categoryId;
  openSection([]);
};

onBeforeUnmount(() => clearTimeout(highlightTimer));
watch(
  [open, initialCategory, initialHighlight],
  ([isOpen]) => {
    if (isOpen) applyInitialTarget();
  },
  { flush: "post", immediate: true },
);
</script>

<template>
  <div class="flex h-full overflow-hidden">
    <!-- 左侧 -->
    <div class="w-70 shrink-0 flex flex-col bg-surface-panel p-5">
      <h2 class="text-2xl font-bold mb-1 px-1">{{ t("settings.title") }}</h2>
      <p class="text-sm text-on-surface-variant/80 mb-5 px-1">{{ t("settings.subtitle") }}</p>

      <!-- 搜索 -->
      <SettingsSearch
        class="mb-4"
        @select="onSearchSelect"
        @active-change="isSearchActive = $event"
      />

      <!-- 菜单 -->
      <Transition name="fade">
        <div
          v-show="!isSearchActive"
          class="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] -mr-5 pr-5"
        >
          <SettingsMenu
            :categories="settingsSchema"
            :active-id="activeId"
            @select="onCategorySelect"
          />
        </div>
      </Transition>

      <!-- 底部 -->
      <div class="shrink-0 mt-auto pt-4 px-1 flex items-center gap-1">
        <SButton variant="text" size="tiny" @click="openExternal(REPO_URL)">
          <template #icon><IconLucideGithub /></template>
          {{ REPO_NAME }}
        </SButton>
        <STag size="tiny">v{{ APP_VERSION }}</STag>
        <STag v-if="IS_APPX" size="tiny">{{ t("settings.storeVersion") }}</STag>
      </div>
    </div>

    <!-- 右侧 -->
    <div class="flex-1 min-w-0 flex flex-col bg-surface">
      <div v-if="activeCategory" class="shrink-0 px-8 pt-6 pb-3">
        <nav class="flex flex-wrap items-center gap-1.5 px-1 text-lg font-semibold">
          <span
            v-if="!sectionPath.length"
            class="flex items-center gap-2 text-on-surface"
            aria-current="page"
          >
            {{ t(`settings.group.${activeCategory.id}`) }}
          </span>
          <button
            v-else
            type="button"
            class="cursor-pointer border-0 bg-transparent p-0 font-semibold text-on-surface-variant/65 transition-colors hover:text-on-surface"
            @click="openSection([])"
          >
            {{ t(`settings.group.${activeCategory.id}`) }}
          </button>
          <template v-for="(section, index) in sectionPath" :key="section.id">
            <IconLucideChevronRight
              class="size-4.5 shrink-0"
              :class="
                index === sectionPath.length - 1 ? 'text-primary' : 'text-on-surface-variant/60'
              "
            />
            <button
              v-if="index < sectionPath.length - 1"
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 font-semibold text-on-surface-variant/65 transition-colors hover:text-on-surface"
              @click="openSection(sectionPath.slice(0, index + 1))"
            >
              {{ t(`settings.section.${section.id}`) }}
            </button>
            <span v-else class="flex items-center gap-2 text-on-surface" aria-current="page">
              {{ t(`settings.section.${section.id}`) }}
              <STag v-if="section.tag" :type="section.tag.type ?? 'primary'">
                {{ section.tag.text }}
              </STag>
            </span>
          </template>
        </nav>
      </div>
      <div class="relative flex-1 min-h-0">
        <div
          v-show="scrolled"
          class="pointer-events-none absolute inset-x-0 -top-px z-20 h-7 bg-gradient-to-b from-surface to-surface/0"
          aria-hidden="true"
        />
        <div
          ref="scrollRef"
          class="h-full overflow-y-auto [scrollbar-gutter:stable] px-8 pb-6"
          @scroll.passive="onScroll"
        >
          <div
            v-if="activeCategory"
            :key="`${activeCategory.id}:${activeSection?.id ?? ''}`"
            class="animate-fade-in"
            :class="!sectionPath.length && 'pt-2'"
          >
            <SettingsSection
              v-if="activeSection?.items.length"
              :key="activeSection.id"
              :section="activeSection"
              :highlight-key="highlightKey"
              hide-header
            />
            <component
              :is="activeCategory.component"
              v-if="!activeSection && activeCategory.component"
              :highlight-key="highlightKey"
            />
            <component
              :is="activeCategory.headerComponent"
              v-if="!activeSection && !activeCategory.component && activeCategory.headerComponent"
              class="mb-5"
            />
            <div
              v-if="!activeSection && !activeCategory.component && categoryItems.length"
              class="mb-5 flex flex-col gap-2.5"
            >
              <SettingsItem
                v-for="item in categoryItems"
                :key="item.key"
                :item="item"
                :icon="item.icon"
                :highlight-key="highlightKey"
              />
            </div>
            <div
              v-if="groupedChildSections.length && (activeSection || !activeCategory.component)"
              :class="activeSection?.items.length ? 'mt-4' : ''"
            >
              <div
                v-for="(bucket, bucketIndex) in groupedChildSections"
                :key="`${bucket.group ?? 'nogroup'}:${bucketIndex}`"
                class="mt-6 first:mt-0"
              >
                <h4
                  v-if="bucket.group"
                  class="px-1 mb-2.5 text-xs font-medium text-on-surface-variant/70"
                >
                  {{ t(bucket.group) }}
                </h4>
                <div class="flex flex-col gap-2.5">
                  <template v-for="section in bucket.sections" :key="section.id">
                    <template v-if="isInlineSection(section)">
                      <SettingsItem
                        v-for="item in visibleSectionItems(section)"
                        :key="item.key"
                        :item="item"
                        :icon="section.icon"
                        :highlight-key="highlightKey"
                      />
                    </template>
                    <button
                      v-else
                      type="button"
                      class="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-solid border-outline-variant/15 bg-surface-panel px-4 py-3.5 text-left text-base font-medium text-on-surface transition-all duration-200 hover:bg-on-surface/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                      @click="openSection([...sectionPath, section])"
                    >
                      <component
                        :is="section.icon"
                        v-if="section.icon"
                        class="size-5 shrink-0 text-on-surface-variant"
                      />
                      <span class="flex-1 min-w-0">
                        <span class="block truncate">
                          {{ t(`settings.section.${section.id}`) }}
                        </span>
                        <span
                          v-if="section.descriptionKey"
                          class="mt-0.5 block truncate text-xs font-normal text-on-surface-variant/70"
                        >
                          {{ t(section.descriptionKey) }}
                        </span>
                      </span>
                      <STag v-if="section.tag" :type="section.tag.type ?? 'primary'">
                        {{ section.tag.text }}
                      </STag>
                      <IconLucideChevronRight class="size-4 shrink-0 text-on-surface-variant/65" />
                    </button>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

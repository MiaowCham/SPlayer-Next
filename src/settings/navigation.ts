import type { SettingCategory, SettingItem, SettingSection } from "@/types/settings-schema";

interface SettingEntry {
  item: SettingItem;
  sections: SettingSection[];
  parents: SettingItem[];
}

/**
 * 枚举带分区路径的设置控件，供搜索和外部定位共用
 * @param category - 当前分类
 * @returns 可见控件及其分区和父控件路径
 */
export function* getSettingEntries(category: SettingCategory): Generator<SettingEntry> {
  if (category.items?.length) yield* walkItems(category.items, [], []);
  yield* walkSections(category.sections ?? [], []);
}

/**
 * 枚举当前层级及下级分区
 * @param sections - 当前层的分区
 * @param ancestors - 已经过的分区
 * @returns 带分区路径的控件
 */
function* walkSections(
  sections: SettingSection[],
  ancestors: SettingSection[],
): Generator<SettingEntry> {
  for (const section of sections) {
    if (section.visible && !section.visible()) continue;
    const path = [...ancestors, section];
    yield* walkItems(section.items, path, []);
    yield* walkSections(section.sections ?? [], path);
  }
}

/**
 * 枚举控件及其条件子项，保留定位时可用的父控件
 * @param items - 当前层的控件
 * @param sections - 控件所属分区路径
 * @param parents - 父控件路径
 * @returns 带导航信息的控件
 */
function* walkItems(
  items: SettingItem[],
  sections: SettingSection[],
  parents: SettingItem[],
): Generator<SettingEntry> {
  for (const item of items) {
    if (item.visible && !item.visible()) continue;
    yield { item, sections, parents };
    if (item.children) yield* walkItems(item.children, sections, [...parents, item]);
  }
}

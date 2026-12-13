import type { SettingItem, SettingSection } from "@/types/settings-schema";

/**
 * 过滤分区的可见顶层设置项
 * @param section - 设置分区
 * @returns 当前可见的设置项
 */
export function visibleSectionItems(section: SettingSection): SettingItem[] {
  return section.items.filter((item) => !item.visible || item.visible());
}

/**
 * 判断分区是否内联在当前页面展示：没有下级分区、顶层可见项不超过两个且不含整行自定义控件
 * @param section - 设置分区
 * @returns 是否内联展示
 */
export function isInlineSection(section: SettingSection): boolean {
  if (section.sections?.length) return false;
  const items = visibleSectionItems(section);
  if (!items.length || items.length > 2) return false;
  return items.every((item) => !(item.type === "custom" && item.fullWidth));
}

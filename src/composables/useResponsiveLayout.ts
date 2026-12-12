import { useSettingsStore } from "@/stores/settings";

/** 内容区进入紧凑布局的视口宽度 */
const COMPACT_QUERY = "(max-width: 1023.98px)";
/** 侧栏自动折叠的视口宽度 */
const SIDEBAR_QUERY = "(max-width: 1199.98px)";

/** 窄窗口下临时悬浮展开侧栏开关（全局共享） */
const sidebarOverlayOpen = ref(false);

/**
 * 应用级响应式布局状态
 * @returns 紧凑布局标记与侧栏有效折叠及悬浮展开控制
 */
export const useResponsiveLayout = () => {
  const settings = useSettingsStore();
  const isCompact = useMediaQuery(COMPACT_QUERY);
  const isNarrow = useMediaQuery(SIDEBAR_QUERY);

  /** 窄窗口强制折叠侧栏，避免主内容区被持续挤压 */
  const sidebarCollapsed = computed(() => settings.appearance.sidebarCollapsed || isNarrow.value);
  /** 窄窗口下以悬浮层形式展开侧栏 */
  const sidebarExpandedInOverlay = computed(() => isNarrow.value && sidebarOverlayOpen.value);

  watch(isNarrow, (narrow) => {
    if (!narrow) sidebarOverlayOpen.value = false;
  });

  /** 切换窄窗口悬浮侧栏 */
  const toggleSidebarOverlay = (): void => {
    if (!isNarrow.value) return;
    sidebarOverlayOpen.value = !sidebarOverlayOpen.value;
  };

  /** 收起窄窗口悬浮侧栏 */
  const closeSidebarOverlay = (): void => {
    sidebarOverlayOpen.value = false;
  };

  return {
    isCompact,
    isNarrow,
    sidebarCollapsed,
    sidebarOverlayOpen,
    sidebarExpandedInOverlay,
    toggleSidebarOverlay,
    closeSidebarOverlay,
  };
};

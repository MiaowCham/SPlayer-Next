import type { Ref } from "vue";
import { activePopupCount } from "@/composables/useZIndex";
import { useSettingsStore } from "@/stores/settings";

/** 沉浸模式闲置时间（ms） */
const IMMERSIVE_IDLE_MS = 3000;

/**
 * 全屏播放器沉浸模式
 * 闲置指定时间后自动隐藏顶栏/底栏，鼠标移动时恢复
 * @param isPlayerExpanded - 播放器是否展开
 * @returns 沉浸状态与鼠标交互回调
 */
export const useImmersiveMode = (isPlayerExpanded: Ref<boolean>) => {
  const settings = useSettingsStore();

  const immersive = ref(false);
  let barHoverCount = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;

  const enabled = computed(() => settings.player.autoImmersive && isPlayerExpanded.value);

  /** 重新计算闲置自动隐藏计时器 */
  const armIdle = (): void => {
    clearTimeout(idleTimer);
    immersive.value = false;
    if (!enabled.value || activePopupCount.value > 0) return;
    idleTimer = setTimeout(() => {
      if (barHoverCount === 0 && activePopupCount.value === 0) immersive.value = true;
    }, IMMERSIVE_IDLE_MS);
  };

  /** 鼠标进入全屏播放器区域时恢复控制栏并重新计时 */
  const onPlayerMouseEnter = (): void => armIdle();

  /** 鼠标离开全屏播放器区域时立即进入沉浸隐藏 */
  const onPlayerMouseLeave = (): void => {
    clearTimeout(idleTimer);
    barHoverCount = 0;
    if (enabled.value && activePopupCount.value === 0) immersive.value = true;
  };

  /** 主区域鼠标移动说明已离开所有边缘控制栏 */
  const onMainMove = (): void => {
    barHoverCount = 0;
    armIdle();
  };

  /** 鼠标进入任意边缘控制栏时保持显示 */
  const onBarEnter = (): void => {
    barHoverCount++;
    clearTimeout(idleTimer);
    immersive.value = false;
  };

  /** 鼠标离开边缘控制栏且无其它悬停栏时恢复倒计时 */
  const onBarLeave = (): void => {
    barHoverCount = Math.max(0, barHoverCount - 1);
    if (barHoverCount === 0) armIdle();
  };

  /** 重置悬停状态并重新启动沉浸倒计时 */
  const resetImmersive = (): void => {
    barHoverCount = 0;
    armIdle();
  };

  watch(
    enabled,
    (on) => {
      if (on) {
        barHoverCount = 0;
        armIdle();
        return;
      }
      clearTimeout(idleTimer);
      immersive.value = false;
      barHoverCount = 0;
    },
    { immediate: true },
  );

  watch(activePopupCount, (count) => {
    if (count > 0) {
      clearTimeout(idleTimer);
      immersive.value = false;
      return;
    }
    if (enabled.value) {
      barHoverCount = 0;
      armIdle();
    }
  });

  onBeforeUnmount(() => clearTimeout(idleTimer));

  return {
    immersive,
    onPlayerMouseEnter,
    onPlayerMouseLeave,
    onMainMove,
    onBarEnter,
    onBarLeave,
    resetImmersive,
  };
};

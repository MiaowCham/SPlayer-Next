import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";
import { coverTransitionActive } from "@/services/coverTransition";

export const fullPlayerReady = shallowRef(false);
export const playerTransition = shallowRef<ViewTransition | null>(null);
export const playerTransitionActive = computed(() => playerTransition.value !== null);
let covers: HTMLElement[] = [];
let layoutTransition: ViewTransition | null = null;

/** 跳过进行中的布局过渡，避免与展开过渡的共享元素命名冲突 */
const skipLayoutTransition = (): void => {
  const active = layoutTransition;
  if (!active) return;
  layoutTransition = null;
  active.skipTransition();
  document.documentElement.removeAttribute("data-player-layout-transition");
};

/**
 * 在全屏播放器布局之间做快照过渡，播放器不可见或动效关闭时直接切换
 * @param update - 切换实际渲染布局的回调
 */
export const switchPlayerLayout = (update: () => void): void => {
  skipLayoutTransition();
  const status = useStatusStore();
  const settings = useSettingsStore();
  if (
    !status.isPlayerExpanded ||
    playerTransitionActive.value ||
    !settings.appearance.seamlessTransition ||
    settings.reducedMotion ||
    !document.startViewTransition ||
    document.hidden ||
    coverTransitionActive.value
  ) {
    update();
    return;
  }
  const root = document.documentElement;
  root.setAttribute("data-player-layout-transition", "");
  // 快照过渡只在合成层插值，歌词区域仅在切换瞬间重排一次
  const active = document.startViewTransition(async () => {
    update();
    await nextTick();
  });
  layoutTransition = active;
  void active.ready.catch(() => {});
  void active.finished
    .finally(() => {
      if (layoutTransition !== active) return;
      layoutTransition = null;
      root.removeAttribute("data-player-layout-transition");
    })
    .catch(() => {});
};

/** 释放播放器快照和临时标记，取消尚未完成的封面匹配 */
export const cancelPlayerTransition = (): void => {
  const active = playerTransition.value;
  if (!active) return;
  playerTransition.value = null;
  active.skipTransition();
  for (const cover of covers) cover.removeAttribute("data-player-shared");
  covers = [];
  const root = document.documentElement;
  root.removeAttribute("data-player-transition");
  root.style.removeProperty("--player-cover-from-radius");
  root.style.removeProperty("--player-cover-to-radius");
};

/** 播放页固定使用底部滑入，布局内切换仍可使用共享过渡 */
export const setPlayerExpanded = (expanded: boolean): void => {
  cancelPlayerTransition();
  skipLayoutTransition();
  useStatusStore().isPlayerExpanded = expanded;
};

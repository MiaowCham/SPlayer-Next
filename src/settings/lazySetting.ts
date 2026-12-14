import type { Component } from "vue";
import SLoading from "@/components/ui/SLoading.vue";

/**
 * 在设置项可见时加载组件，避免局部加载触发整个设置弹窗的等待界面
 * @param loader - 设置组件的动态导入
 * @returns 带局部加载提示的异步组件
 */
export const lazySetting = (loader: () => Promise<{ default: Component }>): Component =>
  defineAsyncComponent({
    loader,
    suspensible: false,
    loadingComponent: SLoading,
  });

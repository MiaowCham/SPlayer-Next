interface MermaidApi {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, text: string) => Promise<{ svg: string }>;
}

export interface MermaidRenderer {
  /** 重新渲染当前页面中的 Mermaid 图表 */
  refresh: () => void;
  /** 停止监听并丢弃尚未完成的渲染 */
  dispose: () => void;
}

/**
 * 创建按需加载的 Mermaid 渲染器，仅在页面出现图表时加载依赖
 * @returns 可刷新与销毁的渲染控制器
 */
export const createMermaidRenderer = (): MermaidRenderer => {
  let version = 0;
  let queue: Promise<void> = Promise.resolve();
  let mermaidPromise: Promise<MermaidApi> | undefined;
  let renderCount = 0;

  const loadMermaid = (): Promise<MermaidApi> => {
    mermaidPromise ??= import("mermaid").then((module) => module.default as MermaidApi);
    return mermaidPromise;
  };

  const renderBlocks = async (isCurrent: () => boolean): Promise<void> => {
    if (!isCurrent()) return;
    const blocks = Array.from(document.querySelectorAll<HTMLElement>(".mermaid-diagram"));
    if (!blocks.length) return;

    const mermaid = await loadMermaid();
    if (!isCurrent()) return;
    const dark = document.documentElement.classList.contains("dark");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: dark ? "dark" : "default",
      fontFamily: "inherit",
    });

    for (const block of blocks) {
      if (!isCurrent()) return;
      const encoded = block.dataset.mermaidCode;
      if (!encoded || !block.isConnected) continue;
      const source = decodeURIComponent(encoded);
      try {
        const { svg } = await mermaid.render(`mermaid-diagram-${++renderCount}`, source);
        if (!block.isConnected || !isCurrent()) return;
        block.innerHTML = svg;
        block.classList.remove("mermaid-diagram-error");
      } catch (error) {
        console.error("[mermaid] 渲染失败", error);
        block.textContent = source;
        block.classList.add("mermaid-diagram-error");
      }
    }
  };

  const refresh = (): void => {
    const current = ++version;
    queue = queue
      .then(() => {
        if (current !== version) return;
        return renderBlocks(() => current === version);
      })
      .catch((error) => console.error("[mermaid] 渲染队列失败", error));
  };

  const themeObserver =
    typeof MutationObserver === "undefined" ? undefined : new MutationObserver(() => refresh());
  themeObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  return {
    refresh,
    dispose: () => {
      version++;
      themeObserver?.disconnect();
    },
  };
};

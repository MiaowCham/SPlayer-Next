import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import piniaPersistedstate from "pinia-plugin-persistedstate";
import { defaultSystemConfig } from "@shared/defaults/settings";
import type { SystemConfig } from "@shared/types/settings";
import { useSettingsStore } from "@/stores/settings";

const mocks = vi.hoisted(() => ({
  getAll: vi.fn(),
  set: vi.fn(),
  reset: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/composables/useToast", () => ({ toast: { error: mocks.toastError } }));

beforeEach(() => {
  localStorage.clear();
  const pinia = createPinia().use(piniaPersistedstate);
  createApp({}).use(pinia);
  setActivePinia(pinia);
  mocks.set.mockReset();
  mocks.getAll.mockReset();
  mocks.reset.mockReset();
  Object.assign(window, {
    api: {
      config: { getAll: mocks.getAll, set: mocks.set, reset: mocks.reset },
      desktopLyric: { onConfigChange: vi.fn(() => () => {}) },
      dynamicIsland: { onConfigChange: vi.fn(() => () => {}) },
      window: {
        onDesktopLyricVisibilityChange: vi.fn(() => () => {}),
        onDynamicIslandVisibilityChange: vi.fn(() => () => {}),
        onTaskbarLyricVisibilityChange: vi.fn(() => () => {}),
        isDesktopLyricOpen: vi.fn(async () => false),
        isDynamicIslandOpen: vi.fn(async () => false),
        isTaskbarLyricOpen: vi.fn(async () => false),
      },
    },
  });
});

/** 模拟主进程返回的配置，数组使用非空真实值 */
const populatedConfig = (): SystemConfig => {
  const config = structuredClone(defaultSystemConfig);
  config.localLyric.repoDirs = ["D:/lyrics"];
  config.library.scanDirs = ["D:/Music"];
  config.player.equalizer.bands = [1, 0, 0, 0, 0, 0, 0, 0, 0, 2];
  return config;
};

describe("系统配置同步", () => {
  it("内容未变的重新同步不产生任何响应式写入", async () => {
    const config = populatedConfig();
    // IPC 每次返回新的对象与数组引用，这里用 structuredClone 复现
    mocks.getAll.mockImplementation(async () => structuredClone(config));
    const settings = useSettingsStore();
    await settings.syncSystem();

    const onChange = vi.fn();
    watch(() => settings.system, onChange, { deep: true, flush: "sync" });
    await settings.syncSystem();

    expect(onChange).not.toHaveBeenCalled();
  });

  it("只写入真实变化的字段，未变化的数组保持原引用", async () => {
    const config = populatedConfig();
    mocks.getAll.mockImplementation(async () => structuredClone(config));
    const settings = useSettingsStore();
    await settings.syncSystem();
    const scanDirs = settings.system.library.scanDirs;

    const onChange = vi.fn();
    watch(() => settings.system, onChange, { deep: true, flush: "sync" });
    config.localLyric.repoDirs = ["D:/lyrics", "E:/lyrics"];
    await settings.syncSystem();

    expect(onChange).toHaveBeenCalled();
    expect(settings.system.localLyric.repoDirs).toEqual(["D:/lyrics", "E:/lyrics"]);
    expect(settings.system.library.scanDirs).toBe(scanDirs);
  });

  it("较早读取的快照不能覆盖已确认保存的配置", async () => {
    const settings = useSettingsStore();
    const stale = Promise.withResolvers<SystemConfig>();
    mocks.getAll.mockReturnValue(stale.promise);
    const read = settings.syncSystem();
    await Promise.resolve();
    expect(mocks.getAll).toHaveBeenCalledOnce();

    expect(await settings.setSystem("localLyric.repoDirs", ["E:/lyrics"])).toBe(true);
    stale.resolve(populatedConfig());
    await read;
    expect(settings.system.localLyric.repoDirs).toEqual(["E:/lyrics"]);
  });

  it("失败的写入从未更新界面，也不会阻塞后续修改", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const settings = useSettingsStore();
    const deferred = Promise.withResolvers<void>();
    mocks.set.mockReturnValueOnce(deferred.promise);
    const first = settings.setSystem("update.channel", "beta");
    const second = settings.setSystem("update.channel", "nightly");
    await Promise.resolve();
    expect(settings.system.update.channel).toBe("stable");
    expect(mocks.set).toHaveBeenCalledExactlyOnceWith("update.channel", "beta");

    deferred.reject(new Error("写盘失败"));
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(settings.system.update.channel).toBe("nightly");
    expect(mocks.toastError).toHaveBeenCalledOnce();
  });

  it("重置使用确认后的系统快照，并持久化全新的界面默认值", async () => {
    const settings = useSettingsStore();
    const config = populatedConfig();
    config.player.lyricOffsets["song"] = 350;
    mocks.getAll.mockResolvedValue(config);
    await settings.syncSystem();
    settings.appearance.closeAction = "quit";
    settings.player.outputDevice = "external";
    settings.isDesktopLyricOpen = true;
    mocks.reset.mockResolvedValue(structuredClone(defaultSystemConfig));

    await settings.resetSystem();
    settings.$reset();
    settings.$persist();
    const saved = JSON.parse(localStorage.getItem("settings")!);
    expect(saved.appearance.closeAction).toBe("hide");
    expect(saved.player.outputDevice).toBeNull();
    expect(saved.system).toBeUndefined();
    expect(saved.isDesktopLyricOpen).toBeUndefined();
    expect(settings.system.player.lyricOffsets).toEqual({});
    expect(settings.system.localLyric.repoDirs).toEqual([]);
  });
});

describe("歌词设置升级", () => {
  it("补全歌词增强默认值并修复无效发音模式", () => {
    localStorage.setItem(
      "settings",
      JSON.stringify({ lyric: { pronunciationOptimization: "bad" } }),
    );
    const settings = useSettingsStore();

    expect(settings.lyric.llmTranslation).toBe(false);
    expect(settings.lyric.pronunciationOptimization).toBe("off");

    localStorage.setItem(
      "settings",
      JSON.stringify({ lyric: { llmTranslation: true, pronunciationOptimization: "dictionary" } }),
    );
    settings.$hydrate();
    expect(settings.lyric.llmTranslation).toBe(true);
    expect(settings.lyric.pronunciationOptimization).toBe("dictionary");
  });

  it("旧配置自动补全设备延迟，独立配置可持久化恢复", () => {
    localStorage.setItem("settings", JSON.stringify({ player: { outputDevice: "speaker" } }));
    const settings = useSettingsStore();
    expect(settings.player.deviceLatencyDefault).toBe(0);
    expect(settings.player.deviceLatencies).toEqual({});
    settings.player.deviceLatencyDefault = 100;
    settings.player.deviceLatencies = { speaker: { latencyMs: 0, updatedAt: 1 } };
    settings.$persist();
    settings.player.deviceLatencyDefault = 50;
    settings.player.deviceLatencies = {};
    settings.$hydrate();
    expect(settings.player.deviceLatencyDefault).toBe(100);
    expect(settings.player.deviceLatencies.speaker.latencyMs).toBe(0);
  });
  it.each([
    { master: true, line: false, word: true, expected: [false, true] },
    { master: true, line: true, word: false, expected: [true, false] },
    { master: false, line: true, word: true, expected: [false, false] },
  ])("保留旧总开关和 AMLL 分项：%j", ({ master, line, word, expected }) => {
    localStorage.setItem(
      "settings",
      JSON.stringify({
        lyric: {
          showRomanization: master,
          amllShowLineRomanization: line,
          amllShowWordRomanization: word,
        },
      }),
    );
    const settings = useSettingsStore();
    expect([settings.lyric.showRomanization, settings.lyric.showWordRomanization]).toEqual(
      expected,
    );
    settings.$persist();
    const saved = JSON.parse(localStorage.getItem("settings")!);
    expect(saved.lyric).not.toHaveProperty("amllShowLineRomanization");
    expect(saved.lyric).not.toHaveProperty("amllShowWordRomanization");
    settings.$hydrate();
    expect([settings.lyric.showRomanization, settings.lyric.showWordRomanization]).toEqual(
      expected,
    );
  });

  it("新版独立开关不会在重新加载时被总开关覆盖", () => {
    localStorage.setItem(
      "settings",
      JSON.stringify({ lyric: { showRomanization: false, showWordRomanization: true } }),
    );
    const settings = useSettingsStore();
    expect(settings.lyric.showRomanization).toBe(false);
    expect(settings.lyric.showWordRomanization).toBe(true);
  });
});

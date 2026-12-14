import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLyricTrackManagerDialog } from "@/composables/useLyricTrackManagerDialog";
import type { LyricMatchCandidate } from "@shared/types/lyrics";
import LyricTrackManagerDialog from "./LyricTrackManagerDialog.vue";

const state = vi.hoisted(() => ({
  scan: vi.fn(),
  migrate: vi.fn(),
  confirm: vi.fn(),
  alert: vi.fn(),
  all: vi.fn(),
  local: vi.fn(),
  source: vi.fn(),
  set: vi.fn(),
  loadForTrack: vi.fn(),
  mediaTrack: null as unknown,
  mediaDetail: null as unknown,
  preference: { source: "auto" } as { source: string; versionId?: string },
}));
vi.mock("@/composables/useDialog", () => ({
  dialog: { confirm: state.confirm, alert: state.alert },
}));
vi.mock("@/stores/media", () => ({
  useMediaStore: () => ({
    get track() {
      return state.mediaTrack;
    },
    get detail() {
      return state.mediaDetail;
    },
    activeLyric: null,
    lyricContent: null,
  }),
}));
vi.mock("@/stores/settings", () => ({
  useSettingsStore: () => ({ lyric: { lyricSourceOrder: ["netease", "qqmusic"] } }),
}));
vi.mock("@/core/player", () => ({ playNow: vi.fn() }));
vi.mock("@/services/lyric/loader", () => ({ loadForTrack: state.loadForTrack }));
vi.mock("@/services/lyric/preference", () => ({
  getEffectiveTrackLyricPreference: async () => state.preference,
  setEffectiveTrackLyricPreference: state.set,
}));
vi.mock("@/composables/useToast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
const manager = useLyricTrackManagerDialog();
const remote: LyricMatchCandidate = {
  id: "netease",
  origin: "netease",
  platform: "netease",
  format: "lrc",
  content: "[00:01]hello",
  filename: "netease.lrc",
  local: false,
  active: false,
};

const dialogStubs = {
  SDialog: { template: '<div><slot/><slot name="footer" :close="() => {}"/></div>' },
  SAlert: { props: ["title"], template: "<div><div>{{ title }}</div><slot/></div>" },
  SButton: { template: "<button><slot/></button>" },
  SDropdownMenu: {
    name: "SDropdownMenu",
    props: ["items"],
    emits: ["select"],
    template: '<div><slot name="trigger"/></div>',
  },
  SImg: true,
  SPopover: { template: '<div><slot name="trigger"/><slot/></div>' },
  STag: { template: "<span><slot/></span>" },
  LyricOptimizeDialog: true,
  LyricCoverPicker: true,
  LyricCandidateDetails: {
    name: "LyricCandidateDetails",
    emits: ["search", "confirm", "pin", "unpin", "unconfirm"],
    template: "<button @click=\"$emit('search')\">search</button>",
  },
  LyricManagerTracks: true,
  LyricSourceSearchDialog: { name: "LyricSourceSearchDialog", template: "<div />" },
  LyricMultiSourceSearchDialog: { name: "LyricMultiSourceSearchDialog", template: "<div />" },
  SInput: true,
  SSelect: true,
  SCheckbox: true,
  IconLucideDisc3: true,
  IconLucidePlay: true,
  IconLucideRefreshCw: true,
  IconLucideSparkles: true,
  IconLucideMusic2: true,
  IconLucidePlus: true,
  IconLucideChevronDown: true,
  IconLucideEllipsis: true,
};

/** 创建使用共享歌词管理 mock 的弹窗实例 */
const mountDialog = () =>
  mount(LyricTrackManagerDialog, {
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale: "zh",
          messages: {},
          missingWarn: false,
          fallbackWarn: false,
        }),
      ],
      stubs: dialogStubs,
    },
  });

beforeEach(() => {
  manager.setOpen(false);
  localStorage.removeItem("lyricManager.lrcnConversionAttempted");
  state.scan.mockReset().mockResolvedValue(0);
  state.migrate.mockReset();
  state.confirm.mockReset();
  state.alert.mockReset();
  state.mediaTrack = null;
  state.mediaDetail = null;
  state.preference = { source: "auto" };
  state.set.mockReset();
  state.loadForTrack.mockReset();
  state.all.mockResolvedValue([remote]);
  state.local.mockResolvedValue([]);
  state.source.mockResolvedValue([
    { ...remote, id: "qq", origin: "qqmusic", platform: "qqmusic", filename: "qqmusic.lrc" },
  ]);
  vi.stubGlobal("api", {
    lyrics: {
      scanLegacyLrcn: state.scan,
      migrateLegacyLrcn: state.migrate,
      getManaged: async () => null,
      refreshManaged: async () => false,
      getTrackCandidatesLocal: state.local,
      getTrackCandidates: state.all,
      getTrackSourceCandidates: state.source,
    },
  });
});
afterEach(() => {
  manager.setOpen(false);
  vi.unstubAllGlobals();
});

it("确认多个版本、固定与取消固定保留确认列表，纯音乐可以撤销", async () => {
  const wrapper = mountDialog();
  const track = { source: "local" as const, id: "test", title: "歌", artists: [], duration: 3000 };
  state.mediaTrack = track;
  state.mediaDetail = { track };
  state.all.mockResolvedValue([remote, { ...remote, id: "second", filename: "second.lrc" }]);
  try {
    manager.show(track);
    await flushPromises();
    const details = wrapper.findComponent({ name: "LyricCandidateDetails" });
    details.vm.$emit("confirm");
    await flushPromises();
    expect(wrapper.text()).toContain("lyricManager.confirmedVersions");
    expect(state.set.mock.lastCall?.[1].pinned).toBeUndefined();
    expect(state.set.mock.lastCall?.[1].confirmedVersions).toEqual([remote]);
    await wrapper
      .findAll("button")
      .find((button) => button.text().includes("second.lrc"))!
      .trigger("click");
    details.vm.$emit("pin");
    await flushPromises();
    expect(state.set.mock.lastCall?.[1]).toMatchObject({
      confirmed: [remote.id, "second"],
      pinned: "second",
    });
    expect(wrapper.text()).toContain("lyricManager.pinVersion");
    details.vm.$emit("unpin");
    await flushPromises();
    expect(state.set.mock.lastCall?.[1].pinned).toBeUndefined();
    expect(state.set.mock.lastCall?.[1].confirmed).toEqual([remote.id, "second"]);
    details.vm.$emit("unconfirm");
    await flushPromises();
    expect(state.set.mock.lastCall?.[1].confirmed).toEqual([remote.id]);
    for (const key of ["markInstrumental", "unmarkInstrumental"]) {
      await wrapper
        .findAll("button")
        .find((button) => button.text() === "lyricManager." + key)!
        .trigger("click");
      await flushPromises();
      expect(state.set.mock.lastCall?.[1].instrumental).toBe(key === "markInstrumental");
      expect(state.set.mock.lastCall?.[1].confirmed).toEqual([remote.id]);
    }
    expect(state.loadForTrack).toHaveBeenCalledTimes(6);
  } finally {
    wrapper.unmount();
  }
});

describe("旧版 LRCN 歌词迁移", () => {
  it("切歌不重复扫描，取消后重新打开仍可确认转换并查看结果", async () => {
    state.scan.mockResolvedValue(3);
    state.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    state.migrate.mockResolvedValue({
      migrated: 2,
      failed: 1,
      failures: [{ file: "bad.lrcn", reason: "无法推导时间" }],
    });
    const wrapper = mountDialog();
    try {
      manager.showDatabase();
      await flushPromises();
      expect(state.confirm).toHaveBeenCalledOnce();
      expect(state.migrate).not.toHaveBeenCalled();
      manager.show({ source: "local", id: "test", title: "歌", artists: [], duration: 3000 });
      await flushPromises();
      expect(state.scan).toHaveBeenCalledOnce();
      manager.hide();
      await flushPromises();
      manager.showDatabase();
      await flushPromises();
      expect(state.migrate).toHaveBeenCalledOnce();
      expect(wrapper.text()).toContain("bad.lrcn");
      expect(wrapper.text()).toContain("无法推导时间");
      expect(localStorage.getItem("lyricManager.lrcnConversionAttempted")).toBe("1");
    } finally {
      wrapper.unmount();
    }
  });

  it("关闭后忽略迟到的扫描结果", async () => {
    const scan = Promise.withResolvers<number>();
    state.scan.mockReturnValue(scan.promise);
    const wrapper = mountDialog();
    try {
      manager.showDatabase();
      await flushPromises();
      manager.hide();
      await flushPromises();
      scan.resolve(1);
      await flushPromises();
      expect(state.confirm).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
    }
  });
});

describe("歌词来源列表增量缓存", () => {
  it("显示没有在线状态字段的本地 Apple Music 候选", async () => {
    const localAppleMusic: LyricMatchCandidate = {
      id: "local-apple-music",
      origin: "appleMusic",
      format: "ttml",
      content: "<tt>本地 Apple Music 歌词</tt>",
      filename: "apple-music-local.ttml",
      local: true,
      active: false,
    };
    state.local.mockResolvedValue([localAppleMusic]);
    state.all.mockResolvedValue([localAppleMusic]);

    const wrapper = mountDialog();
    try {
      manager.show({ source: "local", id: "test", title: "歌", artists: [], duration: 3000 });
      await flushPromises();
      expect(wrapper.text()).toContain("apple-music-local.ttml");
    } finally {
      wrapper.unmount();
    }
  });

  it("重新保存已选 UUID 的来源版本会重载当前主歌词但不整表获取", async () => {
    const track = {
      source: "local" as const,
      id: "test",
      title: "歌",
      artists: [],
      duration: 3000,
    };
    const detail = { id: "detail" };
    const selected: LyricMatchCandidate = {
      id: "same-uuid",
      origin: "qqmusic",
      format: "lrc",
      content: "原歌词",
      filename: "manual.lrc",
      local: true,
      active: true,
    };
    const saved = { ...selected, content: "重新保存的歌词" };
    state.mediaTrack = track;
    state.mediaDetail = detail;
    state.preference = { source: "local", versionId: selected.id };
    state.local.mockResolvedValue([selected]);
    state.all.mockResolvedValue([selected]);

    const wrapper = mountDialog();
    try {
      manager.show(track);
      await flushPromises();
      expect(state.all).toHaveBeenCalledOnce();

      await wrapper.findComponent({ name: "LyricCandidateDetails" }).get("button").trigger("click");
      const searchDialog = wrapper.findComponent({ name: "LyricSourceSearchDialog" });
      expect(searchDialog.exists()).toBe(true);
      searchDialog.vm.$emit("saved", track, saved);
      await flushPromises();

      expect(state.loadForTrack).toHaveBeenCalledExactlyOnceWith(detail);
      expect(state.all).toHaveBeenCalledOnce();
    } finally {
      wrapper.unmount();
    }
  });

  it("普通刷新保留远端候选且不再整表获取，单独获取只请求指定来源", async () => {
    const wrapper = mountDialog();
    try {
      manager.show({ source: "local", id: "test", title: "歌", artists: [], duration: 3000 });
      await flushPromises();
      expect(state.all).toHaveBeenCalledOnce();
      expect(wrapper.text()).toContain("netease.lrc");
      const details = wrapper.findComponent({ name: "LyricCandidateDetails" });
      const original = details.props("candidate");
      await wrapper.get('button[title="lyricManager.refreshLyric"]').trigger("click");
      await flushPromises();
      expect(state.local).toHaveBeenCalledTimes(2);
      expect(state.all).toHaveBeenCalledOnce();
      expect(details.props("candidate")).toBe(original);
      await wrapper
        .findAll("button")
        .find((button) => button.text() === "lyricManager.retrieve")!
        .trigger("click");
      await flushPromises();
      expect(state.source).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ id: "test" }),
        "qqmusic",
      );
      expect(state.all).toHaveBeenCalledOnce();
      expect(state.local).toHaveBeenCalledTimes(2);
      expect(wrapper.text()).toContain("netease.lrc");
      expect(wrapper.text()).toContain("qqmusic.lrc");
      expect(wrapper.text()).toContain("lyricManager.smartSelectionActive");
    } finally {
      wrapper.unmount();
    }
  });

  it("导入按钮提供搜索歌词、文本导入与文件导入三个入口", async () => {
    const wrapper = mountDialog();
    try {
      manager.show({ source: "local", id: "test", title: "歌", artists: [], duration: 3000 });
      await flushPromises();
      const dropdowns = wrapper.findAllComponents({ name: "SDropdownMenu" });
      const importMenu = dropdowns.find((node) =>
        (node.props("items") as { key: string }[]).some((item) => item.key === "search"),
      );
      expect(importMenu).toBeTruthy();
      expect((importMenu!.props("items") as { key: string }[]).map((item) => item.key)).toEqual([
        "search",
        "text",
        "file",
      ]);
      importMenu!.vm.$emit("select", "search");
      await flushPromises();
      expect(wrapper.findComponent({ name: "LyricMultiSourceSearchDialog" }).exists()).toBe(true);
    } finally {
      wrapper.unmount();
    }
  });
});

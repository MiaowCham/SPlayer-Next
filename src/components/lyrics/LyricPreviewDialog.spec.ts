import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Track } from "@shared/types/player";
import type { LyricLine, LyricMatchCandidate } from "@shared/types/lyrics";
import LyricPreviewDialog from "./LyricPreviewDialog.vue";

const state = vi.hoisted(() => ({
  resolve: vi.fn(),
  open: vi.fn(),
  control: vi.fn(),
  close: vi.fn(),
  unsubscribe: vi.fn(),
  getOffset: vi.fn(),
  save: vi.fn(),
  position: vi.fn(),
  seekMain: vi.fn(),
  playMain: vi.fn(),
  pauseMain: vi.fn(),
  mainTrack: vi.fn(),
}));
vi.mock("@/services/audioSource", () => ({ resolveTrackSource: state.resolve }));
vi.mock("@/services/playback", () => ({ getCurrentTime: state.position }));
vi.mock("@/core/player", () => ({
  pause: state.pauseMain,
  play: state.playMain,
  seek: state.seekMain,
}));
vi.mock("@/stores/status", () => ({
  useStatusStore: () => ({ position: 1000, duration: 5000, speed: 1, deviceLatencyMs: 100 }),
}));
vi.mock("@/stores/media", () => ({ useMediaStore: () => ({ track: state.mainTrack() }) }));
vi.mock("@/stores/settings", () => ({
  useSettingsStore: () => ({
    lyric: {
      lyricVersionSpacing: {},
      showTranslation: true,
      showRomanization: true,
    },
  }),
}));
vi.mock("@/composables/useToast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const track: Track = {
  source: "local",
  id: "song",
  title: "预览曲目",
  artists: [],
  duration: 5000,
};
const candidate: LyricMatchCandidate = {
  id: "version",
  origin: "manual",
  format: "lrc",
  filename: "manual.lrc",
  content: "[00:01]word",
  local: true,
  active: false,
};
const lines: LyricLine[] = [
  {
    startTime: 1100,
    endTime: 2000,
    words: [{ startTime: 1100, endTime: 2000, word: "领唱" }],
    translatedLyric: "",
    romanLyric: "",
    isBG: false,
    isDuet: false,
  },
  {
    startTime: 1100,
    endTime: 2000,
    words: [{ startTime: 1100, endTime: 2000, word: "背景" }],
    translatedLyric: "",
    romanLyric: "",
    isBG: true,
    isDuet: true,
  },
  {
    startTime: 2000,
    endTime: 3000,
    words: [{ startTime: 2000, endTime: 3000, word: "对唱" }],
    translatedLyric: "",
    romanLyric: "",
    isBG: false,
    isDuet: true,
  },
];

/** 挂载可跟随主播放器或独立试听的预览面板 */
const create = () =>
  mount(LyricPreviewDialog, {
    props: { open: true, track, candidate, lines },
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
      stubs: {
        SDialog: { template: "<div><slot/></div>" },
        SButton: { props: ["disabled"], template: '<button :disabled="disabled"><slot/></button>' },
        SNumberInput: {
          props: ["modelValue", "step", "shiftStep", "altStep"],
          emits: ["update:modelValue"],
          template:
            "<button data-test='step-up' :data-step='step' :data-shift-step='shiftStep' :data-alt-step='altStep' @click=\"$emit('update:modelValue', (modelValue ?? 0) + step)\">+step</button>",
        },
        SSlider: true,
        IconLucidePlay: true,
        IconLucidePause: true,
        IconLucideLocateFixed: true,
      },
    },
  });
beforeEach(() => {
  vi.resetAllMocks();
  state.mainTrack.mockReturnValue(null);
  state.position.mockReturnValue(1000);
  state.resolve.mockResolvedValue({ source: "track.flac" });
  state.getOffset.mockResolvedValue(250);
  state.open.mockImplementation(async (sessionId: string) => ({
    sessionId,
    ready: true,
    playing: true,
    position: 1000,
    duration: 5000,
  }));
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn(() => 1),
  );
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("api", {
    lyricPreview: {
      open: state.open,
      control: state.control,
      close: state.close.mockResolvedValue(undefined),
      onState: () => state.unsubscribe,
    },
    lyrics: { getVersionOffset: state.getOffset, setVersionOffset: state.save },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("预览来源与版本校准", () => {
  it("另一首曲目仅在点击播放后创建试听，保存偏移可以继续预览", async () => {
    const wrapper = create();
    try {
      await flushPromises();
      expect(state.resolve).not.toHaveBeenCalled();
      expect(state.open).not.toHaveBeenCalled();
      await wrapper.get('[title="lyricManager.playPreview"]').trigger("click");
      await flushPromises();
      expect(state.open).toHaveBeenCalledExactlyOnceWith(expect.any(String), track, "track.flac");
      expect(wrapper.findAll('[data-active="true"]')).toHaveLength(2);
      const stepUp = wrapper.get("[data-test='step-up']");
      expect(stepUp.attributes("data-step")).toBe("100");
      expect(stepUp.attributes("data-shift-step")).toBe("250");
      expect(stepUp.attributes("data-alt-step")).toBe("50");
      await stepUp.trigger("click");
      await wrapper
        .findAll("button")
        .find((button) => button.text() === "lyricManager.saveOffset")!
        .trigger("click");
      await flushPromises();
      expect(state.save).toHaveBeenCalledExactlyOnceWith(track, candidate, 350);
      expect(wrapper.emitted("update:open")).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
    expect(state.unsubscribe).toHaveBeenCalledOnce();
    expect(state.close).toHaveBeenCalledExactlyOnceWith(state.open.mock.calls[0][0]);
  });

  it("当前曲目跟随主播放器，背景重叠行与主行同时高亮", async () => {
    state.mainTrack.mockReturnValue(track);
    const wrapper = create();
    try {
      await flushPromises();
      expect(wrapper.text()).toContain("lyricManager.previewFollowing");
      expect(state.resolve).not.toHaveBeenCalled();
      expect(state.open).not.toHaveBeenCalled();
      expect(wrapper.get('[data-line="0"]').attributes("data-active")).toBe("true");
      expect(wrapper.get('[data-line="1"]').attributes("data-active")).toBe("true");
      expect(wrapper.get('[data-line="1"]').attributes("data-background")).toBe("true");
      expect(wrapper.get('[data-line="1"]').classes()).toContain("text-right");
      expect(wrapper.get('[data-line="2"]').attributes("data-active")).toBe("false");

      const line = wrapper.get('[data-line="2"]');
      const scrollTo = vi.fn();
      line.element.parentElement!.scrollTo = scrollTo;
      await line.trigger("wheel");
      await line.trigger("click");
      expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }));
      expect(state.seekMain).toHaveBeenCalledExactlyOnceWith(1850);
      expect(state.control).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
    }
  });

  it("关闭音源解析中的窗口后不再发出迟到的播放请求", async () => {
    let finish!: (source: { source: string }) => void;
    state.resolve.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const wrapper = create();
    await flushPromises();
    await wrapper.get('[title="lyricManager.playPreview"]').trigger("click");
    wrapper.unmount();
    finish({ source: "late.flac" });
    await flushPromises();
    expect(state.open).not.toHaveBeenCalled();
    expect(state.unsubscribe).toHaveBeenCalledOnce();
  });

  it("音源加载失败后保留偏移校准并允许重新试听", async () => {
    state.resolve.mockResolvedValue(null);
    const wrapper = create();
    try {
      await wrapper.get('[title="lyricManager.playPreview"]').trigger("click");
      await flushPromises();
      expect(wrapper.text()).toContain("lyricManager.previewFailed");
      expect(state.open).not.toHaveBeenCalled();
      expect(state.control).not.toHaveBeenCalled();
      expect(
        wrapper.get('[title="lyricManager.playPreview"]').attributes("disabled"),
      ).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });

  it("支持逐字直接点亮、逐字音译同步与自动居中偏上滚动", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const scrollTo = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo;
    const wordLines: LyricLine[] = [
      {
        startTime: 1000,
        endTime: 2000,
        words: [
          { startTime: 1000, endTime: 1400, word: "你", romanWord: "ni" },
          { startTime: 1500, endTime: 2000, word: "好", romanWord: "hao" },
        ],
        translatedLyric: "Hello",
        romanLyric: "",
        isBG: false,
        isDuet: false,
      },
      {
        startTime: 2000,
        endTime: 3000,
        words: [{ startTime: 2000, endTime: 3000, word: "再见", romanWord: "zai jian" }],
        translatedLyric: "Bye",
        romanLyric: "",
        isBG: false,
        isDuet: false,
      },
    ];
    state.position.mockReturnValue(1200);
    const wrapper = mount(LyricPreviewDialog, {
      props: { open: true, track, candidate, lines: wordLines },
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
        stubs: {
          SDialog: { template: "<div><slot/></div>" },
          SButton: {
            props: ["disabled"],
            template: '<button :disabled="disabled"><slot/></button>',
          },
          SNumberInput: true,
          SSlider: true,
          IconLucidePlay: true,
          IconLucidePause: true,
          IconLucideLocateFixed: true,
        },
      },
    });
    try {
      await wrapper.get('[title="lyricManager.playPreview"]').trigger("click");
      await flushPromises();
      const wordSpans = wrapper.findAll('[data-line="0"] [data-word-lit]');
      const subSpans = wrapper.findAll('[data-line="0"] [data-sub-lit]');
      expect(wordSpans).toHaveLength(2);
      expect(subSpans).toHaveLength(2);
      expect(wordSpans[0].attributes("data-word-lit")).toBe("true");
      expect(subSpans[0].attributes("data-sub-lit")).toBe("true");
      expect(wordSpans[1].attributes("data-word-lit")).toBe("false");
      expect(subSpans[1].attributes("data-sub-lit")).toBe("false");
      expect(wrapper.get('[data-line="0"]').text()).toContain("ni");
      expect(wrapper.get('[data-line="0"]').text()).toContain("hao");
      expect(scrollTo).toHaveBeenCalled();
    } finally {
      wrapper.unmount();
    }
  });
});

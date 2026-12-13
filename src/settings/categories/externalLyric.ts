import type { SettingCategory, SettingSection } from "@/types/settings-schema";
import { useSettingsStore } from "@/stores/settings";
import { isMac } from "@/utils/config";
import IconLucideMonitor from "~icons/lucide/monitor";
import IconLucideSparkles from "~icons/lucide/sparkles";
import IconLucideRectangleHorizontal from "~icons/lucide/rectangle-horizontal";
import IconLucidePanelBottom from "~icons/lucide/panel-bottom";
import IconLucideWandSparkles from "~icons/lucide/wand-sparkles";
import IconLucideActivity from "~icons/lucide/activity";
import IconLucideSlidersHorizontal from "~icons/lucide/sliders-horizontal";

/** 当前歌词引擎 */
const lyricEngine = () => useSettingsStore().lyric.engine;

export const desktopLyricSection: SettingSection = {
  id: "desktopLyric",
  icon: IconLucideMonitor,
  group: "settings.sectionGroup.externalLyricWindows",
  tag: { text: "Beta" },
  items: [
    {
      key: "desktopLyricEnabled",
      type: "switch",
      binding: { store: "settings", path: "isDesktopLyricOpen" },
      defaultValue: false,
    },
    {
      key: "desktopLyricFontSize",
      type: "select",
      binding: { store: "settings", path: "system.desktopLyric.fontSize" },
      defaultValue: 24,
      options: Array.from({ length: 96 - 20 + 1 }, (_, i) => {
        const n = 20 + i;
        return { value: n, label: `${n} px` };
      }),
    },
    {
      key: "desktopLyricFontWeight",
      type: "slider",
      binding: { store: "settings", path: "system.desktopLyric.fontWeight" },
      min: 100,
      max: 900,
      step: 100,
      defaultValue: 600,
      marks: { 100: "100", 400: "400", 700: "700", 900: "900" },
    },
    {
      key: "desktopLyricDoubleLine",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.doubleLine" },
      defaultValue: true,
    },
    {
      key: "desktopLyricAlign",
      type: "select",
      binding: { store: "settings", path: "system.desktopLyric.align" },
      get options() {
        const vertical = useSettingsStore().system.desktopLyric.orientation === "vertical";
        return [
          { value: "left", labelKey: `settings.desktopLyricAlign.${vertical ? "top" : "left"}` },
          { value: "center", labelKey: "settings.desktopLyricAlign.center" },
          {
            value: "right",
            labelKey: `settings.desktopLyricAlign.${vertical ? "bottom" : "right"}`,
          },
          { value: "justify", labelKey: "settings.desktopLyricAlign.justify" },
        ];
      },
      defaultValue: "center",
    },
    {
      key: "desktopLyricWordByWord",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.wordByWord" },
      defaultValue: true,
    },
    {
      key: "desktopLyricAutoGenerateWordByWord",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.autoGenerateWordByWord" },
      defaultValue: true,
    },
    {
      key: "desktopLyricShowTranslation",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.showTranslation" },
      defaultValue: true,
    },
    {
      key: "desktopLyricPlayedColor",
      type: "color",
      binding: { store: "settings", path: "system.desktopLyric.playedColor" },
      defaultValue: "#ffffff",
      showAlpha: false,
    },
    {
      key: "desktopLyricUnplayedColor",
      type: "color",
      binding: { store: "settings", path: "system.desktopLyric.unplayedColor" },
      defaultValue: "#7d7d7d",
      showAlpha: false,
    },
    {
      key: "desktopLyricStrokeColor",
      type: "color",
      binding: { store: "settings", path: "system.desktopLyric.strokeColor" },
      defaultValue: "rgba(0, 0, 0, 0.5)",
    },
    {
      key: "desktopLyricBackgroundMask",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.backgroundMask" },
      defaultValue: false,
      children: [
        {
          key: "desktopLyricBackgroundMaskColor",
          type: "color",
          binding: { store: "settings", path: "system.desktopLyric.backgroundMaskColor" },
          defaultValue: "rgba(0, 0, 0, 0.3)",
        },
      ],
    },
    {
      key: "desktopLyricAlwaysShowSongInfo",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.alwaysShowSongInfo" },
      defaultValue: false,
    },
    {
      key: "desktopLyricAnimation",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.animation" },
      defaultValue: true,
    },
    {
      key: "desktopLyricLimitBounds",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.limitBounds" },
      defaultValue: false,
    },
    {
      key: "desktopLyricAlwaysOnTop",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.alwaysOnTop" },
      defaultValue: true,
    },
    {
      key: "desktopLyricLocked",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.locked" },
      defaultValue: false,
    },
    {
      key: "desktopLyricUseCSSDrag",
      type: "switch",
      binding: { store: "settings", path: "system.desktopLyric.useCSSDrag" },
      defaultValue: false,
    },
  ],
};

export const dynamicIslandSection: SettingSection = {
  id: "dynamicIsland",
  icon: IconLucideRectangleHorizontal,
  group: "settings.sectionGroup.externalLyricWindows",
  tag: { text: "Beta" },
  items: [
    {
      key: "dynamicIslandEnabled",
      type: "switch",
      binding: { store: "settings", path: "isDynamicIslandOpen" },
      defaultValue: false,
    },
    {
      key: "dynamicIslandScale",
      type: "slider",
      binding: { store: "settings", path: "system.dynamicIsland.scale" },
      min: 0.5,
      max: 2,
      step: 0.05,
      defaultValue: 1,
      marks: { 0.5: "50%", 1: "100%", 2: "200%" },
    },
    {
      key: "dynamicIslandFontWeight",
      type: "slider",
      binding: { store: "settings", path: "system.dynamicIsland.fontWeight" },
      min: 100,
      max: 900,
      step: 100,
      defaultValue: 500,
      marks: { 100: "100", 500: "500", 900: "900" },
    },
    {
      key: "dynamicIslandWordByWord",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.wordByWord" },
      defaultValue: true,
    },
    {
      key: "dynamicIslandTransition",
      type: "select",
      binding: { store: "settings", path: "system.dynamicIsland.transition" },
      options: [
        { value: "bounce", labelKey: "settings.dynamicIslandTransition.bounce" },
        { value: "smooth", labelKey: "settings.dynamicIslandTransition.smooth" },
      ],
      defaultValue: "bounce",
    },
    {
      key: "dynamicIslandDoubleLine",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.doubleLine" },
      defaultValue: false,
    },
    {
      key: "dynamicIslandShowTranslation",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.showTranslation" },
      defaultValue: false,
    },
    {
      key: "dynamicIslandPlayedColor",
      type: "color",
      binding: { store: "settings", path: "system.dynamicIsland.playedColor" },
      defaultValue: "rgba(255, 255, 255, 1)",
      showAlpha: false,
    },
    {
      key: "dynamicIslandUnplayedColor",
      type: "color",
      binding: { store: "settings", path: "system.dynamicIsland.unplayedColor" },
      defaultValue: "rgba(255, 255, 255, 0.5)",
    },
    {
      key: "dynamicIslandBackgroundColor",
      type: "color",
      binding: { store: "settings", path: "system.dynamicIsland.backgroundColor" },
      defaultValue: "rgba(0, 0, 0, 1)",
    },
    {
      key: "dynamicIslandAlwaysOnTop",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.alwaysOnTop" },
      defaultValue: true,
    },
    ...(isMac
      ? [
          {
            key: "dynamicIslandNotchFusion",
            type: "switch" as const,
            binding: { store: "settings" as const, path: "system.dynamicIsland.notchFusion" },
            defaultValue: false,
          },
        ]
      : []),
    {
      key: "dynamicIslandSnapCentered",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.snapCentered" },
      defaultValue: true,
      disabled: () => useSettingsStore().system.dynamicIsland.notchFusion,
    },
    {
      key: "dynamicIslandNonOcclusive",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.nonOcclusive" },
      defaultValue: false,
    },
    {
      key: "dynamicIslandUseCSSDrag",
      type: "switch",
      binding: { store: "settings", path: "system.dynamicIsland.useCSSDrag" },
      defaultValue: false,
    },
  ],
};

/** Win 平台限定 */
export const taskbarLyricSection: SettingSection = {
  id: "taskbarLyric",
  icon: IconLucidePanelBottom,
  group: "settings.sectionGroup.externalLyricWindows",
  tag: { text: "Beta" },
  items: [
    {
      key: "taskbarLyricEnabled",
      type: "switch",
      binding: { store: "settings", path: "isTaskbarLyricOpen" },
      defaultValue: false,
    },
    {
      key: "taskbarLyricPosition",
      type: "select",
      binding: { store: "settings", path: "system.taskbarLyric.position" },
      options: [
        { value: "auto", labelKey: "settings.taskbarLyricPosition.auto" },
        { value: "left", labelKey: "settings.taskbarLyricPosition.left" },
        { value: "right", labelKey: "settings.taskbarLyricPosition.right" },
      ],
      defaultValue: "auto",
    },
    {
      key: "taskbarLyricAutoMaxWidth",
      type: "switch",
      binding: { store: "settings", path: "system.taskbarLyric.autoMaxWidth" },
      defaultValue: true,
      childrenCondition: () => true,
      children: [
        {
          key: "taskbarLyricAutoAdjustOccupiedSpace",
          type: "switch",
          binding: { store: "settings", path: "system.taskbarLyric.autoAdjustOccupiedSpace" },
          defaultValue: false,
          visible: () => useSettingsStore().system.taskbarLyric.autoMaxWidth === true,
          tag: { text: "Beta" },
        },
        {
          key: "taskbarLyricMaxWidth",
          type: "slider",
          binding: { store: "settings", path: "system.taskbarLyric.maxWidth" },
          visible: () => useSettingsStore().system.taskbarLyric.autoMaxWidth === false,
          min: 200,
          max: 800,
          step: 20,
          defaultValue: 400,
          marks: { 200: "200", 400: "400", 800: "800" },
        },
      ],
    },
    {
      key: "taskbarLyricLeftMargin",
      type: "number",
      binding: { store: "settings", path: "system.taskbarLyric.leftMargin" },
      min: 0,
      max: 500,
      defaultValue: 0,
    },
    {
      key: "taskbarLyricRightMargin",
      type: "number",
      binding: { store: "settings", path: "system.taskbarLyric.rightMargin" },
      min: 0,
      max: 500,
      defaultValue: 0,
    },
    {
      key: "taskbarLyricColorMode",
      type: "select",
      binding: { store: "settings", path: "system.taskbarLyric.colorMode" },
      options: [
        { value: "taskbar", labelKey: "settings.taskbarLyricColorMode.taskbar" },
        { value: "taskbarInverse", labelKey: "settings.taskbarLyricColorMode.taskbarInverse" },
        { value: "light", labelKey: "settings.taskbarLyricColorMode.light" },
        { value: "dark", labelKey: "settings.taskbarLyricColorMode.dark" },
      ],
      defaultValue: "taskbar",
    },
    {
      key: "taskbarLyricShowBackground",
      type: "switch",
      binding: { store: "settings", path: "system.taskbarLyric.showBackground" },
      defaultValue: false,
    },
    {
      key: "taskbarLyricFontSize",
      type: "slider",
      binding: { store: "settings", path: "system.taskbarLyric.fontSize" },
      min: 12,
      max: 20,
      step: 1,
      defaultValue: 14,
      marks: { 12: "12", 14: "14", 17: "17", 20: "20" },
    },
    {
      key: "taskbarLyricFontWeight",
      type: "slider",
      binding: { store: "settings", path: "system.taskbarLyric.fontWeight" },
      min: 100,
      max: 900,
      step: 100,
      defaultValue: 400,
      marks: { 100: "100", 400: "400", 700: "700", 900: "900" },
    },
    {
      key: "taskbarLyricShowCover",
      type: "switch",
      binding: { store: "settings", path: "system.taskbarLyric.showCover" },
      defaultValue: true,
    },
    {
      key: "taskbarLyricWordByWord",
      type: "switch",
      binding: { store: "settings", path: "system.taskbarLyric.wordByWord" },
      defaultValue: true,
    },
    {
      key: "taskbarLyricDoubleLine",
      type: "switch",
      binding: { store: "settings", path: "system.taskbarLyric.doubleLine" },
      defaultValue: true,
    },
    {
      key: "taskbarLyricShowTranslation",
      type: "switch",
      binding: { store: "settings", path: "system.taskbarLyric.showTranslation" },
      defaultValue: true,
    },
  ],
};

export const lyricAMLLOptimizeSection: SettingSection = {
  id: "lyricAMLLOptimize",
  icon: IconLucideWandSparkles,
  group: "settings.sectionGroup.advancedLyricEffects",
  visible: () => lyricEngine() === "amll",
  items: [
    {
      key: "amllCleanUnintentionalOverlaps",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllCleanUnintentionalOverlaps" },
      defaultValue: true,
    },
    {
      key: "amllTryAdvanceStartTime",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllTryAdvanceStartTime" },
      defaultValue: true,
    },
    {
      key: "amllSyncMainAndBackgroundLines",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllSyncMainAndBackgroundLines" },
      defaultValue: true,
    },
    {
      key: "amllNormalizeSpaces",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllNormalizeSpaces" },
      defaultValue: true,
    },
    {
      key: "amllResetLineTimestamps",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllResetLineTimestamps" },
      defaultValue: true,
    },
  ],
};

export const lyricSpringSection: SettingSection = {
  id: "lyricSpring",
  icon: IconLucideActivity,
  group: "settings.sectionGroup.advancedLyricEffects",
  items: [
    {
      key: "springPreset",
      type: "select",
      binding: { store: "settings", path: "lyric.springPreset" },
      options: [
        { value: "default", labelKey: "settings.springPreset.default" },
        { value: "smooth", labelKey: "settings.springPreset.smooth" },
        { value: "responsive", labelKey: "settings.springPreset.responsive" },
        { value: "jello", labelKey: "settings.springPreset.jello" },
        { value: "heavy", labelKey: "settings.springPreset.heavy" },
        { value: "noBounce", labelKey: "settings.springPreset.noBounce" },
        { value: "custom", labelKey: "settings.springPreset.custom" },
      ],
      defaultValue: "default",
      visible: () => lyricEngine() === "physics",
    },
    {
      key: "useAMSpring",
      type: "switch",
      binding: { store: "settings", path: "lyric.useAMSpring" },
      defaultValue: true,
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
  ],
};

export const lyricSpringDebugSection: SettingSection = {
  id: "lyricSpringDebug",
  icon: IconLucideSlidersHorizontal,
  group: "settings.sectionGroup.advancedLyricEffects",
  visible: () =>
    lyricEngine() === "physics" ||
    (lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring),
  items: [
    {
      key: "springMass",
      type: "slider",
      binding: { store: "settings", path: "lyric.springMass" },
      min: 0.1,
      max: 5,
      step: 0.1,
      defaultValue: 0.9,
      marks: { 0.1: "0.1", 0.9: "0.9", 5: "5" },
      visible: () => lyricEngine() === "physics",
      dimmed: () => useSettingsStore().lyric.springPreset !== "custom",
    },
    {
      key: "springDamping",
      type: "slider",
      binding: { store: "settings", path: "lyric.springDamping" },
      min: 1,
      max: 50,
      step: 0.5,
      defaultValue: 15,
      marks: { 1: "1", 15: "15", 50: "50" },
      visible: () => lyricEngine() === "physics",
      dimmed: () => useSettingsStore().lyric.springPreset !== "custom",
    },
    {
      key: "springStiffness",
      type: "slider",
      binding: { store: "settings", path: "lyric.springStiffness" },
      min: 10,
      max: 300,
      step: 5,
      defaultValue: 90,
      marks: { 10: "10", 90: "90", 300: "300" },
      visible: () => lyricEngine() === "physics",
      dimmed: () => useSettingsStore().lyric.springPreset !== "custom",
    },
    {
      key: "amllVerticalSpringMass",
      type: "slider",
      binding: { store: "settings", path: "lyric.amllVerticalSpringMass" },
      min: 0.1,
      max: 5,
      step: 0.1,
      defaultValue: 1,
      marks: { 0.1: "0.1", 1: "1", 5: "5" },
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllVerticalSpringDamping",
      type: "slider",
      binding: { store: "settings", path: "lyric.amllVerticalSpringDamping" },
      min: 0,
      max: 40,
      step: 0.5,
      defaultValue: 15,
      marks: { 0: "0", 15: "15", 40: "40" },
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllVerticalSpringStiffness",
      type: "slider",
      binding: { store: "settings", path: "lyric.amllVerticalSpringStiffness" },
      min: 1,
      max: 300,
      step: 1,
      defaultValue: 100,
      marks: { 1: "1", 100: "100", 300: "300" },
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllVerticalSpringSoft",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllVerticalSpringSoft" },
      defaultValue: false,
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllScaleSpringMass",
      type: "slider",
      binding: { store: "settings", path: "lyric.amllScaleSpringMass" },
      min: 0.1,
      max: 5,
      step: 0.1,
      defaultValue: 1,
      marks: { 0.1: "0.1", 1: "1", 5: "5" },
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllScaleSpringDamping",
      type: "slider",
      binding: { store: "settings", path: "lyric.amllScaleSpringDamping" },
      min: 0,
      max: 40,
      step: 0.5,
      defaultValue: 20,
      marks: { 0: "0", 20: "20", 40: "40" },
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllScaleSpringStiffness",
      type: "slider",
      binding: { store: "settings", path: "lyric.amllScaleSpringStiffness" },
      min: 1,
      max: 300,
      step: 1,
      defaultValue: 100,
      marks: { 1: "1", 100: "100", 300: "300" },
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
    {
      key: "amllScaleSpringSoft",
      type: "switch",
      binding: { store: "settings", path: "lyric.amllScaleSpringSoft" },
      defaultValue: false,
      visible: () => lyricEngine() === "amll" && useSettingsStore().lyric.useAMSpring,
    },
  ],
};

export const lyricLayoutSection: SettingSection = {
  id: "lyricLayout",
  icon: IconLucideSlidersHorizontal,
  group: "settings.sectionGroup.advancedLyricEffects",
  items: [
    {
      key: "alignPosition",
      type: "slider",
      binding: { store: "settings", path: "lyric.alignPosition" },
      min: 0.1,
      max: 0.9,
      step: 0.05,
      defaultValue: 0.35,
      marks: { 0.1: "0.1", 0.35: "0.35", 0.9: "0.9" },
    },
    {
      key: "wordFadeWidth",
      type: "slider",
      binding: { store: "settings", path: "lyric.wordFadeWidth" },
      min: 0.1,
      max: 1,
      step: 0.1,
      defaultValue: 0.5,
      marks: { 0.1: "0.1", 0.5: "0.5", 1: "1" },
    },
    {
      key: "inactiveAlpha",
      type: "slider",
      binding: { store: "settings", path: "lyric.inactiveAlpha" },
      min: 0,
      max: 1,
      step: 0.05,
      defaultValue: 0.2,
      marks: { 0: "0", 0.2: "0.2", 1: "1" },
      visible: () => lyricEngine() === "physics",
    },
  ],
};

const externalLyricCategory: SettingCategory = {
  id: "externalLyric",
  icon: IconLucideSparkles,
  sections: [
    desktopLyricSection,
    dynamicIslandSection,
    ...(navigator.platform.startsWith("Win") ? [taskbarLyricSection] : []),
    lyricAMLLOptimizeSection,
    lyricSpringSection,
    lyricSpringDebugSection,
    lyricLayoutSection,
  ],
};

export default externalLyricCategory;

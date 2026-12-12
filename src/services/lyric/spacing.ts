import type { LyricData } from "@shared/types/lyrics";
import type { Track } from "@shared/types/player";
import { lyricVersionOffsetKey } from "@shared/utils/lyricVersion";
import type { LyricSettings } from "@/types/settings";

/**
 * 解析歌词版本实际采用的分词策略，单个版本可覆盖全局设置
 * @param settings - 当前歌词显示设置
 * @param track - 正在展示的曲目
 * @param source - 正在展示的歌词来源
 * @returns 原版分词、强制空格或自动判断
 */
export const getLyricSpacing = (
  settings: LyricSettings,
  track: Track | null,
  source: LyricData,
): "original" | "spaces" | "auto" => {
  const version =
    track && source?.versionId
      ? settings.lyricVersionSpacing[lyricVersionOffsetKey(track, source.versionId)]
      : undefined;
  if (version) return version;
  if (!settings.forceSyllableSpacing) return "auto";
  return settings.preserveAppleSyllableSpacing && source?.provider === "appleMusic"
    ? "original"
    : "spaces";
};

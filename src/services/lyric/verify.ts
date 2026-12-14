/**
 * 候选歌词验证：只放行与基准同版本的第三方歌词
 */

import type { Track } from "@shared/types/player";
import type { LyricFormat } from "@shared/types/lyrics";
import type { LyricLine } from "lyric-kit";

import { compareLyrics, parseLyric, transformLyricText } from "lyric-kit";
import type { ResolvedLyric } from "./resolve";
import { parseLyric as parsePlayerLyric } from "@/utils/lyric/parse";

/** 自动平移上限，偏移再大更可能是不同版本 */
const MAX_AUTO_SHIFT_MS = 10_000;

/**
 * 判断解析后的歌词是否包含逐字时间信息
 * @param lines - 歌词行数组
 * @returns 是否存在包含多个音节的逐字行
 */
export const hasWordTiming = (lines: LyricLine[]): boolean =>
  lines.some((line) => line.words.length > 1);

/**
 * 解析主歌词用于比较和判断逐字时间
 * @param format - 歌词格式
 * @param content - 歌词原文
 * @returns 歌词行，无法解析时为空数组
 */
export const parseMainLines = (format: LyricFormat, content: string): LyricLine[] => {
  try {
    if (format === "lrcn") return parsePlayerLyric({ content }, format);
    const kitFormat =
      format === "ttmlLine" ? "ttml" : format === "lqe" ? "lys" : format === "lnt" ? "lrc" : format;
    return parseLyric({ content, format: kitFormat }).lines;
  } catch {
    return [];
  }
};

/**
 * 验证候选歌词是否与基准同版本
 * 误拒只会保留基准歌词，因此无法判断时一律不放行
 * @param baselineLines - 基准歌词行
 * @param candidateLines - 候选歌词行
 * @param candidate - 候选歌词
 * @param track - 歌曲信息
 * @returns 可用的候选歌词，需要平移时带上校正量；不通过时为 null
 */
export const verifyCandidate = async <T extends ResolvedLyric>(
  baselineLines: LyricLine[],
  candidateLines: LyricLine[],
  candidate: T,
  track: Track,
): Promise<T | null> => {
  const options = {
    matchMetadata: { title: track.title, artists: track.artists.map((artist) => artist.name) },
  };
  let comparison = compareLyrics(baselineLines, candidateLines, options);
  if (
    comparison.verdict === "different" &&
    typeof window !== "undefined" &&
    window.api?.opencc?.convertBatch
  ) {
    // 平台间简繁不一致很常见，统一后再判断一次
    const convert = (texts: string[]): Promise<string[]> =>
      window.api.opencc.convertBatch(texts, "t2s");
    const [baseline, other] = await Promise.all([
      transformLyricText(baselineLines, convert),
      transformLyricText(candidateLines, convert),
    ]);
    comparison = compareLyrics(baseline, other, options);
  }
  if (comparison.verdict === "same") return candidate;
  if (comparison.verdict === "shifted" && Math.abs(comparison.offsetMs) <= MAX_AUTO_SHIFT_MS) {
    return { ...candidate, source: { ...candidate.source, timeShiftMs: -comparison.offsetMs } };
  }
  if (comparison.verdict === "different" && candidate.source.platform) {
    // 错误映射还会影响 TTML 和本地歌词库查询
    void window.api.lyrics.forgetMatch(track, candidate.source.platform);
  }
  return null;
};

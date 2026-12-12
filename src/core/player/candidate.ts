import type { RepeatMode, ShuffleMode, Track } from "@shared/types/player";
import { shouldSkipKeywordTrack } from "@/utils/preset/skipKeywords";

/** 候选歌曲计算上下文 */
export interface CandidateContext {
  playIndex: number;
  queue: readonly Track[];
  fmMode: boolean;
  skipKeywordsSongs: boolean;
  skipTrackKeywords: readonly string[];
  shuffleMode: ShuffleMode;
  repeatMode?: RepeatMode;
}

/** 候选查找结果 */
export interface CandidateResult {
  track: Track;
  index: number;
}

/**
 * 计算下一首预载候选 Track
 * @param ctx - 计算上下文
 * @returns 候选 Track 及位置，不存在则返回 null
 */
export const getNextTrackCandidate = (ctx: CandidateContext): CandidateResult | null => {
  if (ctx.fmMode) return null;
  const len = ctx.queue.length;
  if (len <= 1) return null;
  const stopAtEnd = ctx.shuffleMode === "on" || ctx.repeatMode === "off";
  // 随机或顺序停止模式到达队尾时不回绕预载
  if (stopAtEnd && ctx.playIndex >= len - 1) return null;

  let candidateIndex = (ctx.playIndex + 1) % len;
  let count = 0;

  while (count < len) {
    // 随机或顺序停止模式跨过队尾不回绕
    if (stopAtEnd && candidateIndex >= len) return null;
    const track = ctx.queue[candidateIndex];
    if (track) {
      if (!ctx.skipKeywordsSongs || !shouldSkipKeywordTrack(track, ctx.skipTrackKeywords)) {
        return { track, index: candidateIndex };
      }
    }
    candidateIndex = stopAtEnd ? candidateIndex + 1 : (candidateIndex + 1) % len;
    count++;
  }

  return null;
};

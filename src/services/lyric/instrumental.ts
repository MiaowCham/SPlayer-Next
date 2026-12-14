import { ALL_PLATFORMS, type Platform } from "@shared/types/platform";
import type { Track } from "@shared/types/player";
import type { LyricMatchResult } from "@shared/types/lyrics";
import { parseMainLines } from "./verify";

const CACHE_KEY = "lyrics.instrumental.v1";
const ttl = 7 * 24 * 60 * 60 * 1000;
const limit = 512;

/** 忽略过期及异常数据，避免损坏的缓存中断播放 */
const readCache = (): Map<string, number> => {
  try {
    const entries = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "[]");
    const cache = new Map<string, number>();
    for (const [key, expiry] of entries.slice(-limit)) {
      if (typeof key === "string" && Number.isFinite(expiry) && expiry > Date.now())
        cache.set(key, expiry);
    }
    return cache;
  } catch {
    return new Map();
  }
};
const cache = shallowReactive(readCache());

/** 按曲目和搜索信息隔离不同版本 */
const trackKey = (track: Track): string =>
  JSON.stringify([
    track.source,
    track.serverId,
    track.id,
    track.cueStartMs,
    track.title,
    track.artists.map((a) => a.name),
    track.duration,
  ]);

/** 查询三方均无实质歌词的有效判断，不影响手动指定的歌词 */
export const isCachedInstrumental = (track: Track): boolean =>
  (cache.get(trackKey(track)) ?? 0) > Date.now();

/** 清除全量或单曲纯音乐缓存 */
export const clearInstrumental = (track?: Track): void => {
  if (track) cache.delete(trackKey(track));
  else cache.clear();
  saveCache();
};

/** 缓存不可写时仍允许当前会话使用判断 */
const saveCache = (): void => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify([...cache]));
  } catch {
    // 存储空间不足不影响播放
  }
};

/** 仅识别明确的纯音乐占位或全篇署名，无法解析和权限提示均不作为证据 */
export const isInstrumentalResponse = (result: LyricMatchResult): boolean => {
  if (result.instrumental) return true;
  // 大部分曲目不含占位词与署名，直接避免重复解析整个逐字时间轴
  if (
    !/纯音乐|純音樂|instrumental|作词|作曲|编曲|制作人|混音|录音|出品|[词曲]\s*[:：]|composer|arranger|lyrics by|composed by/iu.test(
      result.content,
    )
  )
    return false;
  const lines = parseMainLines(result.format, result.content)
    .map((line) =>
      line.words
        .map((word) => word.word)
        .join("")
        .trim(),
    )
    .filter(Boolean);
  return (
    lines.length > 0 &&
    lines.every(
      (line) =>
        /^(?:纯音乐|純音樂|纯音乐，请欣赏|純音樂，請欣賞|此歌曲为没有填词的纯音乐，请您欣赏|此歌曲为纯音乐，请欣赏|instrumental|instrumental music)[。.!！]?$/iu.test(
          line,
        ) ||
        /^(?:作词|作曲|编曲|制作人|混音|录音|出品|词|曲|composer|arranger|lyrics by|composed by)\s*[:：]/iu.test(
          line,
        ),
    )
  );
};

/** 同一轮所有内置平台都明确返回纯音乐时才写入判断 */
export const cacheInstrumental = (track: Track, platforms: Set<Platform>): void => {
  if (!ALL_PLATFORMS.every((platform) => platforms.has(platform))) return;
  const key = trackKey(track);
  cache.delete(key);
  cache.set(key, Date.now() + ttl);
  if (cache.size > limit) cache.delete(cache.keys().next().value!);
  saveCache();
};

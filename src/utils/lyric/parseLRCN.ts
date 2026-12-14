import type { LyricLine, LyricWord } from "@shared/types/lyrics";
import type { Platform } from "@shared/types/platform";
import { MAX_TIME, parseTime } from "./timestamp";
import { createDuetResolver } from "./duet";

interface ParsedLine {
  line: LyricLine;
  id?: string;
}

export interface ParsedLRCN {
  lines: LyricLine[];
  lineIds: Map<LyricLine, string>;
  offset: number;
}

export interface ParsedLNTLine {
  id?: string;
  isBG: boolean;
  text: string;
  words: LyricWord[];
  startTime?: number;
  hasTimedWords: boolean;
}

const TIME_RE = /^\d+(?::\d+){0,2}(?:\.\d{1,3})?$/;

/** 将 LRCN 使用的 SMIL 时钟值转换为毫秒。 */
const parseSmilTime = (value: string): number | null => {
  const text = value.trim();
  if (!TIME_RE.test(text)) return null;
  const parts = text.split(":");
  const last = parts.pop()!;
  const [secondText, fraction = ""] = last.split(".");
  const second = Number(secondText);
  const minute = parts.length > 0 ? Number(parts.pop()) : 0;
  const hour = parts.length > 0 ? Number(parts.pop()) : 0;
  if (![hour, minute, second].every(Number.isFinite)) return null;
  const ms = fraction ? Number(fraction.padEnd(3, "0").slice(0, 3)) : 0;
  return Math.min(((hour * 60 + minute) * 60 + second) * 1000 + ms, MAX_TIME);
};

const parseLrcStart = (value: string): number | null => {
  const match = /^(\d+):(\d+)(?:[.:](\d{1,3}))?$/.exec(value.trim());
  return match ? parseTime(match[1], match[2], match[3] ?? "0") : null;
};

const parseStart = (value: string): number | null => parseSmilTime(value) ?? parseLrcStart(value);

const emptyLine = (
  startTime: number,
  endTime: number,
  words: LyricWord[],
  isBG = false,
  isDuet = false,
): LyricLine => ({
  words,
  translatedLyric: "",
  romanLyric: "",
  startTime,
  endTime,
  isBG,
  isDuet,
});

const applyOffset = (time: number, offset: number): number => Math.max(0, time + offset);

const resolveOffset = (text: string, platform?: Platform): number => {
  let common = 0;
  let platformOffset: number | undefined;
  for (const match of text.matchAll(/^\[offset:([^\]]+)\]$/gim)) {
    const [targetText, valueText] = match[1].split("@");
    const target = valueText === undefined ? undefined : targetText.trim().toLowerCase();
    const value = Number(valueText ?? targetText);
    if (!Number.isFinite(value)) continue;
    if (!target) common = value;
    else if (platform && target === platform) platformOffset = value;
  }
  return platformOffset ?? common;
};

/** 解析行内定时，保留隐式首片段和歌词原有空白 */
const parseWords = (body: string, lineStart: number, isLnt = false): LyricWord[] => {
  const matches = [...body.matchAll(/<([^,<>]+)(?:,([^<>]+))?>/g)].filter(
    (match) => parseStart(match[1]) !== null,
  );
  const words: LyricWord[] = [];
  const prefix = body.slice(0, matches[0]?.index ?? body.length);
  // LNT 隐式首音节的边界空格用于分隔发音，主歌词保留原文
  const firstText = isLnt ? prefix.trim() : prefix;
  if (firstText) words.push({ word: firstText, startTime: lineStart, endTime: 0 });
  for (const [index, match] of matches.entries()) {
    const startTime = parseStart(match[1])!;
    const previous = words.at(-1);
    if (previous && !previous.endTime && startTime > previous.startTime)
      previous.endTime = startTime;
    const word = body.slice(
      match.index + match[0].length,
      matches[index + 1]?.index ?? body.length,
    );
    if (!word) continue;
    const end = match[2] ? parseStart(match[2]) : null;
    words.push({ word, startTime, endTime: end && end > startTime ? end : 0 });
  }
  return words;
};

/** 背景歌词常以括号包裹，逐字标签可能将首尾括号拆到不同单词中。 */
export const stripBackgroundBrackets = (words: LyricWord[]): void => {
  while (words.length && !words[0].word.trim()) words.shift();
  while (words.length && !words.at(-1)!.word.trim()) words.pop();
  const first = words[0];
  if (first && /^\s*[（(]/.test(first.word)) first.word = first.word.trimStart();
  if (first?.word.startsWith("(") || first?.word.startsWith("（")) {
    first.word = first.word.slice(1);
    if (!first.word) words.shift();
  }
  const last = words.at(-1);
  if (last && /[）)]\s*$/.test(last.word)) last.word = last.word.trimEnd();
  if (last?.word.endsWith(")") || last?.word.endsWith("）")) {
    last.word = last.word.slice(0, -1);
    if (!last.word) words.pop();
  }
};

/** 清除背景行正文最外层的中英文括号。 */
const stripBackgroundText = (text: string): string =>
  text
    .trim()
    .replace(/^[（(]\s*/, "")
    .replace(/\s*[）)]$/, "")
    .trim();

/** 读取 LRCN 声明的 Agent 类型。 */
const parseAgentTypes = (text: string): Map<string, string> => {
  const types = new Map<string, string>();
  for (const match of text.matchAll(/^\[agent:([^@,\]]+)@([^,\]]+)\]$/gim)) {
    types.set(match[2].trim(), match[1].trim().toLowerCase());
  }
  return types;
};

/**
 * 解析 LRCN 主歌词，保留行 ID 供 LNT 配对
 * @param text - LRCN 原文
 * @param platform - 平台专用偏移的匹配目标
 * @param durationMs - 媒体时长，未知时保留开放终点
 * @returns 歌词行、行 ID 索引与有效偏移
 */
export const parseLRCN = (text: string, platform?: Platform, durationMs?: number): ParsedLRCN => {
  const offset = resolveOffset(text, platform);
  const resolveDuet = createDuetResolver(parseAgentTypes(text));
  const parsed: ParsedLine[] = [];
  let previousMain: ParsedLine | null = null;
  let inMain = true;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const row = raw.trimStart();
    if (/^\[(lyrics|translate|transliteration)\s*:/i.test(row)) {
      previousMain = null;
      inMain = /^\[lyrics\s*:/i.test(row);
      continue;
    }
    if (!inMain) continue;
    if (
      !row ||
      row === "[Lyrics Next]" ||
      /^\[(version|timing|lang|songwriter|agent|by|offset):/i.test(row)
    )
      continue;
    const match = /^\[([^\]]+)\](.*)$/.exec(row);
    if (!match) continue;
    const tag = match[1].trim();
    const body = match[2];

    if (tag === "x-bg") {
      if (!previousMain) continue;
      const words = parseWords(body, previousMain.line.startTime);
      stripBackgroundBrackets(words);
      if (!words.length) continue;
      const line = emptyLine(
        words[0]?.startTime ?? previousMain.line.startTime,
        0,
        words,
        true,
        previousMain.line.isDuet,
      );
      parsed.push({ line, id: previousMain.id });
      continue;
    }
    const parts = tag.split(",").map((part) => part.trim());
    const start = parseStart(parts[0]);
    previousMain = null;
    if (start === null || parts.length > 4) continue;
    const end = parts[1] ? parseStart(parts[1]) : null;
    // 独占一行的三字段标签是段落，空正文时间点可用末尾逗号区分
    if (parts.length === 3 && end !== null && parts[2] && !body.trim()) continue;
    const agentId = parts[2] || undefined;
    const id = parts[3] || undefined;
    const words = parseWords(body, start);
    const current: ParsedLine = {
      line: emptyLine(start, end ?? 0, words, false, resolveDuet(agentId)),
      id,
    };
    parsed.push(current);
    previousMain = current;
  }
  // 以文件内时间推导区间，最后统一偏移，避免负偏移截断后丢失先后关系
  let mainEnd = 0;
  for (const [index, { line }] of parsed.entries()) {
    const last = line.words.at(-1);
    const threshold = Math.max(line.startTime, last?.startTime ?? 0);
    const knownEnd = line.words.reduce((latest, word) => Math.max(latest, word.endTime), 0);
    if (line.endTime <= line.startTime) {
      let fallback = durationMs && durationMs > threshold ? durationMs : MAX_TIME;
      if (last?.endTime && line.words.every((word) => word.endTime > word.startTime)) {
        fallback = knownEnd;
      } else if (line.isBG) {
        if (mainEnd > threshold) fallback = mainEnd;
      } else {
        for (let next = index + 1; next < parsed.length; next++) {
          const candidate = parsed[next].line;
          if (!candidate.isBG && candidate.startTime > threshold) {
            fallback = candidate.startTime;
            break;
          }
        }
      }
      line.endTime = Math.max(knownEnd, fallback);
    }
    if (!line.isBG) mainEnd = line.endTime;
    if (last && !last.endTime) last.endTime = line.endTime;
    line.startTime = applyOffset(line.startTime, offset);
    if (line.endTime !== MAX_TIME) line.endTime = applyOffset(line.endTime, offset);
    for (const word of line.words) {
      word.startTime = applyOffset(word.startTime, offset);
      if (word.endTime !== MAX_TIME) word.endTime = applyOffset(word.endTime, offset);
    }
  }
  const lineIds = new Map<LyricLine, string>();
  for (const item of parsed) if (item.id) lineIds.set(item.line, item.id);
  return { lines: parsed.map((item) => item.line), lineIds, offset };
};

/** 解析 LRCN Trans 的行标识、正文与逐字时间，供翻译/发音精确配对。 */
export const parseLNT = (text: string): ParsedLNTLine[] => {
  const result: ParsedLNTLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const match = /^\[([^\]]+)\](.*)$/.exec(raw.trimStart());
    if (!match) continue;
    const tag = match[1].trim();
    if (/^(translate|transliteration|lang):/i.test(tag)) continue;
    if (tag === "x-bg") {
      const words = parseWords(match[2], 0, true);
      stripBackgroundBrackets(words);
      result.push({
        isBG: true,
        text: stripBackgroundText(match[2].replace(/<[^>]+>/g, "")),
        words,
        hasTimedWords: /<[^>]+>/.test(match[2]),
      });
      continue;
    }
    const parts = tag.split(",").map((part) => part.trim());
    const id = parts.length >= 2 ? parts[1] : parts[0];
    if (!id || parseStart(id) !== null || /^\d+$/.test(id)) continue;
    const startTime = parts.length >= 2 ? (parseStart(parts[0]) ?? undefined) : undefined;
    const words = parseWords(match[2], startTime ?? 0, true);
    result.push({
      id,
      isBG: false,
      text: match[2].replace(/<[^>]+>/g, "").trim(),
      words,
      startTime,
      hasTimedWords: /<[^>]+>/.test(match[2]),
    });
  }
  return result;
};

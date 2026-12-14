import {
  alignRomanization,
  parseLRC,
  parseQRC,
  parseYRC,
  parseKRC,
  parseLyS,
  parseSRT,
  parseASS,
} from "lyric-kit";
import type { LyricFormat, LyricInput, LyricLine } from "@shared/types/lyrics";
import { DEFAULT_LYRIC_FORMAT_ORDER } from "@shared/types/lyrics";
import { parseTTML } from "./parseTTML";
import { parseLQEInput } from "./parseLQE";
import { parseLNT, parseLRCN, stripBackgroundBrackets } from "./parseLRCN";
import { parseLrcnV3, parseLrcnSidecar } from "@shared/utils/lrcnV3";
import { PLATFORM_SHORT_NAME } from "@shared/types/platform";
import { createDuetResolver } from "./duet";
import { normalizeKangxi } from "./kangxi";
import { pickTranslationIndex } from "./translationLanguage";

export interface ParseLyricOptions {
  /** 已知的音频时长，用于推导旧版歌词末行并校验显式时间 */
  durationMs?: number;
  detectBackground?: boolean;
  platform?: import("@shared/types/platform").Platform;
  fallbackTranslation?: boolean;
  /** 是否将康熙部首等非标准汉字还原为标准汉字 */
  normalizeNonStandardHan?: boolean;
}

/**
 * 从外部歌词列表中选出最优格式的索引
 * @param lyrics   外部歌词列表
 * @param priority 自定义格式优先级
 * @returns 最优格式的索引，无可用歌词时返回 -1
 */
export const bestExternalIndex = (
  lyrics: { format: LyricFormat }[],
  priority?: readonly LyricFormat[],
): number => {
  if (lyrics.length === 0) return -1;
  const order = priority && priority.length > 0 ? priority : DEFAULT_LYRIC_FORMAT_ORDER;
  let bestIdx = 0;
  let bestPriority = order.length;
  for (let i = 0; i < lyrics.length; i++) {
    const p = order.indexOf(lyrics[i].format);
    const rank = p === -1 ? order.length : p;
    if (rank < bestPriority) {
      bestPriority = rank;
      bestIdx = i;
    }
  }
  return bestIdx;
};

/**
 * 根据内容特征检测歌词格式
 * 用于内嵌歌词等无扩展名的场景
 * @param text 歌词文本内容
 * @returns 检测到的格式，默认 "lrc"
 */
export const detectFormat = (text: string): LyricFormat => {
  const trimmed = text.trimStart();
  if (/^\[Lyricify Quick Export\]$/im.test(text)) return "lqe";
  // 主文件可以嵌入 LNT，优先按首个声明判别
  if (/^\[[ \t]*Lyrics Next[ \t]*\]/i.test(trimmed)) return "lrcn";
  if (
    /^\[[ \t]*(?:translate|transliteration)\s*:\s*format\s*@\s*(?:lrcn\s*trans|lnt)\s*\]/im.test(
      text,
    )
  ) {
    return "lnt";
  }
  if (/^\[Lyrics Next\]$/im.test(text) || /^\[(?:version:2\.\d+|timing:)/im.test(text)) {
    return "lrcn";
  }
  // ASS
  if (trimmed.startsWith("[Script Info]") || /^\[V4\+? Styles\]/m.test(text)) return "ass";
  // SRT：序号 + 时间行
  if (/^\d+\r?\n\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(trimmed)) return "srt";
  // TTML / QRC XML
  if (trimmed.startsWith("<?xml") || trimmed.startsWith("<")) {
    if (/LyricContent="|<QrcInfos|<Lyric_/.test(text)) return "qrc";
    if (trimmed.startsWith("<tt") || /<tt\s/i.test(text)) {
      // 没有带时间的 span 时是逐行 TTML，仍复用 TTML 解析器但独立参与格式排序。
      return /<span\b[^>]*(?:begin|end)\s*=/i.test(text) ? "ttml" : "ttmlLine";
    }
  }
  // YRC：[起始,时长](起始,时长,0)
  if (/\[\d+,\d+\]\(\d+,\d+,\d+\)/.test(text)) return "yrc";
  // QRC 纯文本：[起始,时长]文字(起始,时长)
  if (/\[\d+,\d+\][^[\n]+\(\d+,\d+\)/.test(text)) return "qrc";
  // LyS：[属性码]文字(起始,时长)
  if (/^\[\d\][^[\]]+\(\d+,\d+\)/m.test(text)) return "lys";
  // 兜底 LRC
  return "lrc";
};

/**
 * 根据格式类型解析歌词文本
 * @param text 歌词文本内容
 * @param format 歌词格式
 * @param preferredLang 偏好翻译语言标签
 * @returns 解析后的歌词行数组
 */
const parseContent = (
  text: string,
  format: LyricFormat,
  preferredLang = "",
  options: ParseLyricOptions = {},
): LyricLine[] => {
  const detectBackground = options.detectBackground !== false;
  switch (format) {
    case "ttml":
    case "ttmlLine":
      return parseTTML(text, preferredLang, options.fallbackTranslation);
    case "qrc":
      return parseQRC(text, { detectBackground }).lines;
    case "krc":
      return parseKRC(text, { detectBackground }).lines;
    case "yrc":
      // NCM 旧缓存的逐行翻译可能沿用主歌词的 YRC 标签
      if (/^\s*\[\d+:\d+/m.test(text) && !/\[\d+,\d+\]\(/.test(text))
        return parseLRC(text, { detectBackground }).lines;
      return parseYRC(text, { detectBackground }).lines;
    case "lrc":
      return parseLRC(text, { detectBackground }).lines;
    case "lrcn":
      return parseLyric({ content: text }, "lrcn", preferredLang, options);
    case "lnt":
      return [];
    case "lys":
      return parseLyS(text).lines;
    case "lqe":
      return [];
    case "srt":
      return parseSRT(text).lines;
    case "ass":
      return parseASS(text).lines;
  }
};

/**
 * 解析歌词
 * @param input - 主歌词及可选翻译、发音
 * @param format - 主歌词格式
 * @param preferredLang - 偏好翻译语言标签
 * @param options - 解析选项
 * @returns 带展示标记和发音的歌词行
 */
export const parseLyric = (
  input: LyricInput,
  format: LyricFormat,
  preferredLang = "",
  options: ParseLyricOptions = {},
): LyricLine[] => {
  // 非标准汉字还原默认开启，可由设置关闭
  const normalizeHan =
    options.normalizeNonStandardHan === false ? (text: string): string => text : normalizeKangxi;
  if (format === "lrc" && /^\s*\[[ \t]*Lyrics Next[ \t]*\]/.test(input.content)) format = "lrcn";
  if (format === "lrcn") {
    const version = /^\[[ \t]*version[ \t]*:[ \t]*([^\]\s]+)/m.exec(
      input.content.replace(/^\uFEFF/, ""),
    )?.[1];
    if (version && !/^2\.\d+$/.test(version))
      return renderLrcnV3(input, preferredLang, options, normalizeHan);
  }
  const content = normalizeHan(input.content);
  if (format === "lqe") return parseLyric(parseLQEInput(content), "lys", preferredLang, options);
  const embedded =
    format === "lrcn"
      ? splitEmbeddedLrcn(content, preferredLang, options.fallbackTranslation)
      : null;
  const mainContent = embedded?.content ?? content;
  const parsedLrcn =
    format === "lrcn" ? parseLRCN(mainContent, options.platform, options.durationMs) : null;
  const lines = parsedLrcn?.lines ?? parseContent(content, format, preferredLang, options);
  const translation = input.translation ?? embedded?.translation;
  const translationFormat = input.translationFormat ?? embedded?.translationFormat;
  if (translation && translationFormat) {
    if (translationFormat === "lnt" && parsedLrcn) {
      pairLNT(
        lines,
        parsedLrcn.lineIds,
        parseLNT(normalizeHan(translation)),
        "translatedLyric",
        parsedLrcn.offset,
      );
    } else {
      const translated = parseContent(normalizeHan(translation), translationFormat, "", options);
      // NCM 括号译文可能对应独立主句，优先信任 YRC 中唯一的同时间戳声部
      if (format === "yrc" && (translationFormat === "lrc" || translationFormat === "yrc")) {
        const main = new Set(lines.filter((line) => !line.isBG).map((line) => line.startTime));
        const background = new Set(lines.filter((line) => line.isBG).map((line) => line.startTime));
        for (const line of translated) {
          if (line.isBG && main.has(line.startTime) && !background.has(line.startTime)) {
            line.isBG = false;
          }
        }
      }
      pairTranslation(lines, translated, "translatedLyric");
    }
  }
  const externalWordRomaji = input.romajiFormat === "lnt" ? input.romaji : undefined;
  const romaji =
    input.romajiFormat === "lnt" ? embedded?.romaji : (input.romaji ?? embedded?.romaji);
  const romajiFormat =
    input.romajiFormat === "lnt"
      ? embedded?.romajiFormat
      : (input.romajiFormat ?? embedded?.romajiFormat);
  if (romaji && romajiFormat) {
    if (romajiFormat !== "lnt") {
      const romajiLines =
        format === "lrcn" && romajiFormat === "lrc"
          ? parseLRCN(normalizeHan(romaji), options.platform).lines
          : parseContent(normalizeHan(romaji), romajiFormat, "", options);
      pairTranslation(lines, romajiLines, "romanLyric", romajiFormat !== "lrc");
    }
  }
  const wordRomaji = externalWordRomaji ?? embedded?.wordRomaji;
  if (wordRomaji && parsedLrcn) {
    pairLNT(
      lines,
      parsedLrcn.lineIds,
      parseLNT(normalizeHan(wordRomaji)),
      "romanLyric",
      parsedLrcn.offset,
    );
  }
  removeDuplicateRomanization(lines);
  return lines;
};

/**
 * 规范用于整行音译比较的文本，忽略大小写、空白和标点差异。
 * @param text - 待比较文本
 * @returns 规范化后的整行文本
 */
const comparableLineText = (text: string): string => text.toLowerCase().replace(/[\s\p{P}]+/gu, "");

/** 主歌词与对应的整行音译内容一致时，分别移除逐行或逐字音译。 */
const removeDuplicateRomanization = (lines: LyricLine[]): void => {
  for (const line of lines) {
    const main = comparableLineText(lineText(line));
    if (!main) continue;
    const lineRoman = comparableLineText(line.romanLyric);
    const wordRoman = comparableLineText(line.words.map((word) => word.romanWord ?? "").join(""));
    if (lineRoman === main) line.romanLyric = "";
    if (wordRoman === main) {
      for (const word of line.words) delete word.romanWord;
    }
  }
};

/**
 * 先按原始时间和 ID 关联，再对可见文本做字形转换和偏移
 * @param input - 主文件和外置歌词
 * @param preferredLang - 首选语言
 * @param options - 播放选项
 * @param normalize - 正文规范化函数
 */
function renderLrcnV3(
  input: LyricInput,
  preferredLang: string,
  options: ParseLyricOptions,
  normalize: (text: string) => string,
): LyricLine[] {
  const { rows, agents, offsets, sections } = parseLrcnV3(input.content, options.durationMs);
  const platform = options.platform;
  const offset =
    (platform &&
      (offsets.get(platform) ?? offsets.get(PLATFORM_SHORT_NAME[platform].toLowerCase()))) ??
    offsets.get("") ??
    0;
  const duet = createDuetResolver(agents);
  const lineIds = new Map<LyricLine, string>();
  let direction = false;
  const lines = rows.map((row): LyricLine => {
    if (!row.isBG) direction = row.agent ? duet(row.agent) : false;
    const line: LyricLine = {
      startTime: row.startTime,
      endTime: row.endTime,
      isBG: row.isBG,
      isDuet: direction,
      translatedLyric: "",
      romanLyric: "",
      words: row.words.map((word) => ({ ...word, word: normalize(word.word) })),
    };
    lineIds.set(line, row.id);
    return line;
  });
  for (const kind of ["translate", "transliteration"] as const) {
    const translation = kind === "translate";
    const field = translation ? "translatedLyric" : "romanLyric";
    const external = translation ? input.translation : input.romaji;
    const format = translation ? input.translationFormat : input.romajiFormat;
    const candidates = sections.filter((section) => section.kind === kind);
    const selected = pickTranslationIndex(
      candidates,
      preferredLang,
      translation ? options.fallbackTranslation : true,
    );
    let section = candidates[selected];
    if (external && format) {
      if (format === "lnt" && !/^\s*\[\s*version\s*:\s*3\./.test(external)) {
        // 已有 v2 歌词库可另存仅含 ID 的旧版外置 LNT
        pairLNT(lines, lineIds, parseLNT(external), field);
        continue;
      }
      if (format !== "lrc" && format !== "lnt") {
        pairTranslation(
          lines,
          parseContent(normalize(external), format, preferredLang, options),
          field,
        );
        continue;
      }
      section = parseLrcnSidecar(external, rows, kind, format);
    }
    if (!section) continue;
    for (const [index, row] of rows.entries()) {
      const entry = section.entries.get(row);
      if (!entry) continue;
      const line = lines[index];
      const text = normalize(entry.text);
      if (translation || !entry.words.length) {
        line[field] = text;
      } else {
        alignLntRomanWords(
          line.words,
          entry.words.map((word) => ({ ...word, word: normalize(word.word) })),
          0,
        );
        if (!line.words.some((word) => word.romanWord)) line.romanLyric = text;
        line.preserveRomanizationSpacing = /\s/u.test(text.trim());
      }
    }
  }
  // 等发音时间配对完成后再移除独立的括号词，保留实际演唱起点
  for (const line of lines) {
    if (!line.isBG) continue;
    stripBackgroundBrackets(line.words);
    if (line.words.length) line.startTime = Math.min(...line.words.map((word) => word.startTime));
    line.translatedLyric = line.translatedLyric.replace(/^\s*[（(]|[）)]\s*$/gu, "");
    line.romanLyric = line.romanLyric.replace(/^\s*[（(]|[）)]\s*$/gu, "");
  }
  if (offset) {
    for (const line of lines) {
      for (const span of [line, ...line.words]) {
        span.startTime = Math.max(0, span.startTime + offset);
        span.endTime = Math.max(0, span.endTime + offset);
      }
    }
  }
  removeDuplicateRomanization(lines);
  return lines;
}

/** 从 LRCN 内嵌的多歌词分段中提取主歌词、翻译和音译。 */
const splitEmbeddedLrcn = (
  text: string,
  preferredLang: string,
  fallbackTranslation = true,
): {
  content: string;
  translation?: string;
  translationFormat?: LyricFormat;
  romaji?: string;
  romajiFormat?: LyricFormat;
  wordRomaji?: string;
} | null => {
  const marker = /^\[(lyrics|translate|transliteration):\s*format@([^\]]+)\]\s*$/gim;
  const markers = [...text.matchAll(new RegExp(marker.source, marker.flags))];
  if (markers.length === 0) return null;
  const header = text.slice(0, markers[0].index);
  const result: {
    content: string;
    translation?: string;
    translationFormat?: LyricFormat;
    romaji?: string;
    romajiFormat?: LyricFormat;
    wordRomaji?: string;
  } = { content: "" };
  const translations: { content: string; format: LyricFormat; lang: string | null }[] = [];
  for (let index = 0; index < markers.length; index++) {
    const match = markers[index];
    const body = text.slice(match.index! + match[0].length, markers[index + 1]?.index).trimStart();
    const value = match[2].toLowerCase();
    const parsedFormat: LyricFormat = /lrcn\s*trans|\blnt\b/.test(value)
      ? "lnt"
      : /lyrics\s*next|\blrcn\b/.test(value)
        ? "lrcn"
        : "lrc";
    if (match[1].toLowerCase() === "lyrics") result.content = `${header}${body}`;
    else if (match[1].toLowerCase() === "translate") {
      const lang = /^\s*\[lang:\s*([^\]]+)\]\s*$/im.exec(body)?.[1] ?? null;
      translations.push({ content: body, format: parsedFormat, lang });
    } else {
      if (parsedFormat === "lnt") {
        result.wordRomaji = body;
      } else {
        result.romaji = body;
        result.romajiFormat = parsedFormat;
      }
    }
  }
  const translationIndex = pickTranslationIndex(translations, preferredLang, fallbackTranslation);
  if (translationIndex !== -1) {
    const translation = translations[translationIndex];
    result.translation = translation.content;
    result.translationFormat = translation.format;
  }
  return result.content ? result : null;
};

/** 按 LRCN 行 ID 配对 LRCN Trans，背景行以紧随主行的规则关联。 */
const pairLNT = (
  lines: LyricLine[],
  lineIds: Map<LyricLine, string>,
  transLines: ReturnType<typeof parseLNT>,
  field: "translatedLyric" | "romanLyric",
  offset = 0,
): void => {
  let cursor = -1;
  const usedTargets = new Set<LyricLine>();
  for (const trans of transLines) {
    let target: LyricLine | undefined;
    if (trans.isBG) {
      if (cursor >= 0 && lines[cursor + 1]?.isBG) target = lines[++cursor];
    } else if (trans.id) {
      target = lines.find(
        (line) => lineIds.get(line) === trans.id && !line.isBG && !usedTargets.has(line),
      );
      cursor = target ? lines.indexOf(target) : -1;
    }
    if (!target || !isMeaningfulTrans(trans.text)) continue;
    usedTargets.add(target);
    if (field === "translatedLyric" || !trans.hasTimedWords) target[field] = trans.text;
    if (field === "romanLyric" && trans.hasTimedWords) {
      completeLntWordTimes(trans.words, target, offset, trans.startTime);
      alignLntRomanWords(target.words, trans.words, offset);
      // 每句独立检查句内空格，不能把文件其他句或行末留白当成手工分词依据。
      target.preserveRomanizationSpacing = /\s/u.test(
        trans.words
          .map((word) => word.word)
          .join("")
          .trim(),
      );
    }
  }
};

/** 按目标主行补齐 LNT 中省略的首词起点和末词终点。 */
const completeLntWordTimes = (
  words: LyricLine["words"],
  target: LyricLine,
  offset: number,
  declaredStart?: number,
): void => {
  if (words.length === 0) return;
  const rawStart = Math.max(0, target.startTime - offset);
  const rawEnd = Math.max(rawStart, target.endTime - offset);
  const first = words[0];
  if (first.startTime === 0) first.startTime = declaredStart ?? rawStart;
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    if (word.endTime > word.startTime) continue;
    const nextStart = words[index + 1]?.startTime;
    word.endTime = nextStart !== undefined && nextStart > word.startTime ? nextStart : rawEnd;
  }
};

/** LRCN Trans 的逐字发音在已按行 ID 匹配的行内按时间对齐。 */
const alignLntRomanWords = (
  words: LyricLine["words"],
  romanWords: LyricLine["words"],
  offset: number,
): void => {
  if (words.length === 0 || romanWords.length === 0) return;
  let searchStart = 0;
  for (const word of words) {
    if (!/[\p{L}\p{N}]/u.test(word.word)) continue;
    let matched = -1;
    let bestOverlap = 0;
    let exactStart = false;
    for (let candidate = searchStart; candidate < romanWords.length; candidate++) {
      const roman = romanWords[candidate];
      const wordStart = word.startTime;
      const wordEnd = word.endTime;
      const romanStart = roman.startTime + offset;
      const romanEnd = roman.endTime + offset;
      if (Math.abs(wordStart - romanStart) <= 2) {
        matched = candidate;
        exactStart = true;
        break;
      }
      const overlap = Math.max(0, Math.min(wordEnd, romanEnd) - Math.max(wordStart, romanStart));
      const union = Math.max(wordEnd, romanEnd) - Math.min(wordStart, romanStart);
      if (union > 0 && overlap / union > bestOverlap) {
        bestOverlap = overlap / union;
        matched = candidate;
      }
    }
    if (!exactStart && bestOverlap < 0.1) matched = -1;
    const roman = romanWords[matched];
    const romanText = roman?.word;
    if (romanText?.trim()) {
      word.romanWord = romanText;
      searchStart = Math.max(searchStart, matched + 1);
    }
  }
};

/** 对齐容差（毫秒） */
const ALIGN_TOLERANCE_MS = 300;

/** 翻译/音译文本去首尾空白 */
const lineText = (line: LyricLine): string =>
  line.words
    .map((w) => w.word)
    .join("")
    .trim();

/** 是否为有意义的翻译文本 */
const isMeaningfulTrans = (text: string): boolean =>
  !!text && text !== "//" && !text.includes("作品的著作权");

/**
 * 将翻译/音译歌词按时间戳对齐到主歌词行
 * @param lines - 主歌词行数组（会被原地修改）
 * @param transLines - 已解析的翻译/音译歌词行
 * @param field - 写入目标字段："translatedLyric" 或 "romanLyric"
 * @param wordRomanization - 是否按音节时间写入逐字发音
 */
export const pairTranslation = (
  lines: LyricLine[],
  transLines: LyricLine[],
  field: "translatedLyric" | "romanLyric",
  wordRomanization = false,
): void => {
  pairTranslationByType(
    lines.filter((line) => !line.isBG),
    transLines.filter((line) => !line.isBG),
    field,
    wordRomanization,
  );
  pairBackgroundTranslation(lines, transLines, field, wordRomanization);
};

/**
 * 按所属主行的时间配对背景翻译与发音
 * @param lines - 原始歌词行
 * @param transLines - 辅助歌词行
 * @param field - 写入的副行字段
 * @param wordRomanization - 是否同步逐字发音
 */
const pairBackgroundTranslation = (
  lines: LyricLine[],
  transLines: LyricLine[],
  field: "translatedLyric" | "romanLyric",
  wordRomanization: boolean,
): void => {
  const targets = lines.map((line, index) => ({ line, index })).filter(({ line }) => line.isBG);
  const trans = transLines.map((line, index) => ({ line, index })).filter(({ line }) => line.isBG);
  const parentStart = (items: LyricLine[], index: number): number | undefined => {
    for (let cursor = index - 1; cursor >= 0; cursor--) {
      if (!items[cursor].isBG) return items[cursor].startTime;
    }
    return undefined;
  };
  const used = new Set<number>();
  for (const target of targets) {
    const targetStart = parentStart(lines, target.index);
    if (targetStart === undefined) continue;
    let match = -1;
    let bestDiff = ALIGN_TOLERANCE_MS + 1;
    for (const candidate of trans) {
      if (used.has(candidate.index)) continue;
      const candidateStart = parentStart(transLines, candidate.index);
      if (candidateStart === undefined) continue;
      const diff = Math.abs(targetStart - candidateStart);
      if (diff <= ALIGN_TOLERANCE_MS && diff < bestDiff) {
        bestDiff = diff;
        match = candidate.index;
      }
    }
    if (match === -1) continue;
    const candidate = trans.find((item) => item.index === match);
    if (!candidate) continue;
    const text = lineText(candidate.line);
    if (isMeaningfulTrans(text)) {
      target.line[field] = text;
      if (field === "romanLyric" && wordRomanization) {
        alignRomanization(target.line.words, candidate.line.words);
      }
    }
    used.add(match);
  }
};

/** 单调配对的前缀最优结果，数量优先，其次比较起点与终点距离 */
interface AlignmentRow {
  count: Int32Array;
  startCost: Float64Array;
  endCost: Float64Array;
}

/**
 * 比较两个配对方案，避免更近的单行挤走完整的正常序列
 * @param count - 新方案配对数
 * @param start - 新方案起点距离和
 * @param end - 新方案终点距离和
 * @param oldCount - 原方案配对数
 * @param oldStart - 原方案起点距离和
 * @param oldEnd - 原方案终点距离和
 * @returns 新方案是否更优
 */
const betterAlignment = (
  count: number,
  start: number,
  end: number,
  oldCount: number,
  oldStart: number,
  oldEnd: number,
): boolean =>
  count > oldCount ||
  (count === oldCount && (start < oldStart || (start === oldStart && end < oldEnd)));

/**
 * 按容差窗口分组，再以线性空间求单调一对一最优配对
 * @param lines - 主歌词行
 * @param transLines - 辅助歌词行
 * @param field - 待写入的副行字段
 * @param wordRomanization - 是否同步逐字发音
 */
const pairTranslationByType = (
  lines: LyricLine[],
  transLines: LyricLine[],
  field: "translatedLyric" | "romanLyric",
  wordRomanization: boolean,
): void => {
  const targets = [...lines].sort((a, b) => a.startTime - b.startTime);
  const trans = [...transLines]
    .filter((line) => isMeaningfulTrans(lineText(line)))
    .sort((a, b) => a.startTime - b.startTime);

  /**
   * 写入已确定的唯一配对，保留正文音节及原始时间
   * @param target - 主歌词行
   * @param source - 辅助歌词行
   */
  const applyPair = (target: LyricLine, source: LyricLine): void => {
    target[field] = lineText(source);
    if (field === "romanLyric" && wordRomanization) alignRomanization(target.words, source.words);
  };

  /**
   * 仅保存一个目标前缀的动态规划行，反向计算用于分治回溯
   * @param targetStart - 主行半开区间起点
   * @param targetEnd - 主行半开区间终点
   * @param sourceStart - 辅助行半开区间起点
   * @param sourceEnd - 辅助行半开区间终点
   * @param reversed - 是否从区间末尾反向计算
   * @returns 各目标前缀的最优数量与距离
   */
  const alignmentRow = (
    targetStart: number,
    targetEnd: number,
    sourceStart: number,
    sourceEnd: number,
    reversed: boolean,
  ): AlignmentRow => {
    const length = targetEnd - targetStart;
    const row: AlignmentRow = {
      count: new Int32Array(length + 1),
      startCost: new Float64Array(length + 1),
      endCost: new Float64Array(length + 1),
    };
    for (let sourceOffset = 0; sourceOffset < sourceEnd - sourceStart; sourceOffset++) {
      const source = trans[reversed ? sourceEnd - 1 - sourceOffset : sourceStart + sourceOffset];
      let cornerCount = 0;
      let cornerStart = 0;
      let cornerEnd = 0;
      for (let offset = 1; offset <= length; offset++) {
        const oldCount = row.count[offset];
        const oldStart = row.startCost[offset];
        const oldEnd = row.endCost[offset];
        if (
          betterAlignment(
            row.count[offset - 1],
            row.startCost[offset - 1],
            row.endCost[offset - 1],
            oldCount,
            oldStart,
            oldEnd,
          )
        ) {
          row.count[offset] = row.count[offset - 1];
          row.startCost[offset] = row.startCost[offset - 1];
          row.endCost[offset] = row.endCost[offset - 1];
        }
        const target = targets[reversed ? targetEnd - offset : targetStart + offset - 1];
        const difference = Math.abs(target.startTime - source.startTime);
        const start = cornerStart + difference;
        const end = cornerEnd + Math.abs(target.endTime - source.endTime);
        if (
          difference <= ALIGN_TOLERANCE_MS &&
          betterAlignment(
            cornerCount + 1,
            start,
            end,
            row.count[offset],
            row.startCost[offset],
            row.endCost[offset],
          )
        ) {
          row.count[offset] = cornerCount + 1;
          row.startCost[offset] = start;
          row.endCost[offset] = end;
        }
        cornerCount = oldCount;
        cornerStart = oldStart;
        cornerEnd = oldEnd;
      }
    }
    return row;
  };

  /**
   * 选出保持全局最优的目标分割点，返回前释放前后缀数组引用
   * @param targetStart - 主行区间起点
   * @param targetEnd - 主行区间终点
   * @param sourceStart - 辅助行区间起点
   * @param sourceMiddle - 辅助行分割点
   * @param sourceEnd - 辅助行区间终点
   * @returns 主行分割点
   */
  const splitTarget = (
    targetStart: number,
    targetEnd: number,
    sourceStart: number,
    sourceMiddle: number,
    sourceEnd: number,
  ): number => {
    const forward = alignmentRow(targetStart, targetEnd, sourceStart, sourceMiddle, false);
    const backward = alignmentRow(targetStart, targetEnd, sourceMiddle, sourceEnd, true);
    const length = targetEnd - targetStart;
    let split = 0;
    let bestCount = -1;
    let bestStart = Infinity;
    let bestEnd = Infinity;
    for (let offset = 0; offset <= length; offset++) {
      const count = forward.count[offset] + backward.count[length - offset];
      const start = forward.startCost[offset] + backward.startCost[length - offset];
      const end = forward.endCost[offset] + backward.endCost[length - offset];
      if (betterAlignment(count, start, end, bestCount, bestStart, bestEnd)) {
        split = offset;
        bestCount = count;
        bestStart = start;
        bestEnd = end;
      }
    }
    return targetStart + split;
  };

  /**
   * 分治还原单调配对，不保存整曲的二维矩阵或候选边链
   * @param targetStart - 主行区间起点
   * @param targetEnd - 主行区间终点
   * @param sourceStart - 辅助行区间起点
   * @param sourceEnd - 辅助行区间终点
   */
  const alignRange = (
    targetStart: number,
    targetEnd: number,
    sourceStart: number,
    sourceEnd: number,
  ): void => {
    const targetCount = targetEnd - targetStart;
    const sourceCount = sourceEnd - sourceStart;
    if (!targetCount || !sourceCount) return;
    if (
      targetCount === sourceCount &&
      targets
        .slice(targetStart, targetEnd)
        .every(
          (target, offset) =>
            Math.abs(target.startTime - trans[sourceStart + offset].startTime) <=
            ALIGN_TOLERANCE_MS,
        )
    ) {
      for (let offset = 0; offset < targetCount; offset++)
        applyPair(targets[targetStart + offset], trans[sourceStart + offset]);
      return;
    }
    if (targetCount === 1 || sourceCount === 1) {
      let matchedTarget = -1;
      let matchedSource = -1;
      let bestStart = ALIGN_TOLERANCE_MS + 1;
      let bestEnd = Infinity;
      for (let target = targetStart; target < targetEnd; target++)
        for (let source = sourceStart; source < sourceEnd; source++) {
          const start = Math.abs(targets[target].startTime - trans[source].startTime);
          const end = Math.abs(targets[target].endTime - trans[source].endTime);
          if (
            start <= ALIGN_TOLERANCE_MS &&
            (start < bestStart || (start === bestStart && end < bestEnd))
          ) {
            matchedTarget = target;
            matchedSource = source;
            bestStart = start;
            bestEnd = end;
          }
        }
      if (matchedTarget !== -1) applyPair(targets[matchedTarget], trans[matchedSource]);
      return;
    }
    const sourceMiddle = sourceStart + Math.floor(sourceCount / 2);
    const targetMiddle = splitTarget(targetStart, targetEnd, sourceStart, sourceMiddle, sourceEnd);
    alignRange(targetStart, targetMiddle, sourceStart, sourceMiddle);
    alignRange(targetMiddle, targetEnd, sourceMiddle, sourceEnd);
  };

  let target = 0;
  let source = 0;
  while (target < targets.length || source < trans.length) {
    const targetStart = target;
    const sourceStart = source;
    let previous = Math.min(
      targets[target]?.startTime ?? Infinity,
      trans[source]?.startTime ?? Infinity,
    );
    while (target < targets.length || source < trans.length) {
      const targetTime = targets[target]?.startTime ?? Infinity;
      const sourceTime = trans[source]?.startTime ?? Infinity;
      const next = Math.min(targetTime, sourceTime);
      if (next - previous > ALIGN_TOLERANCE_MS) break;
      if (targetTime <= sourceTime) target++;
      else source++;
      previous = next;
    }
    alignRange(targetStart, target, sourceStart, source);
  }
};

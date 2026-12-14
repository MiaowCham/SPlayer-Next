import type { LyricWord } from "../types/lyrics";

interface Interval {
  startTime: number;
  endTime: number;
}

export interface LrcnRow extends Interval {
  id: string;
  agent?: string;
  isBG: boolean;
  words: LyricWord[];
}

interface Supplement {
  kind: "translate" | "transliteration";
  lang: string | null;
  autoCreated: boolean;
  entries: Map<LrcnRow, { text: string; words: LyricWord[] }>;
}

interface RecordLine {
  number: number;
  tag: string;
  body: string;
}

const sectionTag = /^(lyrics|translate|transliteration)[ \t]*:[ \t]*format[ \t]*@[ \t]*([^@[\]]+)$/;
const identifier = /^[^\p{Cc} [\]<>,:@]+$/u;

/** 保留正文和标识符中的非 ASCII 空白 */
const trimField = (value: string): string => value.replace(/^[ \t]+|[ \t]+$/g, "");

/** 按物理行号区分格式、匹配和不支持的输入 */
function fail(line: RecordLine, detail: string, kind = "格式错误"): never {
  throw new Error("LRCN " + kind + "（第 " + line.number + " 行）：" + detail);
}

/** 提取首标签，不对正文做裁剪或规范化 */
function records(content: string): RecordLine[] {
  const result: RecordLine[] = [];
  for (const [index, raw] of content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .entries()) {
    if (/^[ \t]*$/.test(raw)) continue;
    const match = /^\[([^\]]+)\]([\s\S]*)$/.exec(raw);
    if (!match || /\p{Cc}/u.test(raw.replaceAll("\t", ""))) {
      throw new Error("LRCN 格式错误（第 " + (index + 1) + " 行）：无效记录");
    }
    result.push({ number: index + 1, tag: trimField(match[1]), body: match[2] });
  }
  return result;
}

/** 以整数毫秒校验 SMIL 时钟，拒绝字段溢出 */
function clock(value: string, line: RecordLine): number {
  const match = /^(?:(?:(\d+):)?(\d{1,2}):)?(\d{1,2})(?:\.(\d{1,3}))?$/.exec(value);
  if (!match || Number(match[2]) > 59 || Number(match[3]) > 59) fail(line, "非法时间 " + value);
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3]);
  const ms = seconds * 1000 + Number((match[4] ?? "").padEnd(3, "0"));
  if (!Number.isSafeInteger(ms)) fail(line, value, "时间超出支持范围");
  return ms;
}

/** 校验显式半开区间和所属行边界 */
function interval(fields: string[], line: RecordLine, parent?: Interval): Interval {
  const startTime = clock(fields[0], line);
  const endTime = clock(fields[1], line);
  if (
    startTime >= endTime ||
    (parent && (startTime < parent.startTime || endTime > parent.endTime))
  )
    fail(line, "时间区间无效");
  return { startTime, endTime };
}

/** 只有数字开头的尖括号触发解析，按文本顺序保留重叠片段 */
function timedWords(line: RecordLine, parent?: Interval): LyricWord[] {
  const words: LyricWord[] = [];
  const markers = [...line.body.matchAll(/<[ \t]*(?=\d)/g)];
  if (markers.length && markers[0].index !== 0) fail(line, "首片段缺少时间");
  for (const [index, marker] of markers.entries()) {
    const fragment = line.body.slice(marker.index, markers[index + 1]?.index);
    const end = fragment.indexOf(">");
    const fields = fragment.slice(1, end).split(",").map(trimField);
    if (end < 0 || fields.length !== 2 || end === fragment.length - 1)
      fail(line, "行内标签或正文不完整");
    words.push({ ...interval(fields, line, parent), word: fragment.slice(end + 1) });
  }
  return words;
}

/** 检查区段声明，区分未知格式和已知格式误用 */
function section(line: RecordLine) {
  const match = sectionTag.exec(line.tag);
  if (!match || trimField(line.body)) fail(line, "区段声明无效");
  const format = trimField(match[2]);
  const main = ["Lyrics Next", "LRCN"].includes(format);
  if (!main && !["LNT", "LRCN Trans", "LRC"].includes(format)) fail(line, format, "不支持的格式");
  if ((match[1] === "lyrics") !== main) fail(line, "区段与格式不匹配");
  return { kind: match[1], format };
}

/** 校验语言标签并保留原始拼写 */
function language(value: string, line: RecordLine): string {
  if (/^x(?:-[a-z0-9]{1,8})+$/i.test(value)) return value;
  try {
    Intl.getCanonicalLocales(value);
  } catch {
    fail(line, "语言标签无效");
  }
  return value;
}

/** 校验版本位置，避免将新版本交由旧版兼容逻辑推断 */
function version(line?: RecordLine): void {
  if (!line) throw new Error("LRCN 格式错误：缺少版本");
  const match = /^version[ \t]*:[ \t]*(.+)$/.exec(line.tag);
  if (!match || trimField(line.body)) fail(line, "缺少版本声明");
  if (match[1] !== "3.0") fail(line, match[1], "不支持的版本");
}

/** 按文件顺序建立主行和背景组，按原始起点保留同刻主行的顺序 */
function indexRows(rows: LrcnRow[]) {
  const byId = new Map<string, LrcnRow[]>();
  const byTime = new Map<number, LrcnRow[]>();
  for (const row of rows) {
    if (row.isBG) {
      byId.get(row.id)!.push(row);
      continue;
    }
    byId.set(row.id, [row]);
    const group = byTime.get(row.startTime) ?? [];
    group.push(row);
    byTime.set(row.startTime, group);
  }
  return { byId, byTime };
}

/** 单独匹配每个附属区段，空主行和空背景仍占据其位置 */
function supplement(lines: RecordLine[], index: ReturnType<typeof indexRows>): Supplement {
  const { kind, format } = section(lines[0]);
  if (kind !== "translate" && kind !== "transliteration") fail(lines[0], "重复主区段");
  let position = 1;
  let lang: string | null = null;
  const tag = /^lang[ \t]*:[ \t]*(.+)$/.exec(lines[position]?.tag ?? "");
  if (tag && !trimField(lines[position].body)) {
    lang = language(tag[1], lines[position]);
    position++;
  }
  const autoCreated = lines[position]?.tag === "autoCreated" && !trimField(lines[position].body);
  if (autoCreated) position++;
  const entries: Supplement["entries"] = new Map();
  let group: LrcnRow[] | undefined;
  let ordinal = 0;
  const counts = new Map<number, number>();
  for (const line of lines.slice(position)) {
    const fields = line.tag.split(",").map(trimField);
    let target: LrcnRow | undefined;
    if (format === "LRC") {
      if (!line.tag.includes(":")) fail(line, "LRC 时间缺少冒号");
      const time = clock(line.tag, line);
      const count = counts.get(time) ?? 0;
      target = index.byTime.get(time)?.[count];
      counts.set(time, count + 1);
    } else if (line.tag === "x-bg") {
      target = group?.[++ordinal];
    } else {
      if (fields.length !== 2 || !identifier.test(fields[1]) || /^(?:x-bg|\d+)$/.test(fields[1]))
        fail(line, "附属行标签无效");
      group = index.byId.get(fields[1]);
      ordinal = 0;
      const time = clock(fields[0], line);
      if (group?.[0].startTime === time) target = group[0];
    }
    if (!target || entries.has(target)) fail(line, line.tag, "匹配错误");
    const words = format === "LRC" ? [] : timedWords(line, target);
    entries.set(target, {
      words,
      text: words.length ? words.map((word) => word.word).join("") : line.body,
    });
  }
  if (!entries.size) fail(lines[0], "附属区段为空");
  return { kind, lang, autoCreated, entries };
}

/**
 * 校验独立附属文件并关联到原始主行
 * @param content - LNT 或逐行 LRC 文件
 * @param rows - 未偏移的主歌词
 * @param kind - 外部指定的用途
 * @param format - 外置文件格式
 */
export function parseLrcnSidecar(
  content: string,
  rows: LrcnRow[],
  kind: Supplement["kind"],
  format: "lnt" | "lrc",
): Supplement {
  const lines = records(content);
  if (format === "lnt") version(lines.shift());
  else if (!sectionTag.test(lines[0]?.tag ?? ""))
    lines.unshift({ number: 1, tag: kind + ":format@LRC", body: "" });
  if (!lines.length) throw new Error("LRCN 格式错误：缺少附属区段");
  const declared = section(lines[0]);
  if (declared.kind !== kind || (declared.format === "LRC") !== (format === "lrc"))
    fail(lines[0], "外置歌词声明不匹配");
  return supplement(lines, indexRows(rows));
}

/**
 * 按 v3.0 规范验证主文件，在排序和显示偏移之前完成所有关联
 * @param content - 含声明的完整文件
 * @param durationMs - 已知的媒体时长
 * @returns 物理顺序的歌词、声部和各独立附属区段
 */
export function parseLrcnV3(content: string, durationMs?: number) {
  const lines = records(content);
  if (lines[0]?.tag !== "Lyrics Next" || trimField(lines[0].body))
    throw new Error("LRCN 格式错误：缺少格式声明");
  version(lines[1]);
  const agents = new Map<string, string>();
  const seen = new Set<string>();
  const offsets = new Map<string, number>();
  const rows: LrcnRow[] = [];
  const ids = new Set<string>();
  let current: LrcnRow | undefined;
  let position = 2;
  const boundary = /^(?:lyrics|translate|transliteration)[ \t]*:/;
  while (position < lines.length && !boundary.test(lines[position].tag)) {
    const line = lines[position++];
    const meta = /^([A-Za-z][A-Za-z0-9_-]*)[ \t]*:[ \t]*(.+)$/.exec(line.tag);
    if (!meta || trimField(line.body) || meta[1] === "version") fail(line, "文件头无效");
    const [, key, value] = meta;
    let unique = line.tag;
    if (["ti", "al", "timing", "lang"].includes(key)) unique = key;
    if (["ar", "songwriter", "by"].includes(key)) unique = key + ":" + value;
    if (key === "lang") language(value, line);
    if (key === "timing" && !["word", "line", "syllable"].includes(value))
      fail(line, "时间粒度无效");
    if (key === "agent" || key === "platform") {
      const pair = value.split("@").map(trimField);
      if (pair.length !== 2 || !pair.every((part) => identifier.test(part))) fail(line, "声明无效");
      const [type, id] = pair;
      if (key === "agent") {
        if (!["person", "group", "other"].includes(type)) fail(line, "演唱者类型无效");
        agents.set(id, type);
      }
      unique = key + ":" + (key === "agent" ? id : type);
    }
    if (key === "offset") {
      const values = value.split("@").map(trimField);
      const ms = Number(values.at(-1));
      if (Number.isSafeInteger(ms))
        offsets.set(values.length === 1 ? "" : values[0].toLowerCase(), ms);
    }
    if (seen.has(unique)) fail(line, "重复声明 " + key);
    seen.add(unique);
  }
  if (!lines[position] || section(lines[position]).kind !== "lyrics")
    throw new Error("LRCN 格式错误：缺少主区段");
  position++;
  const media = durationMs && durationMs > 0 ? { startTime: 0, endTime: durationMs } : undefined;
  while (position < lines.length && !boundary.test(lines[position].tag)) {
    const line = lines[position++];
    if (line.tag === "x-bg") {
      if (!current) fail(line, "背景缺少主行");
      const words = timedWords(line, media);
      if (!words.length) fail(line, "背景缺少定时片段");
      let startTime = Infinity,
        endTime = 0;
      for (const word of words) {
        startTime = Math.min(startTime, word.startTime);
        endTime = Math.max(endTime, word.endTime);
      }
      rows.push({ startTime, endTime, id: current.id, agent: current.agent, isBG: true, words });
      continue;
    }
    const fields = line.tag.split(",").map(trimField);
    const [, , id, agent] = fields;
    if ((fields.length !== 3 && fields.length !== 4) || !identifier.test(id))
      fail(line, "行标签无效");
    const bounds = interval(fields, line, media);
    if (fields.length === 3 && !trimField(line.body)) {
      current = undefined;
      continue;
    }
    if (/^(?:x-bg|\d+)$/.test(id) || ids.has(id)) fail(line, "行 ID 无效或重复 " + id);
    if (agent && !agents.has(agent)) fail(line, "未声明演唱者 " + agent);
    ids.add(id);
    const words = timedWords(line, bounds);
    if (!words.length && line.body) words.push({ ...bounds, word: line.body });
    current = { ...bounds, id, agent: agent || undefined, isBG: false, words };
    rows.push(current);
  }
  if (!rows.length) throw new Error("LRCN 格式错误：主区段为空");
  const sections: Supplement[] = [];
  const index = indexRows(rows);
  while (position < lines.length) {
    const start = position++;
    while (position < lines.length && !boundary.test(lines[position].tag)) position++;
    sections.push(supplement(lines.slice(start, position), index));
  }
  return { rows, agents, offsets, sections };
}

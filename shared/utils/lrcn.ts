import { parseLrcnV3, parseLrcnSidecar, type LrcnRow } from "./lrcnV3";

const versionPattern = /^\s*\[\s*version\s*:\s*([^\]]+?)\s*\]\s*$/im;

/** 识别 v2 声明，以及旧版允许省略文件头的主歌词 */
export const isLegacyLrcn = (content: string): boolean => {
  const version = versionPattern.exec(content)?.[1];
  if (version) return /^2(?:\.\d+)*$/.test(version);
  return /^\s*\[\s*(?:Lyrics Next\s*\]|lyrics\s*:|\d+(?::\d+){0,2}(?:\.\d+)?\s*[,\]])/im.test(
    content,
  );
};

interface Span {
  start: number;
  end?: number;
}

interface Fragment extends Span {
  text: string;
}

interface ReferenceRow extends Span {
  id: string;
  backgrounds: Span[];
}

interface MainRow extends ReferenceRow {
  agent: string;
  body: string;
}

/** 按旧版时钟读取整数毫秒，兼容累计分钟 */
const time = (raw: string): number => {
  if (!/^\d+(?::\d+){0,2}(?:\.\d{1,3})?$/.test(raw)) throw new Error("无效的 LRCN 时间 " + raw);
  const [clock, fraction = ""] = raw.split(".");
  const fields = clock.split(":").map(Number);
  const value =
    fields.reduce((sum, field) => sum * 60 + field, 0) * 1000 + Number(fraction.padEnd(3, "0"));
  if (
    !Number.isSafeInteger(value) ||
    (fields.length > 1 && fields.at(-1)! >= 60) ||
    (fields.length === 3 && fields[1] >= 60)
  )
    throw new Error("LRCN 时间超出范围 " + raw);
  return value;
};

/** 使用 v3 时钟格式输出毫秒，保留 LRC 匹配所需的冒号 */
const clock = (ms: number | undefined): string => {
  if (ms === undefined) throw new Error("缺少可确认的歌词终点");
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return (
    (hours ? hours + ":" : "") +
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds).padStart(2, "0") +
    (ms % 1000 ? "." + String(ms % 1000).padStart(3, "0") : "")
  );
};

/** 还原隐式首片段及旧增强型 LRC 的行尾关闭标记 */
const fragments = (body: string, start: number): Fragment[] => {
  const labels = [...body.matchAll(/<\s*(\d[\d:.]*)\s*(?:,\s*(\d[\d:.]*)\s*)?>/g)];
  if (!labels.length) return [];
  const result: Fragment[] = [];
  if (labels[0].index) result.push({ start, text: body.slice(0, labels[0].index) });
  for (const [index, label] of labels.entries()) {
    const begin = time(label[1]);
    const previous = result.at(-1);
    if (previous) previous.end ??= begin;
    const text = body.slice(label.index + label[0].length, labels[index + 1]?.index);
    if (!text) {
      if (index !== labels.length - 1 || label[2] || previous?.end !== begin)
        throw new Error("无效的行内结束标记");
      break;
    }
    result.push({ start: begin, end: label[2] ? time(label[2]) : undefined, text });
  }
  return result;
};

/** 为片段写入完整时间，未定末片段继承所在记录的终点 */
const timedText = (parts: Fragment[], span: Span, body: string): string =>
  parts.length
    ? parts
        .map(
          (part) => "<" + clock(part.start) + "," + clock(part.end ?? span.end) + ">" + part.text,
        )
        .join("")
    : body;

/** 按源修订版恢复主歌词行终点并调整演唱者和行 ID 的位置 */
const renderMain = (
  rows: MainRow[],
  index: number,
  revision24: boolean,
  durationMs?: number,
): string => {
  const row = rows[index];
  const parts = fragments(row.body, row.start);
  if (row.end === undefined) {
    const last = parts.at(-1);
    const latest = parts.reduce((end, part) => Math.max(end, part.end ?? 0), 0);
    if (last?.end !== undefined) row.end = revision24 ? latest : last.end;
    else {
      const cutoff = Math.max(row.start, last?.start ?? 0);
      for (let next = index + 1; next < rows.length; next++) {
        if (rows[next].start > cutoff) {
          row.end = Math.max(rows[next].start, latest);
          break;
        }
        if (!revision24) throw new Error("无法确认下一行时间");
      }
      if (row.end === undefined && durationMs !== undefined) row.end = Math.max(durationMs, latest);
    }
  }
  const agent = row.agent || !row.body.trim() ? "," + row.agent : "";
  return (
    "[" +
    clock(row.start) +
    "," +
    clock(row.end) +
    "," +
    row.id +
    agent +
    "]" +
    timedText(parts, row, row.body)
  );
};

/** 将 v2 的主歌词与内嵌附属区段转换为 v3，无法确认时间或关联时终止保存
 * @param content - 待保存的 LRCN 原文
 * @param durationMs - 已确认的媒体时长（毫秒）
 * @returns 已校验的完整 v3 文件
 */
export const upgradeLrcn = (content: string, durationMs?: number): string => {
  if (durationMs !== undefined && (!Number.isSafeInteger(durationMs) || durationMs <= 0))
    throw new Error("无效的媒体时长");
  if (!isLegacyLrcn(content)) {
    parseLrcnV3(content, durationMs);
    return content;
  }
  const revision24 = (versionPattern.exec(content)?.[1] ?? "2.4") === "2.4";
  const header = ["[Lyrics Next]", "[version:3.0]"];
  const output: string[] = [];
  const rows: MainRow[] = [];
  const sections: { slot: number; first: number; name?: string }[] = [];
  const ids = new Set<string>();
  const byId = new Map<string, MainRow>();
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  let sectionStarted = false;
  let position = 0;
  for (; position < lines.length; position++) {
    const raw = lines[position].trimStart();
    if (/^\[\s*(?:translate|transliteration)\s*:/i.test(raw)) break;
    if (!sectionStarted) {
      if (/^\[\s*Lyrics Next\s*\]\s*$/i.test(raw) || versionPattern.test(raw)) continue;
      if (/^\[\s*lyrics\s*:\s*format\s*@\s*(?:Lyrics Next|LRCN)\s*\]\s*$/i.test(raw)) {
        sectionStarted = true;
        continue;
      }
      if (/^\[\s*[a-z][\w-]*\s*:/i.test(raw)) {
        header.push(raw);
        continue;
      }
      sectionStarted = true;
    }
    const match = /^\[([^\]]+)\](.*)$/.exec(raw);
    if (!match) throw new Error("无法识别 LRCN 记录 " + raw);
    const fields = match[1].split(",").map((field) => field.trim());
    const [begin, end, agent = "", id = ""] = fields;
    const body = match[2];
    if (begin === "x-bg" && fields.length === 1) {
      output.push("[x-bg]" + body);
      continue;
    }
    if (fields.length === 1 && !/^\d/.test(begin) && !body.trim()) {
      sections.push({ slot: output.length, first: rows.length, name: begin });
      output.push(raw);
      continue;
    }
    if (fields.length === 3 && agent && end && !body.trim()) {
      sections.push({ slot: output.length, first: rows.length });
      output.push("[" + clock(time(begin)) + "," + clock(time(end)) + "," + agent + "]");
      continue;
    }
    if (fields.length > 4 || !/^\d/.test(begin) || agent === "x-bg")
      throw new Error("无法确认歌词或段落的时间和归属 " + raw);
    if (id) ids.add(id);
    rows.push({
      start: time(begin),
      end: end ? time(end) : undefined,
      id,
      agent,
      body,
      backgrounds: [],
    });
    output.push("");
  }

  let serial = 1;
  let index = 0;
  let current: MainRow | undefined;
  for (const [slot, record] of output.entries()) {
    if (!record) {
      current = rows[index];
      if (!current.id) {
        while (ids.has("L" + serial)) serial++;
        current.id = "L" + serial++;
      } else byId.set(current.id, current);
      output[slot] = renderMain(rows, index++, revision24, durationMs);
    } else if (record.startsWith("[x-bg]")) {
      if (!current) throw new Error("背景人声缺少主歌词");
      const body = record.slice(6);
      const parts = fragments(body, current.start);
      if (!parts.length || !/^<\s*\d/.test(body)) throw new Error("背景人声缺少明确起点");
      const last = parts.at(-1)!;
      if (last.end === undefined) last.end = current.end! > last.start ? current.end : durationMs;
      output[slot] = "[x-bg]" + timedText(parts, current, body);
      current.backgrounds.push({
        start: Math.min(...parts.map((part) => part.start)),
        end: Math.max(...parts.map((part) => part.end!)),
      });
    } else current = undefined;
  }

  // 简写段落只描述主歌词分组，使用组内主行覆盖的时间范围
  for (const [order, section] of sections.entries()) {
    if (!section.name) continue;
    const limit = sections[order + 1]?.first ?? rows.length;
    if (limit === section.first) throw new Error("空段落缺少可确认的时间");
    let start = Infinity;
    let end = 0;
    for (let i = section.first; i < limit; i++) {
      start = Math.min(start, rows[i].start);
      end = Math.max(end, rows[i].end!);
    }
    output[section.slot] = "[" + clock(start) + "," + clock(end) + "," + section.name + "]";
  }
  output.push(...upgradeSections(lines.slice(position), byId));
  const result = [...header, "[lyrics: format@Lyrics Next]", ...output].join("\n") + "\n";
  parseLrcnV3(result, durationMs);
  return result;
};

/** 按主行 ID 和背景序号补全独立或内嵌的附属记录 */
const upgradeSections = (lines: string[], byId: ReadonlyMap<string, ReferenceRow>): string[] => {
  const output: string[] = [];
  let lrc = false;
  let backgroundIndex = 0;
  let current: ReferenceRow | undefined;
  for (const line of lines) {
    const raw = line.trimStart();
    const section =
      /^\[\s*(translate|transliteration)\s*:\s*format\s*@\s*(LRCN Trans|LNT|LRC)\s*\]\s*$/i.exec(
        raw,
      );
    if (section) {
      lrc = section[2].toUpperCase() === "LRC";
      output.push(
        "[" + section[1].toLowerCase() + ": format@" + (lrc ? "LRC" : "LRCN Trans") + "]",
      );
      current = undefined;
      continue;
    }
    if (/^\[\s*(?:lang\s*:.*|autoCreated)\s*\]\s*$/.test(raw)) {
      output.push(raw);
      continue;
    }
    const match = /^\[([^\]]+)\](.*)$/.exec(raw);
    if (!match) throw new Error("无法识别附属歌词 " + raw);
    const body = match[2];
    const fields = match[1].split(",").map((field) => field.trim());
    if (lrc) {
      output.push("[" + clock(time(match[1].trim())) + "]" + body);
      continue;
    }
    let span: Span | undefined;
    let label: string;
    if (fields.length === 1 && fields[0] === "x-bg") {
      span = current?.backgrounds[backgroundIndex++];
      label = "[x-bg]";
    } else {
      current = byId.get(fields.at(-1)!);
      if (
        !current ||
        fields.length > 2 ||
        (fields.length === 2 && time(fields[0]) !== current.start)
      )
        throw new Error("无法匹配附属歌词 " + raw);
      backgroundIndex = 0;
      span = current;
      label = "[" + clock(current.start) + "," + current.id + "]";
    }
    if (!span) throw new Error("附属背景人声缺少对应记录");
    output.push(label + timedText(fragments(body, span.start), span, body));
  }
  return output;
};

/**
 * 将独立的旧 LNT 关联至已解析的 v3 主歌词
 * @param content - 外置歌词原文
 * @param rows - 按文件顺序排列且未应用偏移的主区段记录
 * @param kind - 未声明区段时采用的附属类型
 * @returns 已校验的 v3 外置附属文件
 */
export const upgradeLegacyLnt = (
  content: string,
  rows: LrcnRow[],
  kind: "translate" | "transliteration" = "translate",
): string => {
  const byId = new Map<string, ReferenceRow>();
  for (const row of rows) {
    const span = { start: row.startTime, end: row.endTime };
    if (row.isBG) byId.get(row.id)?.backgrounds.push(span);
    else byId.set(row.id, { ...span, id: row.id, backgrounds: [] });
  }
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const version = versionPattern.exec(lines[0] ?? "")?.[1];
  if (version && /^2(?:\.\d+)*$/.test(version)) lines.shift();
  const language = /^\s*\[\s*lang\s*:/.test(lines[0] ?? "") ? lines.shift() : undefined;
  const declared = /^\s*\[\s*(translate|transliteration)\s*:/i.exec(lines[0] ?? "");
  if (!declared) lines.unshift("[" + kind + ": format@LRCN Trans]");
  if (language) lines.splice(1, 0, language);
  const result = ["[version:3.0]", ...upgradeSections(lines, byId)].join("\n") + "\n";
  const actual = declared
    ? declared[1].toLowerCase() === "translate"
      ? "translate"
      : "transliteration"
    : kind;
  parseLrcnSidecar(result, rows, actual, "lnt");
  return result;
};

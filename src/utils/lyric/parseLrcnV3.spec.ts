import { describe, expect, it } from "vitest";
import { parseLrcnV3 } from "@shared/utils/lrcnV3";
import { detectFormat, parseLyric } from "./parse";

const header = "[Lyrics Next]\n[version:3.0]\n[lyrics: format@LRCN]\n";

describe("Lyrics Next v3.0", () => {
  it("按附录 A.1 识别内嵌多区段、段落和提前的背景声", () => {
    const content = `[Lyrics Next]
[version:3.0]
[ti:潮线]
[ar:示例组合]
[timing:syllable]
[lang:zh-Hans]
[agent:person@v1]

[lyrics: format@Lyrics Next]
[00:12,00:18,Verse]
[00:12,00:14,L1,v1]<00:12,00:13>沿着<00:13,00:14>海岸
[x-bg]<00:11.500,00:13.500>（啊）
[00:16,00:18,L2]等你

[translate: format@LRCN Trans]
[lang:en]
[00:12,L1]Along the shore
[x-bg]Ah
[00:16,L2]Waiting for you

[transliteration: format@LRCN Trans]
[lang:zh-Latn]
[autoCreated]
[00:12,L1]<00:12,00:13>yánzhe <00:13,00:14>hǎi’àn
[00:16,L2]děng nǐ`;
    expect(detectFormat(content)).toBe("lrcn");
    const lines = parseLyric({ content }, "lrc");
    expect(lines.map((line) => line.translatedLyric)).toEqual([
      "Along the shore",
      "Ah",
      "Waiting for you",
    ]);
    expect(lines[0].words.map((word) => word.romanWord)).toEqual(["yánzhe ", "hǎi’àn"]);
    expect(lines[1]).toMatchObject({ startTime: 11500, endTime: 13500, isBG: true });
    expect(lines[1].words[0].word).toBe("啊");
    expect(lines[2].romanLyric).toBe("děng nǐ");
  });

  it("在原始时间上关联空主行和多个背景占位，再应用平台偏移", () => {
    const content =
      "\uFEFF[ Lyrics Next ]\r\n[ version : 3.0 ]\r\n[offset:NCM@-500]\r\n[ lyrics : format @ LRCN ]\r\n[1,2,A,]\r\n[x-bg]<1,2>甲\r\n[x-bg]<2,3>乙<0.5,1> 丙 \r\n[translate:format@LNT]\r\n[1,A]\r\n[x-bg]\r\n[x-bg]two";
    const lines = parseLyric({ content }, "lrcn", "", { platform: "netease" });
    expect(lines[0].words).toEqual([]);
    expect(lines[2]).toMatchObject({ startTime: 0, endTime: 2500, translatedLyric: "two" });
    expect(lines[2].words[1].word).toBe(" 丙 ");
  });

  it("同起点按文件顺序匹配，LRC 不解析正文标签", () => {
    const content =
      header + "[1,2,A]one\n[1,3,B]two\n[translate:format@LRC]\n[0:1]\n[00:01.000]<1,2> literal ";
    expect(parseLyric({ content }, "lrcn").map((line) => line.translatedLyric)).toEqual([
      "",
      "<1,2> literal ",
    ]);
  });

  it("保留字面标签并根据外置文件的精确 ID 和起点关联", () => {
    const content = header + "[1:01:01.001,1:01:02,A] <b> [x] ";
    const translation = "[version:3.0]\n[translate: format@LNT]\n[1:1:1.001,A]ok";
    expect(detectFormat(translation)).toBe("lnt");
    const [line] = parseLyric({ content, translation, translationFormat: "lnt" }, "lrcn");
    expect(line.words[0]).toEqual({ word: " <b> [x] ", startTime: 3661001, endTime: 3662000 });
    expect(line.translatedLyric).toBe("ok");
  });

  it.each([
    ["[00:65,1:10,A]bad", "格式错误"],
    ["[1,2,A]x\n[1,2,A]y", "格式错误"],
    ["[1,2,A]x\n[translate:format@LNT]\n[1.001,A]bad", "匹配错误"],
    ["[1,2,A]x\n[translate:format@Other]\n[A]bad", "不支持"],
    ["[1,2,A]x\n[translate:format@LRC]\n[1]bad", "格式错误"],
    ["[1,2,A]<1>bad", "格式错误"],
    ["[1,2,A]<1,3>bad", "格式错误"],
    ["[1,2,A,v2]bad", "格式错误"],
    ["[1,2,A]x\n[2,3,Part]\n[x-bg]<2,3>bad", "格式错误"],
  ])("拒绝错误记录 %s", (body, reason) => {
    expect(() => parseLrcnV3(header + body)).toThrow(reason);
  });
});

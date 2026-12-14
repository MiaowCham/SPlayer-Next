import { describe, expect, it } from "vitest";
import { parseLrcnV3 } from "@shared/utils/lrcnV3";
import { isLegacyLrcn, upgradeLrcn, upgradeLegacyLnt } from "@shared/utils/lrcn";

describe("LRCN v2 迁移", () => {
  it("识别省略声明的主歌词并保留已有 ID、演唱者和背景引用", () => {
    const source = [
      "[agent:person@v1]",
      "[offset:25]",
      "[00:01]沿着<00:02>海岸 <00:03>",
      "[4,6,v1,L1]歌",
      "[x-bg]<3.5>啊",
      "[translate: format@LNT]",
      "[L1]Song",
      "[x-bg]Oh",
      "[transliteration: format@LRCN Trans]",
      "[autoCreated]",
      "[4,L1]<4>gē",
    ].join("\r\n");
    expect(isLegacyLrcn(source)).toBe(true);
    const result = upgradeLrcn(source);
    expect(result).toContain("[offset:25]");
    expect(result).toContain("[00:01,00:03,L2]<00:01,00:02>沿着<00:02,00:03>海岸 ");
    expect(result).toContain("[00:04,00:06,L1,v1]歌\n[x-bg]<00:03.500,00:06>啊");
    expect(result).toContain("[00:04,L1]Song\n[x-bg]Oh");
    expect(result).toContain("[autoCreated]\n[00:04,L1]<00:04,00:06>gē");
    expect(isLegacyLrcn(result)).toBe(false);
    expect(upgradeLrcn(result)).toBe(result);
  });

  it("跳过同起点及早于末片段的行，末行使用媒体时长", () => {
    const result = upgradeLrcn("[version:2.4]\n[1]<1,5>甲<3>乙\n[1]同\n[2]丙\n[4]丁", 6500);
    expect(result).toContain("[00:01,00:05,L1]<00:01,00:05>甲<00:03,00:05>乙");
    expect(result).toContain("[00:01,00:02,L2]同");
    expect(result).toContain("[00:04,00:06.500,L4]丁");
  });

  it("保留显式行终点、空正文、完整段落和累计分钟", () => {
    const result = upgradeLrcn(
      "[version:2.3]\n[60:01,60:03,Verse]\n[60:01,60:03]<60:01,60:02>歌\n[60:03,60:04,,L9]",
    );
    expect(result).toContain("[1:00:01,1:00:03,Verse]\n[1:00:01,1:00:03,L1]<1:00:01,1:00:02>歌");
    expect(result).toContain("[1:00:03,1:00:04,L9,]");
  });

  it("迁移旧外置语言标签并保留背景序号", () => {
    const { rows } = parseLrcnV3(upgradeLrcn("[1,3,,A]歌\n[x-bg]<1,2>啊"));
    const output = upgradeLegacyLnt(
      "[version:2.3]\n[lang:en]\n[translate: format@LNT]\n[A]Song\n[x-bg]<1>Oh",
      rows,
    );
    expect(output).toBe(
      "[version:3.0]\n[translate: format@LRCN Trans]\n[lang:en]\n[00:01,A]Song\n[x-bg]<00:01,00:02>Oh\n",
    );
  });

  it("转换 v2.4 附录 A.1 的完整内嵌示例", () => {
    const result = upgradeLrcn(`[Lyrics Next]
[version:2.4]
[ti:潮线]
[ar:示例组合]
[timing:syllable]
[lang:zh-Hans]
[agent:person@v1]

[lyrics: format@Lyrics Next]
[Verse]
[00:12.000,00:14.000,v1,L1]<00:12.000>沿着<00:13.000>海岸
[x-bg]<00:11.500,00:13.500>啊
[00:16.000,00:18.000,v1,L2]等你

[translate: format@LRCN Trans]
[00:12.000,L1]Along the shore
[x-bg]Ah
[L2]Waiting for you

[transliteration: format@LRCN Trans]
[autoCreated]
[L1]<00:12.000,00:13.000>yánzhe <00:13.000,00:14.000>hǎi’àn
[L2]děng nǐ`);
    expect(result).toContain("[00:12,00:18,Verse]");
    const parsed = parseLrcnV3(result);
    expect(parsed.rows.map((row) => row.id)).toEqual(["L1", "L1", "L2"]);
    expect(parsed.sections[0].entries.get(parsed.rows[1])?.text).toBe("Ah");
    expect(parsed.sections[1].autoCreated).toBe(true);
    expect(parsed.sections[1].entries.get(parsed.rows[0])?.words[0].word).toBe("yánzhe ");
  });

  it.each([
    "[1]末行",
    "[Verse]\n[Chorus]\n[1,2]歌",
    "[1,2]正文<1.5,1.6>字<1.7>",
    "[1,2,,L1]歌\n[translate: format@LNT]\n[3,L1]错位",
    "[1,2,,L1]甲\n[2,3,,L1]乙",
  ])("拒绝有歧义或不完整的记录 %s", (source) => {
    expect(() => upgradeLrcn(source)).toThrow();
  });
});

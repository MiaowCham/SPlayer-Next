import { describe, expect, it } from "vitest";
import { parseLRCN } from "./parseLRCN";
import { MAX_TIME } from "./timestamp";

describe("LRCN v2 省略规则", () => {
  it("保留空白、行 ID 和隐式首片段，支持行末标记", () => {
    const { lines, lineIds } = parseLRCN("[version:2.3]\n[1,,,L1] A <2>B <3>\n[4,5] C ");
    expect(lineIds.get(lines[0])).toBe("L1");
    expect(lines[0].words).toEqual([
      { word: " A ", startTime: 1000, endTime: 2000 },
      { word: "B ", startTime: 2000, endTime: 3000 },
    ]);
    expect(lines[0].endTime).toBe(3000);
    expect(lines[1].words[0]).toEqual({ word: " C ", startTime: 4000, endTime: 5000 });
  });

  it("跳过同起点、段落和附属歌词并使用空正文时间点", () => {
    const { lines } = parseLRCN(
      "[version:2.4]\n[1]甲<3>乙\n[1]丙\n[2,4,Chorus]\n[x-bg]<2>无主\n[3]丁\n[4,5,v1,]\n[translate: format@LRC]\n[6]译",
    );
    expect(lines.map((line) => line.endTime)).toEqual([4000, 3000, 4000, 5000]);
    expect(lines[0].words[1].endTime).toBe(4000);
  });

  it("重叠片段以最晚终点为准，未定片段继承行终点", () => {
    const { lines } = parseLRCN("[1]<1,5>甲<2,3>乙\n[4]<4,9>丙<5>丁\n[6]戊");
    expect(lines.map((line) => line.endTime)).toEqual([5000, 9000, MAX_TIME]);
    expect(lines[1].words[1].endTime).toBe(9000);
  });

  it("连续背景可早于主句并在主句结束时或媒体结束时收尾", () => {
    const { lines, lineIds } = parseLRCN(
      "[2,,,L1]主\n[x-bg]<1>和\n\n[x-bg]<5>声\n[4]尾",
      undefined,
      7000,
    );
    expect(lines.map((line) => [line.startTime, line.endTime])).toEqual([
      [2000, 4000],
      [1000, 4000],
      [5000, 7000],
      [4000, 7000],
    ]);
    expect(lineIds.get(lines[2])).toBe("L1");
    expect(lines[2].words[0].endTime).toBe(7000);
  });
});

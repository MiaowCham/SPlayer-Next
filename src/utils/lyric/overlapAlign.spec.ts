import { describe, expect, it } from "vitest";
import { getOverlapAlignPosition, limitOverlap } from "./overlapAlign";

describe("getOverlapAlignPosition", () => {
  it("超高首行允许移出屏幕，第二行优先完整显示", () => {
    expect(getOverlapAlignPosition(0.35, 800, 920, 100, 0, 1000, true)).toBeCloseTo(-0.8);
    expect(getOverlapAlignPosition(0.35, 800, 920, 640, 0, 1000, true)).toBeCloseTo(-0.95);
    expect(getOverlapAlignPosition(0.35, 800, 920, 900, 0, 1000, true)).toBeCloseTo(-0.8);
  });

  it("第三行能容纳时为它留空间，过长时保留第二行定位", () => {
    expect(getOverlapAlignPosition(0.35, 800, 400, 160, 0, 1000, true, 440)).toBeCloseTo(-0.25);
    expect(getOverlapAlignPosition(0.35, 800, 400, 160, 0, 1000, true, 900)).toBeCloseTo(-0.15);
  });

  it("按主行限制重叠，背景行随主行退出且不修改源数据", () => {
    const lines = [0, 0, 1000, 2000, 3000].map((startTime, i) => ({
      startTime,
      endTime: 5000,
      isBG: i === 1,
    }));
    expect(limitOverlap(lines, 2).map((line) => line.endTime)).toEqual([
      2000, 2000, 3000, 5000, 5000,
    ]);
    expect(limitOverlap(lines, 3).map((line) => line.endTime)).toEqual([
      3000, 3000, 5000, 5000, 5000,
    ]);
    expect(lines[0].endTime).toBe(5000);
  });
  it("顶部锚点按实测行高定位，空间不足时让出渐隐区余量", () => {
    expect(getOverlapAlignPosition(0.35, 800, 120, 60, 20, 1000, true)).toBeCloseTo(0.175);
    expect(getOverlapAlignPosition(0.2, 800, 180, 60, 20, 1000, true)).toBeCloseTo(0.1);
    expect(getOverlapAlignPosition(0.35, 800, 120, 660, 0, 1000, true)).toBeCloseTo(1 / 140);
  });

  it("让第二行尽量位于默认对齐位置", () => {
    expect(getOverlapAlignPosition(0.35, 800, 80, 80, 0, 1000)).toBeCloseTo(0.25);
  });

  it("第一行或第二行超出时按边界约束", () => {
    expect(getOverlapAlignPosition(0.05, 800, 80, 80, 0, 1000)).toBeCloseTo(0.15);
    expect(getOverlapAlignPosition(0.95, 800, 80, 80, 0, 1000)).toBeCloseTo(0.6);
  });

  it("短重叠保持默认对齐", () => {
    expect(getOverlapAlignPosition(0.35, 800, 80, 80, 0, 499)).toBe(0.35);
  });

  it("固定间距输入会得到稳定的有限结果", () => {
    const first = getOverlapAlignPosition(0.35, 800, 80, 80, 0, 1000);
    const second = getOverlapAlignPosition(0.35, 800, 80, 80, 0, 1000);
    expect(second).toBe(first);
    expect(Number.isFinite(second)).toBe(true);
  });
});

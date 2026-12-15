const MIN_OVERLAP_DURATION_MS = 500;

/**
 * 仅截短渲染时间轴上被新主句替代的旧句，避免跳转或新句结束时旧句再次点亮
 * @param lines - 按时间排列、已同步背景声的渲染行
 * @param limit - 同时高亮的主句上限
 */
export function limitOverlap<T extends { startTime: unknown; endTime: unknown; isBG?: boolean }>(
  lines: readonly T[],
  limit: 2 | 3,
): T[] {
  const result = lines.slice();
  let active: number[] = [];
  for (const [index, line] of lines.entries()) {
    if (line.isBG || Number(line.endTime) <= Number(line.startTime)) continue;
    active = active.filter((i) => Number(lines[i].endTime) > Number(line.startTime));
    active.push(index);
    if (active.length <= limit) continue;
    const oldest = active.shift()!;
    result[oldest] = { ...lines[oldest], endTime: line.startTime };
    if (lines[oldest + 1]?.isBG) {
      result[oldest + 1] = { ...lines[oldest + 1], endTime: line.startTime };
    }
  }
  return result;
}

/**
 * 根据前后两行的实际高度计算重叠时的对齐位置。
 * @param alignPosition - 用户设置的默认对齐位置
 * @param containerHeight - 歌词容器高度
 * @param firstHeight - 第一行高度
 * @param secondHeight - 第二行高度
 * @param gap - 两行中心之间的额外间距
 * @param overlapDuration - 两行重叠时长
 * @param alignTop - 使用行顶作为定位点，否则使用行中心
 * @param thirdHeight - 第二行底部到第三行底部的距离
 * @returns 应用后的对齐位置
 */
export const getOverlapAlignPosition = (
  alignPosition: number,
  containerHeight: number,
  firstHeight: number,
  secondHeight: number,
  gap: number,
  overlapDuration: number,
  alignTop = false,
  thirdHeight = 0,
): number => {
  if (
    containerHeight <= 0 ||
    overlapDuration < MIN_OVERLAP_DURATION_MS ||
    firstHeight <= 0 ||
    secondHeight <= 0
  ) {
    return alignPosition;
  }

  const before = firstHeight + gap;
  const desired = alignPosition * containerHeight - (alignTop ? 0 : secondHeight / 2);
  const available = containerHeight - secondHeight;
  // 整组放得下时取离目标最近的位置，否则先保证第二行，再给第三行留空间
  const fitsAll = before + thirdHeight <= available;
  // 播放页上下边缘有渐隐遮罩，空间足够时让整组落在清晰区域
  const margin = Math.min(containerHeight, Math.max(0, available - before - thirdHeight) / 0.35);
  const min = fitsAll ? before + margin * 0.1 : 0;
  const max = fitsAll
    ? available - thirdHeight - margin * 0.25
    : available - (thirdHeight <= available ? thirdHeight : 0);
  const secondTop = available < 0 ? desired : Math.min(max, Math.max(min, desired));
  // 允许第一行移出视口，否则长句会把第二行推到底部
  return (secondTop - before + (alignTop ? 0 : firstHeight / 2)) / containerHeight;
};

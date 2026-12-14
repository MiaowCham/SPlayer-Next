const MIN_OVERLAP_DURATION_MS = 500;

/**
 * 根据前后两行的实际高度计算重叠时的对齐位置。
 * @param alignPosition - 用户设置的默认对齐位置
 * @param containerHeight - 歌词容器高度
 * @param firstHeight - 第一行高度
 * @param secondHeight - 第二行高度
 * @param gap - 两行中心之间的额外间距
 * @param overlapDuration - 两行重叠时长
 * @param alignTop - 使用行顶作为定位点，否则使用行中心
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
): number => {
  if (
    containerHeight <= 0 ||
    overlapDuration < MIN_OVERLAP_DURATION_MS ||
    firstHeight <= 0 ||
    secondHeight <= 0
  ) {
    return alignPosition;
  }

  const secondAnchor = alignTop ? 0 : secondHeight / 2;
  const desiredTop = alignPosition * containerHeight - firstHeight - gap - secondAnchor;
  const maxTop = containerHeight - firstHeight - gap - secondHeight;
  // 两行放不下时，优先让第二行进入可见区域
  const top = maxTop < 0 ? desiredTop : Math.min(desiredTop, maxTop);
  const position = (Math.max(0, top) + (alignTop ? 0 : firstHeight / 2)) / containerHeight;
  return Math.min(alignPosition, position);
};

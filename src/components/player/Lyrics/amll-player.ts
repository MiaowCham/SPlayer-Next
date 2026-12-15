import { LyricPlayer } from "@applemusic-like-lyrics/core";
import { limitOverlap } from "@/utils/lyric/overlapAlign";

/** SPlayer 的 AMLL 时间线适配，升级时复核快照和高度测量协议 */
export class SPlayerLyricPlayer extends LyricPlayer {
  beforeLayout?: () => void;
  maxHighlightedLines: 2 | 3 = 3;

  /** 在 AMLL 完成分组和时间修正后限制同亮数，保留原始逐字时间 */
  constructor() {
    super();
    const timeline = this.timelineController;
    const setBounds = timeline.setTimeBounds.bind(timeline);
    timeline.setTimeBounds = (bounds) => setBounds(limitOverlap(bounds, this.maxHighlightedLines));
  }

  /**
   * 在时间线更新后、弹簧目标写入前同步对齐位置，避免同一帧二次重排
   * @param reason - 保留原始滚动、跳转或配置变更的动画策略
   */
  override calcLayout(reason: Parameters<LyricPlayer["calcLayout"]>[0]): void {
    this.beforeLayout?.();
    super.calcLayout(reason);
  }

  /**
   * 设置首行结束时的重叠锚点交接规则
   * @param enabled - 是否启用重叠抬高
   */
  advanceOverlapAnchor(enabled = true): void {
    if (this.timelineController.__amllAdvanceOverlapAnchor === enabled) return;
    this.timelineController.__amllAdvanceOverlapAnchor = enabled;
    this.setCurrentTime(this.getCurrentTime(), true);
  }

  /** 返回当前布局保留的主高亮行数 */
  getBufferedMainLineCount(): number {
    let count = 0;
    for (const index of this.timelineController.getSnapshot().highlightedGroups) {
      if (!this.currentLyricGroups[index]?.mainLine.getLine().isBG) count++;
    }
    return count;
  }

  /** 返回高亮主行组的实测高度、间距和重叠时长 */
  getBufferedMainLineMetrics(): {
    firstHeight: number;
    secondHeight: number;
    thirdHeight?: number;
    gap: number;
    overlapDuration: number;
  } | null {
    const indices = Array.from(this.timelineController.getSnapshot().highlightedGroups)
      .filter((index) => !this.currentLyricGroups[index]?.mainLine.getLine().isBG)
      .sort((a, b) => a - b)
      .slice(0, 3);
    if (indices.length < 2) return null;
    const [firstIndex, secondIndex, thirdIndex] = indices;
    const first = this.currentLyricGroups[firstIndex].mainLine.getLine();
    const second = this.currentLyricGroups[secondIndex].mainLine.getLine();
    let gap = 0;
    for (let index = firstIndex + 1; index < secondIndex; index++) gap += this.getLineHeight(index);
    let thirdHeight = 0;
    for (let index = secondIndex + 1; index <= thirdIndex; index++) {
      thirdHeight += this.getLineHeight(index);
    }
    return {
      firstHeight: this.getLineHeight(firstIndex),
      secondHeight: this.getLineHeight(secondIndex),
      thirdHeight,
      gap,
      overlapDuration:
        Math.min(first.endTime, second.endTime) - Math.max(first.startTime, second.startTime),
    };
  }
}

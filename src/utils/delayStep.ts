/** 延迟类控件默认步长（毫秒） */
export const DELAY_STEP = 100;

/** 按住 Alt 时的精调步长（毫秒） */
export const DELAY_ALT_STEP = 50;

/** 按住 Shift 时的粗调步长（毫秒） */
export const DELAY_SHIFT_STEP = 250;

/**
 * 解析延迟步进值：按住 Alt 精调、Shift 粗调，否则使用默认步长
 * @param event - 点击事件
 * @returns 本次步长（毫秒）
 */
export const resolveDelayStep = (event: MouseEvent): number => {
  if (event.altKey) return DELAY_ALT_STEP;
  if (event.shiftKey) return DELAY_SHIFT_STEP;
  return DELAY_STEP;
};

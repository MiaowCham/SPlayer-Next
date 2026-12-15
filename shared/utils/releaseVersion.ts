/**
 * 还原正式和 CI 发布标签，移除包版本为满足 SemVer 添加的前导标记
 * @param version - 安装包版本
 * @returns 展示和发布页使用的版本号
 */
export const releaseVersion = (version: string): string =>
  version
    .replace(/-Release\.r\.(\d+)$/, ".$1")
    .replace(/-Release\.d?(\d{4})$/, "-Release.$1")
    .replace(/-CI\.d?(\d{4})\.g?([a-f0-9]{7})$/, "-CI.$1.$2");

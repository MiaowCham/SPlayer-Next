# AM 风格动态背景维护说明

## 参考与移植范围

参考 [WXRIW/Lyricify-Backgrounds](https://github.com/WXRIW/Lyricify-Backgrounds)，固定提交 `bdd31b5c5f678bbdf8946c6258883291f6b58657`，Apache-2.0。许可证保存在 `public/licenses/Lyricify-Backgrounds.txt`，来源与修改说明保存在 `public/licenses/Lyricify-Backgrounds-NOTICE.txt`，并通过 [THIRD_PARTY_NOTICES.md](/engineering/third-party-notices) 汇总入口。

本项目是 TypeScript / WebGL2 移植，不依赖 WPF、WinUI 或 C# 运行时。模块目录为 `src/modules/apple-music-background/`；Vue 适配层与底层算法分离，模块本身不依赖 Vue、Pinia、Electron IPC。

## 实现范围

全屏播放器提供 AM 风格背景的“现代”和“经典”两个选项；原有模糊、纯色、流体选项和默认设置保持兼容。两版共享现有速度、倍率、帧率和暂停冻结设置。经典版按参考实现不提供低频缩放；现代版复用本项目原生 FFT 输入。全屏歌词采用白字暗色材质，适配层传入 `light: false`；模块保留参考实现的明色分支。

## 源码对应关系

| 本项目文件       | 参考实现                                                               | 保留内容                                          |
| ---------------- | ---------------------------------------------------------------------- | ------------------------------------------------- |
| `presets.ts`     | 两版 Shared/Rendering 下的 Mesh.cs                                     | 四个竖屏预设、五个横屏预设的原始控制点            |
| `mesh.ts`        | `AppleMusicIosMesh.cs` / `AppleMusicIosClassicMesh.cs`                 | Catmull-Clark、索引顺序、竖屏槽位映射             |
| `blur-kernel.ts` | 两版 Shared/Resources 下的 HLSL                                        | sigma=42.5，中心权重与 77 对双线性采样点          |
| `shaders.ts`     | `AppleMusicIosBackground.hlsl` / `AppleMusicIosClassicBackground.hlsl` | 图层旋转、模糊、形变、普通/歌词模式合成、色彩处理 |

两版网格源码只有命名区别，因此共享数据和细分算法；现代版采用两次细分，经典版三次。参考项目可配置控制点重采样；本项目目前只移植默认控制点，不暴露该参数。原始预设包含超出单位正方形的角点，不能钳制，否则会改变边缘形变。

`gpu.ts` 参考两版 WinUI Renderer.cs 的浮点目标、降采样、模糊半径和合成顺序；`index.ts` 参考封面/模式过渡，另外实现浏览器生命周期；`FullPlayer/AppleMusicBackground.vue` 负责播放器状态和 FFT 适配。

## 着色器集成约束

- 对外时间为毫秒，仅在 GLSL 内部换算秒。网格形变周期独立于图层旋转速度。
- 顶点、封面 UV 保持上原点；采样 WebGL 渲染目标时翻转 Y，封面上传不得再次翻转。
- 经典版在模糊前进行 1.3 倍饱和度处理，会产生超出 0–1 的值；中间目标必须为可渲染的浮点纹理，不能用 RGBA8 提前截断。
- WebGL 不支持参考实现的透明边界采样器；模糊着色器显式计算边缘双线性覆盖率，横向保留覆盖 alpha，纵向除以累积覆盖率，避免边缘变暗。
- 现代版第三图层继承第一图层旋转；经典版第二图层执行嵌套顺时针旋转。平移、缩放、视口变换的顺序不可互换。
- 现代版最终范围为 0.07–0.97 并叠加抖动；经典版范围为 0–1，歌词材质另有明暗分支。
- `gpu.ts` 提供下采样目标及横竖屏 ViewScale；`index.ts` 管理封面 500ms 与歌词模式 250ms 过渡。

## 浏览器与播放器适配

- 切换版本通过组件 key 销毁旧实例。速度设置默认 4 对应参考旋转倍率 1；网格形变时钟独立，不随旋转倍率加速。
- 使用容器 CSS 尺寸乘渲染倍率，不额外叠乘屏幕 DPR。输出最多 4,194,304 像素，避免超大窗口和 2 倍设置无限放大显存；模糊半径使用实际倍率。
- 始终只保留当前 CPU 缩略图（最大边 300px），GPU 保留当前/上一张两个封面，过渡结束立即释放旧纹理。异步解码有代次校验，快速切歌与卸载不会上传陈旧结果。
- 常驻 GPU 对象为 4 个程序、3 个 buffer、2 个 VAO、4 个 RGBA16F 目标，以及 1–2 张封面；没有每帧缓存或无界对象集合。中间目标按尺寸变化重建存储。
- 页面隐藏或播放器收起立即停止 RAF；暂停冻结后完成当前封面/模式过渡再停止。恢复时不补算隐藏时间。解码失败保留已有背景；GPU 初始化或帧失败停止并露出纯色底层。
- WebGL 上下文恢复重新创建固定资源并上传当前缩略图；销毁移除监听、观察器、图像和 canvas，删除 GPU 对象并释放独立上下文。
- 现代版低频输入复用 `audioFeatures.ts` 的 80–180Hz 能量和既有平滑，使用参考的 `1 + 0.33 * power²` 缩放。没有移植 Windows 的多带音频捕获/瞬态检测后端，因此节拍响应不是逐采样复刻。经典版不申请 FFT；现代版只在可见且播放时申请。

## 许可证检查

`public/licenses/Lyricify-Backgrounds.txt` 是参考仓库完整 Apache-2.0 文本，`Lyricify-Backgrounds-NOTICE.txt` 是本项目添加的来源、固定提交及移植范围说明。`THIRD_PARTY_NOTICES.md` 提供源码仓库入口；移植源码顶部另有来源和改写标记。Vite 的 publicDir 和 electron-builder 的 `public/**` 分发规则都覆盖这两个文本文件。升级参考实现时必须核对新增版权/NOTICE，不可只更新提交号。

## 验证要求

- 模块测试覆盖网格、生命周期与 Vue 适配：快速切歌竞态、暂停后过渡收尾、隐藏、上下文恢复、FFT 引用配对。
- 用真实 Electron / WebGL2 分别检查两版横竖屏、切图与快速切歌、暂停冻结、隐藏停止、尺寸变化、上下文丢失/恢复及销毁，并核对 WebGL 错误码。
- 检查隐藏和暂停期间 RAF/绘制计数不增长；卸载后纹理、帧缓冲、buffer、VAO、程序、shader、canvas 均归零。
- 同条件记录 `app.getAppMetrics()` 样本，但隐藏或离屏夹具的数据不代表前台帧率或整机内存结论；用户提供的封面不得提交仓库。
- 最终必须确认原有背景选项和旧设置保持兼容，不能只凭网格单测判定移植完成。

## 上游同步约束

全屏播放器沿用上游的首次布局与退出动画时序，适配层通过 `active` 控制实例挂载、通过 `visible` 控制渲染可见性。两版背景均按需加载，隐藏和退出时继续停止高频工作。上游新增的流体渲染器选择只在流体模式显示，经典版仍不申请 FFT 或显示节拍开关。改动背景生命周期或缓存策略时，同步复核 [DECISIONS.md](/engineering/decisions) 中关于背景资源上限的决定。

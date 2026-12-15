# 默认歌词渲染器私有 Hook 维护

## 版本与入口

当前依赖为 `lyric-dom@0.3.1`，默认引擎适配层为
`src/components/player/Lyrics/DefaultLyrics.vue`，统一入口为 `Lyrics/index.vue`。
补丁为 `patches/lyric-dom@0.3.1.patch`，在 `pnpm-workspace.yaml` 登记，
由锁文件记录补丁 hash。依赖只发布 ESM 运行时，没有需要同步修改的 CommonJS 入口。
AMLL 的协议单独维护在 [amll-hooks.md](./amll-hooks.md)。

新增和升级补丁必须使用 `pnpm patch lyric-dom@实际版本` 与 `pnpm patch-commit`，
同时检查 `dist/index.mjs`、`dist/index.d.mts`、`dist/style.css`，不能手改补丁 hunk 或 hash。

## 本地扩展清单

| 接口                                  | 写入位置                                                | 消费位置与约束                                                                |
| ------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `independentWordRomanizationProgress` | 统一入口转发共用设置，DefaultLyrics 初始化与 watch 更新 | RendererConfig、DEFAULTS、LyricRenderer.applyConfig、measureAndApplyWordMasks |
| `preserveWordSpacing`                 | 发音提升生成的展示副本                                  | buildWordSpans 保留音节内部空格，词边界空白放在遮罩外                         |
| `isLineLyric`                         | 强制逐句发音提升                                        | buildLineElements 选择逐句静态层，不生成伪逐字时间                            |
| `swapTranslationPronunciation`        | DefaultLyrics 配置                                      | appendSubs 交换副行顺序                                                       |
| `floatAnimationIntensity`             | DefaultLyrics 配置                                      | createFloatAnimation 消费五档上浮幅度                                         |
| `disableCjkEmphasis`                  | DefaultLyrics 配置                                      | shouldEmphasize / shouldChunkEmphasize 排除 CJK 强调                          |
| `raiseAlignPositionOnOverlap`         | DefaultLyrics 配置                                      | 重叠主行动态抬高及锚点交接                                                    |
| `scrollToTime`                        | 父组件定位或跳转                                        | 恢复跟随并同步上游时间线                                                      |

这些接口是本分支对依赖的扩展，不代表上游稳定公开 API。
`showRuby`、`showWordRomanization`、`showRomanization` 继续使用上游接口，互不充当总开关。

## 逐词发音 DOM 与左对齐

普通词为 `.lp-word-roman > .lp-word-text + .lp-roman-word`，
强调词为 `.lp-emp-wrapper.lp-word-roman > .lp-emp-chars + .lp-roman-word`。
ruby 属于正文层；没有发音的词保留不换行空格及正文，不借用相邻词发音。
逐词发音统一采用 `text-align: left` 与 `align-items: flex-start`，
首词、后续词、强调词和换行后的词保持相同规则。

发音提升后 `.lp-word-text` 承载发音，`.lp-roman-word` 承载原文。
Hook 按显示层处理，无需交换字段或再复制一套歌词时间。
强制逐句模式没有逐词发音层，因此不生成独立逐词遮罩。

## 独立计算发音进度

共用设置为 `lyric.independentWordRomanizationProgress`，默认关闭。
歌词设置中的同一开关同时控制 AMLL 和默认引擎，逐词发音关闭时禁用该选项。

关闭时保留上游的词容器遮罩；开启后移除父词容器遮罩，分别在正文与发音层建立遮罩。
两层不能嵌套遮罩，否则较窄的祖先遮罩会再次裁掉较宽层。
普通词和强调词都必须走此路径，强调字符动画及逐词上浮仍由原控制器持有。

`measureAndApplyWordMasks` 为本次测量构造临时的两层目标，先批量读取尺寸，再写入遮罩样式。
各层内容宽度为 clientWidth 减左右 padding，内容高度减上下 padding，
CSS 词间间距和用于绘制的 padding 不进入推进距离。
层内保留 1em 绘制留白，用负 margin 抵消排版占位，避免截断 ruby、上浮和强调辉光。

每层的遮罩尺寸和速度分别按该层宽高计算，仍共用原词起止时间、行级 `--t`、
上游渐变参数。同一视觉行时间连续的词共用移动的渐变中心，按时间分段累加各词的位移，
每层只保留可进入当前遮罩的相邻段。换行、时间间断或宽度为零时停止串联。
发音副行保留源分词，强调和普通词统一使用纵向 flex 布局。

## 更新与释放

- applyConfig 热切换 root 的 `.lp-independent-word-masks`，原地重测，保留词节点身份
- 关闭时移除子层 mask 样式并恢复父遮罩，不能同时保留两套遮罩
- 重建歌词、显示开关、渐变宽度、水平对齐、容器和字体尺寸变化均重测各层
- setCurrentTime、scrollToTime 和行级 `--t` 继续负责播放与正反跳转，无新增 RAF 或定时器
- 冻结与恢复继续使用上游循环和 ResizeObserver，隐藏时不增加后台更新
- 测量临时数组不跨歌曲保存；销毁移除 root Hook class，随原 DOM、观察器和动画一起释放

## 2026-10-30 适配层对齐（本地维护）

本轮不新增依赖内部 Hook，继续使用已登记的 `lyric-dom@0.2.1` 补丁。
升级适配层时还需保留以下与 AMLL 对齐的行为：

| 适配行为         | 默认引擎处理                                                    | 维护约束                                                                            |
| ---------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 逐词发音额外间距 | `DefaultLyrics.vue` 根节点设置 `--lp-word-roman-gap: 0em`       | 只覆盖发音容器默认 `.3em` margin，不清除正文、发音内部或作者显式空格                |
| 强制定位         | `setCurrentTime(time, true)` 转到 `renderer.scrollToTime(time)` | 必须恢复用户滚动后的歌词跟随，不能丢弃第二个参数                                    |
| 逐词发音开关     | `showWordRomanization` 加入展示副本的重建依赖                   | 关闭后必须恢复原正文，再开启仍可从原始 `LyricLine` 提升，不能在上一次提升结果上加工 |
| 提升优先级       | `promoteDefaultPronunciation` 接收逐词与逐行可见性              | 仅提升允许显示的发音，逐词与逐行开关不能互相代替                                    |
| 强制逐句模式     | 与 AMLL 共用 `shouldForceAmlLinePronunciationMode` 判定         | 原歌词中有逐词发音时不强制整首折叠，保留词时间；没有逐词发音时才允许逐句提升        |

五档上浮、CJK 强调开关、重叠主行抬高、副行交换、ruby、独立遮罩与冻结缓冲继续沿用已有消费者。
本轮主要补齐适配层传参与设置热切换，不代表重新实现了全部 AMLL 内部动画。

`DefaultLyrics.spec.ts` 增加关闭逐词发音后恢复正文、再次启用、原数据不变和强制逐句不覆盖词时间的回归。
正常播放仍走原 `setCurrentTime` 时间入口；只有明确定位才调用强制跟随入口，不增加 RAF 或尺寸缓存。

本轮完整检查记录为 66 项 Node、886 项 Vitest、Node/Web 类型、ESLint 与生产构建通过。
新根间距与最新搜索面板的真实浏览器测量仍由父任务补最终验收，不能把此前 832 项测试或历史遮罩夹具的数字当作本轮全部验证结果。
源码目录缺少 `audio-engine.node`，有声试听没有完成原生实测；隔离应用内存场景尚未完全一致，不给出内存无回归结论。

本节与当前 TODO 仅作本地维护，按最新用户要求不纳入本轮 Git 提交。

## 升级验证

升级时核对上述类名、两层父子关系、applyConfig 和所有 measureAndApplyWordMasks 调用点。
保留默认值、声明、热切换、dispose 清理与 CSS 留白规则，不能只修改适配层参数。

回归文件：

- `DefaultLyrics.spec.ts`：共用开关传递、发音提升与还原、原始数据不变
- `engine/independent-pronunciation.spec.ts`：普通/强调双层尺寸、缺失发音、暂停与冻结热切换、重测、销毁

另用真实 Electron 检查宽发音/窄正文、ruby、正反跳转、遮罩切换及布局，
记录同尺寸基线与补丁版本的 60 秒 app.getAppMetrics 样本，最后检查 DOM 和动画归零。
内存、运行时与命令验证结果在每次修改后记录，不能把单元测试的模拟尺寸当作浏览器测量结果。

### 2026-10-30 验证记录

全仓 ESLint、Node/Web 类型检查、66 项 Node 测试、832 项 Vitest 测试、
electron-vite 生产构建及离线冻结锁文件安装通过。

真实 Electron 对照各载入 40 行，包含宽罗马音、窄正文、ruby 与对唱。
开启后父词容器 mask 为 none，两层 mask-size 分别为 105px 与 291.3px，
相同时刻 mask-position 分别为 7.5px 与 -56.15px，证明各层使用自己的尺寸。
关闭后保留同一词节点、恢复父遮罩且清除子遮罩，冻结/恢复与正反跳转检查通过。
另用真实强调词确认 lp-emp-chars 与 lp-roman-word 的遮罩尺寸独立，销毁后动画归零。

运行超过 60 秒后，基线与补丁 Tab 工作集约为 91.9 MB 与 92.7 MB，
共用 Browser/GPU 工作集约为 102.8/96.9 MB。
销毁后两侧子节点、动画与 Hook class 均为 0，无渲染错误。
夹具窗口隐藏且暂停，样本只用于同尺寸常驻资源对照，不代表完整应用前台或 10 分钟负载。
测试脚本、截图、日志、用户数据和补丁编辑目录在验证后清理。

本轮最终回归：893 项 Vitest、66 项 Node、Node/Web 类型、ESLint 与生产构建通过。默认引擎强制定位、逐词显示恢复和 QRC 单调配对由目标用例补充；未完成有声设备实测，内存场景差异见本地歌词管理维护文档。

### 2026-10-30 渐变跨音节

按 pnpm patch 和 patch-commit 更新 index.mjs 并核对声明及样式未需修改。原实现最多提前 80ms，
真实 Electron 在相邻音节开始前 200ms 测得共享遮罩为初始 -184.19px、独立正文为初始 -75.75px。
调整后同一夹具分别为 -110.514px 和 -21.45px，独立发音为 -53.6339px，渐变已经进入下一音节。
500ms 时间间隔与物理换行都保持初始位置，零渐变宽度从音节起点开始。
这些为真实浏览器计算样式测量，不是有声播放。

同次 Electron 对照使用修改前后仅遮罩计算不同的依赖文件，在两个独立渲染进程中各加载
相同 40 行、普通词、强调词和逐词发音，窗口均为 1000×800 且隐藏，禁用后台节流；
运行 30 秒后冻结，再于启动约 61 秒采集 `app.getAppMetrics()`。基线渲染进程的工作集
从 84,532 KB 到 98,812 KB，privateBytes 从 34,568 KB 到 46,756 KB；补丁进程分别从
87,104 KB 到 101,736 KB，以及从 34,768 KB 到 47,560 KB。终点差为工作集 2,924 KB、
privateBytes 804 KB；仅为单次、同尺寸隐藏夹具的短期对照，不能代表完整应用或长期内存变化。
销毁后两侧均为根子节点 0、活动动画 0，独立遮罩 Hook class 已移除。

### 2026-12-14 定位与跨词渐变

对齐比例不高于 40% 时按顶部定位，其他位置按中心定位。重叠持续至少 500ms 时，
抬高开关将锚点交给第二主行，计算展开的背景行高度。点击传入 scrollToTime(timeMs, false)
保留弹簧滚动，显式定位仍可立即跳转。复制只排除 .lp-roman-word，译文通过 .lp-trans 标识。

Electron 隐藏窗口 1000×800，40 行相同逐词发音，两个独立渲染进程共用新 CSS，约 61 秒
app.getAppMetrics() 旧版与新版 JS 工作集分别为 90,252 和 100,100 KB，privateBytes 分别为
39,668 和 39,180 KB。此为单次夹具对照，不能推断长期负载。后续需实机复核不同字体与长歌播放。

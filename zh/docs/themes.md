# 用主题自定义 Pi

主题控制 Pi 在交互模式和 HTML 导出中使用的颜色。Pi 内置 `system`、`dark` 和 `light` 主题。你可以固定使用一个主题、跟随终端的浅色或深色外观，或创建自己的配色。

## 使用终端的颜色

`system` 是默认主题。Pi 根据终端主题生成配色，使它与终端一致，而不是使用自己的固定色板：

- Pi 查询终端的默认前景色、背景色和 16 种 ANSI 颜色。
- Pi 中每种颜色的色相来自一种 ANSI 颜色，例如错误取自红色，链接取自蓝色。
- Pi 调整各颜色的明度，使其与背景达到最低对比度要求。正文与背景及所有面板的对比度至少达到 WCAG 的 4.5:1。
- 终端在浅色和深色之间切换时，Pi 会重新查询颜色并生成主题。

主题会根据终端提供的信息调整：

| 终端报告的信息 | 结果 |
|---|---|
| 背景色和 ANSI 颜色 | 使用终端色板的颜色，并根据实际背景调整。 |
| 仅背景色 | 使用 Pi 自带的色相，并根据实际背景调整。 |
| 无 | 使用 ANSI 颜色索引和终端默认颜色，由终端自行渲染。次要文本以淡色显示，面板没有背景色。 |

Pi 启动时会查询终端颜色。终端通常在几毫秒内响应，Pi 最多等待 100 毫秒再显示启动标题。如果终端没有及时响应，Pi 会回退到 ANSI 颜色，但如果之后收到颜色（例如通过较慢的 SSH 连接），仍会应用它们。`system` 是保留名称，同名的自定义主题会被忽略。

<a id="selecting-a-theme"></a>

## 选择主题

打开 `/settings`，选择 **Theme**。你可以对所有终端外观使用同一个主题，也可以分别为浅色和深色终端选择主题。

选择结果保存到 `theme` [设置](settings.md#terminal-and-display)：

```json
{
  "theme": "dark"
}
```

未设置 `theme` 时，Pi 使用 `system`。

自动模式先存浅色主题，再存深色主题：

```json
{
  "theme": "light/dark"
}
```

Pi 根据终端报告的背景色和前景色判断终端是浅色还是深色。如果终端不报告背景色，Pi 会依次参考终端的浅色/深色通知、`COLORFGBG` 环境变量，最后回退到深色。同一判断既用于选择浅色/深色主题对中的主题，也用于决定 `system` 的外观。启用自动模式时，终端报告外观变化后，Pi 会切换主题。主题名不能包含 `/`，因为该字符保留给此设置格式。

使用 `--use-theme` 可以为单次运行选择初始主题，而不更改已保存的设置：

```bash
pi --use-theme light
pi --use-theme light/dark
```

命令行选项见 [CLI 资源](../../packages/coding-agent/docs/cli.md#resources)。

## 创建自定义主题

复制一个[内置主题](https://github.com/earendil-works/pi/tree/main/packages/coding-agent/src/modes/interactive/theme)，或新建符合[架构](https://pi.dev/schemas/theme.schema.json)的 JSON 文件。内置主题使用 OKHSL 颜色，通过变量复用多个角色共享的颜色，因此可以直接调整色相、饱和度或明度。

1. 将文件保存为 `<agent-dir>/themes/my-theme.json`。智能体目录默认为 `~/.pi/agent`。
2. 将 `name` 设为 `my-theme`。
3. 修改 `vars` 和 `colors` 中的值。
4. 通过 `/settings` 选择 `my-theme`。

请用主题名作为文件名。Pi 只会热重载 `<agent-dir>/themes/<name>.json` 中当前生效的用户主题。新增或修改其他来源的主题后，请运行 `/reload`。

## 了解主题文件

| 属性 | 必填 | 用途 |
|---|---|---|
| `$schema` | 否 | 让编辑器使用 Pi 发布的架构进行校验和补全。 |
| `name` | 是 | 在选择器和设置中标识主题。必须唯一，不能包含 `/`，也不能是 `system`。 |
| `appearance` | 否 | `"dark"` 或 `"light"`：主题适用的背景。省略时，Pi 从主题颜色推断。 |
| `vars` | 否 | 定义可复用的颜色值。变量可以引用其他变量。 |
| `colors` | 是 | 为终端界面角色指定颜色。架构会标明哪些角色是必填或可选的。 |
| `export` | 否 | 覆盖 HTML 导出的页面和面板背景。 |

主题对象采用严格校验：只接受文档中列出的顶层字段和颜色标记。请在 `vars` 下定义可复用的自定义颜色。`colors` 或 `export` 中的自定义键，以及额外的顶层元数据都不会被接受。

颜色有六种写法：

| 形式 | 示例 | 含义 |
|---|---|---|
| RGB 十六进制 | `"#0af"` 或 `"#00aaff"` | 3 位或 6 位的 sRGB 颜色。 |
| OKLCH | `"oklch(62% 0.1 200)"` | 感知明度、彩度和色相。 |
| OKHSL | `"okhsl(250 60% 55%)"` | 色相、饱和度和明度。饱和度相对于 sRGB 色域在该色相及明度下的上限，因此所有值都在色域内，相同饱和度看起来同样鲜艳。 |
| 256 色索引 | `39` | 从 `0` 到 `255` 的 ANSI 色板索引。 |
| 变量引用 | `"primary"` | `vars` 中某个条目的值。 |
| 终端默认值 | `""` | 终端默认的前景色或背景色。 |

终端默认颜色按终端自己的颜色渲染。当 Pi 需要具体值时（例如导出 HTML 或扩展进行颜色计算），它会使用终端报告的默认颜色，或按主题外观估算为黑色或白色。

Pi 可以解析多级变量引用。变量缺失或循环引用都会使主题无效。终端支持时，Pi 使用真彩色，把 OKLCH 映射到 sRGB 色域；对 256 色终端，Pi 使用近似颜色。HTML 导出会将 OKHSL 转换为十六进制，因为 CSS 不支持 OKHSL。如果颜色与源值不同，请检查终端的真彩色检测和对比度设置。参阅[配置终端](terminal-setup.md#override-detected-capabilities)。

确切属性、必填颜色和可用的值类型见[主题 JSON 架构](https://pi.dev/schemas/theme.schema.json)。

Pi 会在启动和 `/reload` 时报告无效的主题文件。

## 找到要修改的颜色

主题颜色描述的是界面角色，而不是特定组件。可按下表查找架构中相应的部分：

| 区域 | 颜色名称 |
|---|---|
| 通用界面 | `accent`、`border*`、`text`、`muted`、`dim`、`success`、`error`、`warning` |
| 选区和全屏 | `selectedBg`、`searchMatch*`、`scrollbar*` |
| 消息 | `userMessage*`、`customMessage*`、`thinkingText` |
| 工具执行 | `toolPendingBg`、`toolSuccessBg`、`toolErrorBg`、`toolTitle`、`toolOutput` |
| Markdown | `md*` |
| 工具差异 | `toolDiff*` |
| 语法高亮 | `syntax*` |
| 编辑器模式 | `thinking*`、`bashMode` |
| HTML 导出 | `export.pageBg`、`export.cardBg`、`export.infoBg` |

格式以架构为准。内置主题提供完整的值，可以复制后调整。

以下五个颜色是可选的，省略时继承另一个颜色：

| 可选颜色 | 回退颜色 |
|---|---|
| `scrollbarTrack` | `muted` |
| `scrollbarThumb` | `text` |
| `searchMatchBg` | `selectedBg` |
| `searchMatchText` | `text` |
| `thinkingMax` | `thinkingXhigh` |

省略 `export` 颜色时，Pi 根据 `userMessageBg` 计算 HTML 页面和面板的背景色。

## 从项目或包加载主题

将项目主题放在 `.pi/themes/` 中。只有授予[项目信任](security.md#understand-project-trust)后，项目主题才会加载。

也可以通过 `themes` 设置加载主题文件和目录，或将主题放在 Pi 包中分发。参阅[配置](configuration.md)、[设置](settings.md#resources)和 [Pi 包](packages.md)。

每个已加载主题都必须有唯一的名称。Pi 会将重名报告为资源冲突。

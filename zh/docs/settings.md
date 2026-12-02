# 设置参考

本页列出用户可配置的设置及其类型、默认值和用途。项目设置覆盖智能体目录中的设置，资源列表则合并。文件位置和信任规则见[配置](configuration.md)。

在 `settings.json` 中添加 `"$schema": "https://pi.dev/schemas/settings.schema.json"`，即可在编辑器中使用校验和补全。

## 模型与思考

<a id="model-cycling"></a>

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `defaultProvider` | string | 自动 | 启动时使用的 AI 提供商。 |
| `defaultModel` | string | 自动 | 启动时使用的模型 ID。 |
| `defaultThinkingLevel` | `"off" \| "minimal" \| "low" \| "medium" \| "high" \| "xhigh" \| "max"` | `"medium"` | 启动时使用的思考级别。 |
| `modelThinkingLevels` | object | 无 | 每个模型启动时的思考级别，以精确的 `provider/modelId` 为键。 |
| `thinkingBudgets` | object | 内置预算 | `minimal`、`low`、`medium` 和 `high` 思考级别的令牌预算。 |
| `enabledModels` | `string[]` | 所有可用模型 | 启动时选择模型和循环切换模型所用的匹配模式。格式与 `--models` 相同。 |
| `hideThinkingBlock` | boolean | `false` | 在对话记录中隐藏思考内容。 |
| `showCacheMissNotices` | boolean | `false` | 显示重大缓存未命中、缓存保温成功、压缩用量和提供商恢复的通知。 |
| `cacheWarming` | `"off" \| "streaming" \| "idle"` | `"idle"` | 运行期间保持符合条件的提供商提示词缓存有效；`"idle"` 还会在两次运行之间保温最多 30 分钟。`"streaming"` 只在运行期间保温。仅限全局设置。 |

只有模型声明了缓存有效期，且 Pi 估算能避免至少 0.05 美元的缓存未命中费用时，才会进行缓存保温。刷新用量计入会话总量，但不会进入模型上下文。`/session` 显示下一次决定；扩展可用 `cache_warming_decision` 覆盖它。参阅[提示词缓存有效期](../../packages/coding-agent/docs/models.md#prompt-cache-lifetimes)。

模型选择和思考级别控制见[选择模型](../../packages/coding-agent/docs/models.md)。

## 交互

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `steeringMode` | `"all" \| "one-at-a-time"` | `"one-at-a-time"` | 队列中引导消息的发送方式。 |
| `followUpMode` | `"all" \| "one-at-a-time"` | `"one-at-a-time"` | 队列中后续消息的发送方式。 |
| `externalEditor` | string | 依次尝试 `$VISUAL`、`$EDITOR` 和平台默认命令 | 外部编辑器快捷键启动的命令。 |
| `doubleEscapeAction` | `"tree" \| "fork" \| "none"` | `"tree"` | 编辑器为空时连按两次 Escape 的操作。 |
| `treeFilterMode` | `"default" \| "no-tools" \| "user-only" \| "labeled-only" \| "all"` | `"default"` | `/tree` 的初始筛选方式。 |
| `defaultProjectTrust` | `"ask" \| "always" \| "never"` | `"ask"` | 默认的项目信任行为。**只能在智能体目录的设置中配置。** |

<a id="tools"></a>

## 工具

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `defaultTools` | `string[]` | `read`、`bash`、`edit`、`write` | 启动时启用的工具。普通名称替换默认列表；`+name` 添加工具，`-name` 移除工具。空数组禁用所有内置工具，但不影响扩展或 SDK 工具。 |
| `codemode.mode` | `"on"` \| `"only"` | `"on"` | `codemode` 工具启用时展示工具的方式。`on`：在已声明工具的描述后附加如何在脚本中调用它的说明，`codemode` 只列出未声明的工具。`only`：`codemode` 列出脚本能调用的所有工具，已启用的内置工具和扩展工具不再直接提供给模型，模型通过 `codemode` 调用它们。 |
| `codemode.inlineBudget` | number | `3000` | `codemode` 工具描述中用于工具声明的估算令牌预算（字符数 / 4）。放不下的工具不直接列出，可用 `searchTools()` 查找。`0` 只列出命名空间。 |

可用的内置工具为 `read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find` 和 `ls`。`defaultTools` 还可以指定由内置扩展注册但未启用的 `codemode` 和 `tool_search`，以及其他注册后尚未启用的扩展工具。

如果列表中只有 `+name` 与 `-name` 条目，就会修改继承的选择，而不是替换它。以下示例在默认工具之外启用 `codemode`：

```json
{
  "defaultTools": ["+codemode"]
}
```

`["-bash", "+powershell", "+grep"]` 会用 `powershell` 替换 `bash`，并启用 `grep`。项目设置在用户设置之上应用：如果项目列表只有 `+name` 和 `-name`，就修改用户的选择；如果其中有普通名称，就替换用户的选择。同一列表中，先用普通名称建立选择，再按顺序应用 `+name` 和 `-name`。

`/reload` 会启用新加入 `defaultTools` 的工具，但不会禁用已经从列表移除的工具，也不会重新启用你手动关闭且配置未变的工具。使用普通名称的 `--tools`、`--no-tools` 和 `--no-builtin-tools` 都会覆盖 `defaultTools`，重新加载时也一样。

CLI 工具选项只覆盖本次调用的设置。如果 `--tools` 仅包含 `+name` 和 `-name`，则修改最终解析出的 `defaultTools` 列表，例如 `pi --tools +codemode`。运行 `/reload` 后，这些条目仍会应用到重新加载的设置，因此通过 `-name` 移除的工具不会恢复。参阅[命令行](../../packages/coding-agent/docs/cli.md#tools)。

<a id="sessions-and-context"></a>

## 会话与上下文

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `sessionDir` | string | 智能体会话目录 | 会话存储目录。相对路径以工作目录为基准。`PI_CODING_AGENT_SESSION_DIR` 和 `--session-dir` 会覆盖此设置。 |
| `sessionShareDestination` | `"auto" \| "gist" \| "radius"` | `"auto"` | `/share` 的目标。`auto` 在已认证时使用 Radius，否则创建 GitHub gist。`gist` 始终使用 gist。`radius` 要求通过 Radius 认证，不会回退到 gist。 |

### 压缩

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `compaction.enabled` | boolean | `true` | 启用自动压缩。 |
| `compaction.reserveTokens` | number | `16384` | 剩余上下文令牌低于此值时开始自动压缩。 |
| `compaction.keepRecentTokens` | number | `20000` | 原样保留而不做摘要的近期令牌数。 |
| `compaction.modelOverrides` | object | 无 | 每个模型的令牌设置，以精确的 `provider/modelId` 为键。 |

<a id="per-model-compaction-overrides"></a>

压缩设置的令牌数必须是非负安全整数。每项数值独立按以下顺序解析：匹配模型的覆盖值、常规压缩设置、内置默认值。查找模型之前会先合并项目和用户设置中的对象。

触发、摘要和校验行为见[压缩参考](compaction.md)。

### 分支摘要

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `branchSummary.reserveTokens` | number | `16384` | 总结分支历史时预留的令牌数。 |
| `branchSummary.skipPrompt` | boolean | `false` | 跳过分支摘要提示，默认不生成摘要。 |

<a id="terminal-and-display"></a>

## 终端与显示

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `theme` | string | `"system"` | 内置或自定义主题名称。`system` 根据终端主题决定颜色。 |
| `quietStartup` | boolean \| `"header"` | `false` | `true` 隐藏启动标题和已加载资源列表。`"header"` 保留标题（版本和按键提示），但隐藏模型范围行和已加载资源列表。 |
| `tuiMode` | `"regular" \| "fullscreen"` | `"fullscreen"` | 交互式终端界面模式。 |
| `fullscreenExitOutput` | `"transcript" \| "resume-hint"` | `"transcript"` | 退出全屏模式时打印的内容。 |
| `fullscreenScrollbar` | `"auto" \| "always" \| "hidden"` | `"auto"` | 全屏模式下对话记录的滚动条行为。 |
| `fullscreenCopyOnSelect` | boolean | `true` | 在全屏模式下自动复制选中的文本。 |
| `fullscreenWheelScrollLines` | `"auto"` \| number | `"auto"` | 全屏模式下每次鼠标滚轮事件滚动的行数，范围为 1 至 100。`"auto"` 在本地 macOS 终端中每次移动一行，因为终端已对滚轮和触控板输入加速；在其他环境或通过 SSH 时，快速滚动最多可每次移动 6 行。Alt+滚轮移动距离为平时的五倍。 |
| `editorPaddingX` | number | `0` | 编辑器水平内边距，范围为 0 至 3 个字符格。 |
| `outputPad` | `0 \| 1` | `1` | 消息、工具输出、`!` 命令输出和摘要块在对话记录中的水平内边距。 |
| `autocompleteMaxVisible` | number | `5` | 可见的自动补全条目数，范围为 3 至 20。 |
| `showHardwareCursor` | boolean | `false` | 使用终端光标，而不是由 Pi 绘制光标。Pi 仍会为输入法定位光标。 |
| `terminal.showImages` | boolean | `true` | 如果终端支持，则显示行内图像。 |
| `terminal.imageWidthCells` | number | `60` | 行内图像的首选宽度，以字符格为单位。 |
| `terminal.clearOnShrink` | boolean | `false` | 渲染内容缩短时清除空行。未设置时，`PI_CLEAR_ON_SHRINK=1` 可启用此功能。 |
| `terminal.showTerminalProgress` | boolean | `false` | 在终端标签页中显示 OSC 9;4 进度。 |
| `terminal.hyperlinks` | `boolean \| "auto"` | `"auto"` | 覆盖 OSC 8 超链接检测。 |
| `terminal.images` | `"kitty" \| "iterm2" \| "auto" \| false` | `"auto"` | 覆盖行内图像协议检测。 |
| `terminal.trueColor` | `boolean \| "auto"` | `"auto"` | 覆盖真彩色检测。 |
| `images.autoResize` | boolean | `true` | 将图像缩小至最多 2000 × 2000 像素，再发送给模型。 |
| `images.blockImages` | boolean | `false` | 阻止向模型发送图像。 |
| `markdown.codeBlockIndent` | string | `"  "` | 用于缩进渲染后代码块的前缀。 |
| `markdown.mermaid` | `"off" \| "final" \| "streaming"` | `"streaming"` | Mermaid 渲染模式。 |

格式和平台说明见[主题](themes.md)与[终端设置](terminal-setup.md)。

## 网络与重试

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `transport` | `"auto" \| "sse" \| "websocket" \| "websocket-cached"` | `"auto"` | AI 提供商支持多种传输方式时，优先使用的方式。 |
| `httpProxy` | string | 无 | Pi 管理的 HTTP 客户端用作 `HTTP_PROXY` 和 `HTTPS_PROXY` 的代理 URL。**只能在智能体目录的设置中配置。** |
| `httpIdleTimeoutMs` | number \| `"disabled"` | `300000` | HTTP 标头和正文的空闲超时，单位为毫秒。设为 `0` 或 `"disabled"` 可禁用。 |
| `websocketConnectTimeoutMs` | number \| `"disabled"` | `15000` | WebSocket 连接超时，单位为毫秒。设为 `0` 或 `"disabled"` 可禁用。 |
| `retry.enabled` | boolean | `true` | 在智能体层对暂时性故障自动重试。 |
| `retry.maxRetries` | number | `3` | 智能体层的最大重试次数。 |
| `retry.baseDelayMs` | number | `2000` | 指数退避的初始等待时间，单位为毫秒。 |
| `retry.maxAgentDelayMs` | number | `60000` | 智能体层重试的最长等待时间，单位为毫秒。 |
| `retry.provider.timeoutMs` | number | `httpIdleTimeoutMs` | 提供商请求超时，单位为毫秒。 |
| `retry.provider.maxRetries` | number | `0` | 提供商层的重试次数。 |
| `retry.provider.maxRetryDelayMs` | number | `60000` | 服务器要求的最长等待时间，单位为毫秒。设为 `0` 可取消上限。 |

除非需要在提供商层重试，否则将 `retry.provider.maxRetries` 保持为 `0`。提供商重试可能导致 Pi 无法及时自行处理配额和用量限制错误。

## Shell

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `shellPath` | string | 平台默认值 | 自定义 shell 可执行文件路径。支持以 `~` 开头。 |
| `shellCommandPrefix` | string | 无 | 添加到每条 shell 命令之前的前缀。 |
| `npmCommand` | `string[]` | `npm` | 用于查找和安装 npm 包的命令及参数。 |
| `selfUpdateCommand` | `string[]` | 无 | `pi update` 用于更新 Pi 本身的命令及参数，支持 `{packageName}`、`{version}` 和 `{installSpec}` 占位符。`PI_SELF_UPDATE_COMMAND` 优先。**只能在智能体目录的设置中配置。** 参阅[自定义更新命令](../../packages/coding-agent/docs/cli.md#custom-update-command)。 |

Shell 配置见 [Shell 别名](shell-aliases.md)，包管理器行为见 [Pi 包](packages.md)。

<a id="resources"></a>

## 资源

用户设置中的资源路径相对于智能体目录解析，项目设置中的资源路径则相对于项目的 `.pi` 目录。也支持绝对路径和 `~`。

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `packages` | array | `[]` | npm、git 或本地 Pi 包来源。参阅 [Pi 包](packages.md)。 |
| `extensions` | `string[]` | `[]` | 扩展文件或目录。 |
| `skills` | `string[]` | `[]` | 技能文件或目录。 |
| `prompts` | `string[]` | `[]` | 提示词模板文件或目录。 |
| `themes` | `string[]` | `[]` | 主题文件或目录。 |
| `enableSkillCommands` | boolean | `true` | 将技能注册为 `/skill:name` 命令。 |

资源数组支持用 `!pattern` 按通配模式排除，用 `+path` 精确包含，用 `-path` 精确排除。Pi 会加载用户级和项目级设置中列出的资源。

`extensions` 中的内置扩展名为 `builtin:mcp`、`builtin:llama.cpp`、`builtin:codemode` 和 `builtin:tool-search`。它们默认加载；例如用 `-builtin:mcp` 禁用其中一个。项目设置中的 `+builtin:<name>` 或 `-builtin:<name>` 会覆盖用户设置。`pi config` 会在 Built-in 分类中列出它们。`--no-extensions` 也会禁用它们；用 `-e builtin:<name>` 可显式加载某一个内置扩展。

## 更新、遥测与警告

| 设置 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `collapseChangelog` | boolean | `false` | 更新后显示精简版变更日志。扩展包的变更日志也会缩减为每包一行。 |
| `enableInstallTelemetry` | boolean | `true` | 启用匿名安装和更新报告，以及特定提供商的归因请求头。不控制更新检查。 |
| `enableAnalytics` | boolean | `false` | 选择共享分析数据。目前仅用于实验性的首次运行设置。 |
| `warnings.anthropicExtraUsage` | boolean | `true` | 使用 Anthropic 订阅认证可能产生额外付费用量时发出警告。 |

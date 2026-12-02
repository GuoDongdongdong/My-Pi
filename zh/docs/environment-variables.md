# 环境变量

Pi 以三种方式使用环境变量：

- `PI_OFFLINE` 等变量用于配置 Pi 进程。
- Pi 设置进程标记，让子进程能够识别启动自己的智能体是 Pi。
- 通过模型可调用的 shell 工具运行命令时，会向命令传递描述当前会话的 `PI_*` 变量。

提供商 API 密钥变量单独列在[提供商](../../packages/coding-agent/docs/providers.md#use-an-api-key-from-the-environment)中。

## 进程标记

CLI 和 RPC 入口会设置两个进程标记：

- `AI_AGENT=pi` 是通用标记，可让工具识别启动该进程的智能体是 Pi。
- `PI_CODING_AGENT=true` 是 Pi 专用标记，可让子进程识别自己在 Pi 中运行。

子进程会继承两个标记。它们不对应特定会话，也不会在通过 SDK 嵌入 Pi 时自动设置。

## Shell 工具的会话环境

`bash` 和 `powershell` 工具运行的命令可获得当前 Pi 会话状态：

| 变量 | 说明 |
|---|---|
| `PI_SESSION_ID` | 当前会话 ID |
| `PI_SESSION_FILE` | 当前会话 JSONL 文件的绝对路径；临时会话不设置该值 |
| `PI_PROVIDER` | 当前所选模型的提供商 |
| `PI_MODEL` | 当前所选模型的 ID |
| `PI_REASONING_LEVEL` | 当前实际使用的推理级别：`off`、`minimal`、`low`、`medium`、`high`、`xhigh` 或 `max` |

每条命令启动时才确定这些值。因此，切换模型或更改推理级别后，无须重启 Pi，下一条 shell 命令就会得到新值。`PI_PROVIDER` 和 `PI_MODEL` 表示在 Pi 中选定的模型，而不是路由器内部可能选择的其他上游模型。

要确认正在使用的模型或提供商，请查看这些变量，不要根据系统提示词推断：

```bash
printf '%s/%s\n' "$PI_PROVIDER" "$PI_MODEL"
printf 'reasoning=%s session=%s\n' "$PI_REASONING_LEVEL" "$PI_SESSION_ID"
```

会话持久化时，可以直接检查会话文件：

```bash
if [ -n "$PI_SESSION_FILE" ]; then
  tail -n 1 "$PI_SESSION_FILE"
fi
```

这些变量会注入模型可以调用的 `bash` 和 `powershell` 工具，不会注入用户输入的 `!` 或 `!!` 命令。

### 自定义 shell 工具

用 `createBashTool()` 或 `createPowerShellTool()` 创建并注册到 Pi 的工具，默认提供会话环境。变量在 `spawnHook` 之前注入，因此钩子可以通过 `ctx.env` 访问：

```typescript
const bashTool = createBashTool(cwd, {
  spawnHook: (ctx) => ({
    ...ctx,
    env: { ...ctx.env, CI: "1" },
  }),
});
```

可以单独关闭会话元数据，不影响启动钩子：

```typescript
const powershellTool = createPowerShellTool(cwd, {
  exposeSessionEnvironment: false,
  spawnHook: (ctx) => ctx,
});
```

关闭后，Pi 会移除从父进程继承的这些变量，避免嵌套的 Pi 进程暴露过时的父会话元数据。

<a id="pi-process-configuration"></a>

## Pi 进程配置

以下变量由 Pi 自身读取：

| 变量 | 说明 |
|---|---|
| `PI_CODING_AGENT_DIR` | 覆盖配置目录；默认是 `~/.pi/agent` |
| `PI_CODING_AGENT_SESSION_DIR` | 覆盖会话存储目录；`--session-dir` 优先 |
| `PI_PACKAGE_DIR` | 覆盖包目录，适用于 Nix/Guix 的存储路径 |
| `PI_OFFLINE` | 禁用自动网络活动，包括模型目录刷新 |
| `PI_SKIP_VERSION_CHECK` | 禁用向 `pi.dev` 查询最新版本的请求 |
| `PI_SELF_UPDATE_COMMAND` | `pi update` 用来更新 Pi 本身的命令，按空白字符拆分，支持 `{packageName}`、`{version}` 和 `{installSpec}` 占位符。优先于 `selfUpdateCommand` 设置。参阅[自定义更新命令](../../packages/coding-agent/docs/cli.md#custom-update-command) |
| `PI_TELEMETRY` | 覆盖安装和更新遥测，以及发送给提供商的归因请求头：`1`/`true`/`yes` 或 `0`/`false`/`no` |
| `PI_CODEMODE_MAX_WORKERS` | 单个进程的所有会话允许同时存活的 codemode 工作线程上限；默认为 `2`。每个工作线程上的脚本最多可使用 256 MB。如果一个进程运行多个会话（例如进程内子智能体），可调高此值。其他脚本会等待空闲的工作线程。参阅 [Codemode](../../packages/coding-agent/docs/codemode.md) |
| `PI_CACHE_RETENTION` | 设为 `long`，以延长支持该功能的提供商的提示词缓存期限 |
| `PI_SHARE_VIEWER_URL` | 覆盖 `/share` 使用的基础 URL |
| `PI_RADIUS_GATEWAY` | 覆盖 `/bug` 上传使用的 Radius 网关源地址 |
| `PI_CLEAR_ON_SHRINK` | 设为 `1` 可在渲染内容缩短时清除空行；`terminal.clearOnShrink` 设置优先。参阅[设置](settings.md) |
| `PI_HARDWARE_CURSOR` | 设为 `1` 可显示硬件光标；参阅[终端设置](terminal-setup.md) |
| `PI_CLIPBOARD_OSC52` | 设为 `1` 时，在写入本地剪贴板后还会通过 OSC 52 把复制的文本发送给终端，行为与通过 SSH 使用 Pi 时相同。适用于远程客户端在没有 SSH 变量的情况下连接 Pi，例如从另一台机器连接终端复用器，或使用远程 IDE 守护进程 |
| `PI_HYPERLINKS` | 用 `1`、`0` 或 `auto` 覆盖 OSC 8 超链接检测 |
| `PI_PROGRAM_STATUS` | 覆盖 OSC 7501 程序状态检测：`1` 始终报告，`0` 从不报告；否则 Pi 只在终端确认支持后报告。参阅[终端设置](terminal-setup.md#program-status) |
| `PI_IMAGE_PROTOCOL` | 用 `kitty`、`iterm2`、`none` 或 `auto` 覆盖行内图像协议检测 |
| `PI_TRUE_COLOR` | 用 `1`、`0` 或 `auto` 覆盖真彩色检测 |
| `PI_TUI_ESC_TIMEOUT` | 收到单独的 ESC 后等待多久才将其解释为 Escape，单位为毫秒；SSH 环境中默认为 `100`，否则为 `10`。如果 Alt 组合键被误判为 Escape，可以调高此值 |
| `VISUAL`、`EDITOR` | 未设置 `externalEditor` 时用于选择外部编辑器 |
| `HTTP_PROXY`、`HTTPS_PROXY` | 为出站 HTTP 请求配置代理 |

`ANTHROPIC_API_KEY`、`OPENAI_API_KEY` 等提供商凭据及特定提供商的配置，均列在[提供商](../../packages/coding-agent/docs/providers.md#use-an-api-key-from-the-environment)中。

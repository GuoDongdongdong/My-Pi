# 配置

Pi 支持用户级配置和项目级配置。用户级配置位于智能体目录，默认为 `~/.pi/agent`。项目级配置位于工作目录下的 `.pi`，只有授予[项目信任](security.md#understand-project-trust)后才会加载。唯一的例外是 `sessionDir`：Pi 会在判定项目是否受信任之前读取它，以便定位会话。

在交互模式下，可用 `/settings` 修改常用偏好。对于其他选项，可以让 Pi 更新配置，也可以直接编辑相关文件。手动修改设置、快捷键、指令或资源后，运行 `/reload`。

<a id="agent-directory"></a>

## 智能体目录

下文用 `<agent-dir>` 表示智能体目录。可以用 `PI_CODING_AGENT_DIR` 环境变量或 SDK 的 [`agentDir`](../../packages/coding-agent/docs/sdk.md) 选项指定其位置。

| 路径 | 用途 |
|---|---|
| `<agent-dir>/settings.json` | 用户级[设置](settings.md)，包括偏好、默认值、资源路径和 Pi 包声明。 |
| `<agent-dir>/keybindings.json` | 自定义终端界面和应用的[快捷键](keybindings.md)。 |
| `<agent-dir>/mcp.json` | 每个项目都可使用的 [MCP 服务器](../../packages/coding-agent/docs/mcp.md)。 |
| `<agent-dir>/models.json` | [兼容端点、模型和模型覆盖配置](../../packages/coding-agent/docs/models.md#configure-a-compatible-endpoint)。 |
| `<agent-dir>/auth.json` | 保存的 API 密钥和 OAuth 凭据。 |
| `<agent-dir>/AGENTS.override.md`、`AGENTS.md`、`AGENTS.MD`、`CLAUDE.md` 或 `CLAUDE.MD` | 适用于所有工作目录的用户指令。 |
| `<agent-dir>/SYSTEM.md` | 替换 Pi 的默认系统提示词。 |
| `<agent-dir>/APPEND_SYSTEM.md` | 向 Pi 的系统提示词添加指令。 |
| `<agent-dir>/extensions/` | 用户[扩展](../../packages/coding-agent/docs/extensions.md)。 |
| `<agent-dir>/skills/` | 用户[技能](skills.md)及其配套文件。 |
| `<agent-dir>/prompts/` | 以斜杠命令形式提供的用户[提示词模板](prompt-templates.md)。 |
| `<agent-dir>/themes/` | 用户[主题](themes.md)文件。 |

## 项目 `.pi` 目录

| 路径 | 用途 |
|---|---|
| `.pi/settings.json` | 项目级[设置](settings.md)、资源路径和 Pi 包声明。 |
| `.pi/mcp.json` | 项目的 [MCP 服务器](../../packages/coding-agent/docs/mcp.md)。 |
| `.pi/SYSTEM.md` | 替换该项目的系统提示词。 |
| `.pi/APPEND_SYSTEM.md` | 向系统提示词添加项目专用指令。 |
| `.pi/extensions/` | 项目扩展。 |
| `.pi/skills/` | 项目技能及其配套文件。 |
| `.pi/prompts/` | 以斜杠命令形式提供的项目提示词模板。 |
| `.pi/themes/` | 项目主题文件。 |

对于 `SYSTEM.md` 和 `APPEND_SYSTEM.md`，受信任的项目文件优先于智能体目录中的对应文件。同名文件不会合并。

<a id="context-files"></a>

## 上下文文件

上下文文件独立于项目的 `.pi` 配置。Pi 从智能体目录、工作目录及其各级父目录中加载这些文件。当 Pi 在某个上下文文件所在的目录或其下级目录中运行时，该文件就会生效。

`AGENTS.override.md` 只会替换同一目录下的 `AGENTS.md` 或 `CLAUDE.md`，不会阻止 Pi 加载智能体目录或其他目录中的上下文文件。

查找上下文文件不需要授予项目信任。

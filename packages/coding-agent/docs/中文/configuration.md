# 配置 Pi

Pi 支持用户级和项目级配置。用户级配置保存在智能体目录中，默认是 `~/.pi/agent`。项目配置保存在工作目录的 `.pi` 下，通过[项目信任](security.md#understand-project-trust)检查后才会加载。`sessionDir` 是例外，Pi 会先读取它以定位会话，再判断项目信任状态。

在交互模式中，可以使用 `/settings` 修改常用偏好。其他选项可交给 Pi 更改，也可以直接编辑相关配置文件。手动修改设置、快捷键、指令或资源后，执行 `/reload` 重新加载。

<a id="agent-directory"></a>

## 智能体目录

下文用 `<agent-dir>` 表示智能体目录。可以用环境变量 `PI_CODING_AGENT_DIR` 或 SDK 的 [`agentDir`](sdk.md) 选项指定其位置。

| 路径 | 用途 |
|---|---|
| `<agent-dir>/settings.json` | 用户级[设置](settings.md)，包括偏好、默认值、资源路径和 Pi 包声明。 |
| `<agent-dir>/keybindings.json` | 自定义终端界面和应用[快捷键](keybindings.md)。 |
| `<agent-dir>/mcp.json` | 供所有项目使用的 [MCP 服务器](mcp.md)。 |
| `<agent-dir>/models.json` | [兼容端点、模型和模型覆盖项](models.md#configure-a-compatible-endpoint)。 |
| `<agent-dir>/auth.json` | 已保存的 API 密钥和 OAuth 凭据。 |
| `<agent-dir>/AGENTS.override.md`、`AGENTS.md`、`AGENTS.MD`、`CLAUDE.md` 或 `CLAUDE.MD` | 跨工作目录生效的用户指令。 |
| `<agent-dir>/SYSTEM.md` | 替换 Pi 的默认系统提示词。 |
| `<agent-dir>/APPEND_SYSTEM.md` | 为 Pi 的系统提示词追加指令。 |
| `<agent-dir>/extensions/` | 用户级[扩展](extensions.md)。 |
| `<agent-dir>/skills/` | 用户级[技能](skills.md)和配套文件。 |
| `<agent-dir>/prompts/` | 以斜杠命令提供的用户级[提示词模板](prompt-templates.md)。 |
| `<agent-dir>/themes/` | 用户级[主题](themes.md)文件。 |

<a id="project-pi-directory"></a>

## 项目的 `.pi` 目录

| 路径 | 用途 |
|---|---|
| `.pi/settings.json` | 项目级[设置](settings.md)、资源路径和 Pi 包声明。 |
| `.pi/mcp.json` | 项目级 [MCP 服务器](mcp.md)。 |
| `.pi/SYSTEM.md` | 替换该项目的系统提示词。 |
| `.pi/APPEND_SYSTEM.md` | 为系统提示词追加项目专用指令。 |
| `.pi/extensions/` | 项目扩展。 |
| `.pi/skills/` | 项目技能和配套文件。 |
| `.pi/prompts/` | 以斜杠命令提供的项目提示词模板。 |
| `.pi/themes/` | 项目主题文件。 |

对于 `SYSTEM.md` 和 `APPEND_SYSTEM.md`，受信任的项目文件优先于智能体目录中的同名文件。同名文件不会合并。

<a id="context-files"></a>

## 上下文文件

上下文文件独立于项目的 `.pi` 配置。Pi 从智能体目录、工作目录及其各级父目录加载上下文文件。只要 Pi 在该文件所在目录或其子目录中运行，该文件就会生效。

`AGENTS.override.md` 只替换同一目录中的 `AGENTS.md` 或 `CLAUDE.md`。智能体目录和其他目录里的上下文文件仍会照常加载。

上下文文件的发现无需授予项目信任。

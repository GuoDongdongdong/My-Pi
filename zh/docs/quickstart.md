# 快速入门

Pi 在终端中运行，可以处理你机器上的文件。要使用 Pi，你需要通过受支持的提供商访问模型。你可以使用订阅、API 密钥或本地模型。

如需在 Windows 上原生安装，请参阅 [Windows 设置](windows.md)。如需在 Android 上使用，请参阅 [Termux 设置](termux.md)。

## 1. 安装 Pi

在 macOS、Linux 或 Windows 上使用安装程序安装 Pi：

```bash tab="macOS / Linux"
curl -fsSL https://pi.dev/install.sh | sh
```

```powershell tab="Windows"
powershell -c "irm https://pi.dev/install.ps1 | iex"
```

两种安装程序都会锁定所有依赖版本，并支持用 `pi update` 更新 Pi。也可以从 npm 安装 Pi，但这不会锁定间接依赖的版本。此方式需要 Node.js 22.19 或更新版本：

```bash
npm install -g --ignore-scripts @earendil-works/pi-coding-agent
```

常规 npm 安装不需要执行依赖的生命周期脚本。

如果在 macOS 或 Linux 上使用 Nix，可以通过 Pi 的 flake 安装最新版本。Nix 会从源码构建 Pi：

```bash
nix profile add github:earendil-works/pi/stable
```

旧版 Nix 使用 `nix profile install`。用 `nix profile upgrade pi` 更新；`pi update` 无法更新通过 Nix 安装的 Pi。要锁定某个版本，请使用 `github:earendil-works/pi/v1.0.0` 之类的标签。

验证安装：

```bash
pi --version
```

## 2. 启动 Pi

切换到想让 Pi 工作的目录，然后启动它：

```bash
cd /path/to/folder
pi
```

Pi 根据工作目录查找相关文件、指令和配置，并按工作目录对保存的会话分组。

<p align="center"><img src="../../packages/coding-agent/docs/images/interactive-mode.png" alt="Pi 在终端中运行，显示对话、输入编辑器和底部状态栏" width="750"></p>

界面会显示对话、用于输入提示词和命令的编辑器，以及显示当前工作目录、模型和会话状态的底部状态栏。参阅[在终端中使用 Pi](usage.md)，了解如何添加文件、执行命令、调整正在执行的任务和管理结果。

<a id="3-choose-a-model"></a>

## 3. 选择模型

**模型**负责生成 Pi 的回复。**提供商**是 Pi 用来访问模型的服务或账户。

在 Pi 中运行：

```text
/login
```

选择一个提供商，然后按照提示使用订阅或保存 API 密钥。如果想改用其他可用模型，再运行 `/model`。

有关受支持的提供商、通过环境变量认证、本地模型和自定义端点，请参阅[选择模型和提供商](../../packages/coding-agent/docs/models.md)。

## 4. 给 Pi 一个任务

Pi 会显示它执行的每次文件读取、搜索、命令和编辑操作，但不会在每次调用工具前征求确认。

输入符合你需求的任务，例如：

```text
总结 @meeting-notes.md，并把待办事项保存到 action-items.md。
```

```text
解释这个仓库的组织方式，以及如何运行检查。
```

```text
比较 @previous.csv 和 @current.csv，总结重要变化。
```

在编辑器中输入 `@` 可以搜索文件，无须输入完整路径。Pi 完成任务后，请检查它的回复和修改过的文件。重要工作请使用版本控制或备份。处理不受信任的内容或运行无人值守任务时，请使用容器或其他沙箱。参阅[安全](security.md)。

## 稍后继续

Pi 会自动保存会话。退出 Pi 后，可以用以下命令恢复同一工作目录中最近的会话：

```bash
pi --continue
```

用 `/resume` 选择其他已保存的会话。有关会话命名、分支、压缩、导出和分享，请参阅[继续会话或创建分支](sessions.md)。

## 后续步骤

- [交互式使用 Pi](usage.md)，了解输入方式、命令、快捷键和消息队列。
- [添加指令](configuration.md#context-files)，让 Pi 每次在指定目录中工作时都遵循这些指令。
- [选择模型和提供商](../../packages/coding-agent/docs/models.md)。

<a id="choose-how-to-customize-pi"></a>

### 选择自定义 Pi 的方式

优先选择满足需求的最简单方式：

| 需求 | 建议使用 |
|---|---|
| 为指定目录添加长期有效的指令 | [`AGENTS.md`](configuration.md#context-files) |
| 从 `/` 菜单复用提示词 | [提示词模板](prompt-templates.md) |
| 添加特定任务的指令和配套文件 | [技能](skills.md) |
| 添加可执行工具、命令或事件处理程序 | [扩展](../../packages/coding-agent/docs/extensions.md) |
| 构建自定义终端组件 | [终端界面](../../packages/coding-agent/docs/tui.md) |
| 连接尚不受支持的模型服务 | [自定义提供商](../../packages/coding-agent/docs/custom-provider.md) |
| 安装或分发多项资源 | [Pi 包](packages.md) |

## 卸载 Pi

如果通过 npm 安装了 Pi，运行：

```bash
npm uninstall -g @earendil-works/pi-coding-agent
```

如果使用了安装程序，请重新运行它，并选择 **Uninstall Pi**：

```bash
curl -fsSL https://pi.dev/install.sh | sh
```

如果通过 Nix 安装了 Pi，运行：

```bash
nix profile remove pi
```

以上方法都不会从 `~/.pi/agent/` 删除配置、凭据、会话或已安装的 Pi 包。

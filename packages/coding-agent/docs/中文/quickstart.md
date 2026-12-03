# 快速入门

Pi 在终端里运行，可以操作本机上的文件。使用前，你需要通过受支持的提供方访问模型，例如使用订阅、API 密钥或本地模型。

在 Windows 上原生运行请参阅 [Windows 配置](windows.md)，在 Android 上运行请参阅 [Termux 配置](termux.md)。

## 1. 安装 Pi

在 macOS、Linux 或 Windows 上运行安装脚本：

```bash tab="macOS / Linux"
curl -fsSL https://pi.dev/install.sh | sh
```

```powershell tab="Windows"
powershell -c "irm https://pi.dev/install.ps1 | iex"
```

两个安装脚本都会锁定所有依赖。安装后可用 `pi update` 更新 Pi。也可以通过 npm 安装，此方式不会锁定传递依赖，需要 Node.js 22.19 或更新版本：

```bash
npm install -g --ignore-scripts @earendil-works/pi-coding-agent
```

通过 npm 安装 Pi 时，无需运行依赖的生命周期脚本。

在 macOS 或 Linux 上，也可以通过 Pi 的 Nix flake 安装最新发行版。Nix 会从源码构建 Pi：

```bash
nix profile add github:earendil-works/pi/stable
```

旧版 Nix 使用 `nix profile install`。更新时运行 `nix profile upgrade pi`，通过 Nix 安装的版本不支持 `pi update`。要固定发行版本，可以指定标签，例如 `github:earendil-works/pi/v1.0.0`。

检查安装结果：

```bash
pi --version
```

## 2. 启动 Pi

进入要让 Pi 操作的目录，然后启动：

```bash
cd /path/to/folder
pi
```

Pi 根据工作目录发现文件、指令和配置，并按该目录归类保存的会话。

<p align="center"><img src="../images/interactive-mode.png" alt="Pi 在终端中的界面，包括会话、输入编辑器和底部状态栏" width="750"></p>

终端界面会显示对话、用于输入提示词和命令的编辑器，以及显示当前目录、模型和会话状态的底部状态栏。关于添加文件、运行命令、调整任务和管理结果，参阅[在终端中使用 Pi](usage.md)。

<a id="3-choose-a-model"></a>

## 3. 选择模型

**模型**负责生成 Pi 的回复。**提供方**是 Pi 用于访问模型的服务或账户。

在 Pi 中运行：

```text
/login
```

选择一个提供方，按提示使用订阅或保存 API 密钥。之后可以运行 `/model` 切换到另一款可用模型。

关于支持的提供方、通过环境变量进行身份验证、本地模型和自定义端点，请参阅[选择模型和提供方](models.md)。

## 4. 给 Pi 一个任务

Pi 会显示它进行的每一次文件读取、搜索、命令执行和编辑。工具调用无需逐次确认。

输入符合你当前需求的任务，例如：

```text
Summarize @meeting-notes.md and save the action items to action-items.md.
```

```text
Explain how this repository is structured and how to run its checks.
```

```text
Compare @previous.csv with @current.csv and summarize the important changes.
```

在编辑器里输入 `@` 即可搜索文件，无需填写完整路径。Pi 完成后，检查回复和所有变更过的文件。重要工作请使用版本控制或备份。处理不可信内容或让 Pi 无人值守运行时，请使用容器或其他沙箱。参阅[安全指南](security.md)。

## 稍后继续

Pi 会自动保存会话。退出 Pi 后，可以运行下列命令，恢复同一工作目录中最近的会话：

```bash
pi --continue
```

使用 `/resume` 可以选择其他已保存的会话。关于会话命名、分支、压缩、导出和共享，请参阅[会话与上下文](sessions.md)。

## 接下来可以做什么

- [交互式使用 Pi](usage.md)，了解输入、命令、快捷键和消息队列。
- [添加目录指令](configuration.md#context-files)，让 Pi 每次在该目录下工作时都遵循这些指令。
- [选择模型和提供方](models.md)。

<a id="choose-how-to-customize-pi"></a>

### 选择自定义方式

选用足以满足需求的机制：

| 需求 | 对应方式 |
|---|---|
| 为某个目录提供长期有效的指令 | [`AGENTS.md`](configuration.md#context-files) |
| 通过 `/` 菜单复用提示词 | [提示词模板](prompt-templates.md) |
| 增加任务专用指令和配套文件 | [技能](skills.md) |
| 添加可执行的工具、命令或事件处理器 | [扩展](extensions.md) |
| 构建自定义终端组件 | [终端界面](tui.md) |
| 接入尚未支持的模型服务 | [自定义提供方](custom-provider.md) |
| 安装或分发多项资源 | [Pi 包](packages.md) |

## 卸载 Pi

如果通过 npm 安装，运行：

```bash
npm uninstall -g @earendil-works/pi-coding-agent
```

如果使用了安装脚本，重新运行脚本并选择 **Uninstall Pi**：

```bash
curl -fsSL https://pi.dev/install.sh | sh
```

如果通过 Nix 安装，运行：

```bash
nix profile remove pi
```

以上操作都会保留 `~/.pi/agent/` 中的配置、凭据、会话和已安装的 Pi 包。

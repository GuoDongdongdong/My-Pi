# Pi

Pi 是在终端中运行的可扩展 AI 智能体。给它一个目标和一个工作目录，它就可以查看文件、执行命令、编辑内容，并完成需要多个步骤的任务。

你可以用 Pi 编写软件、整理研究笔记、撰写文稿、处理数据文件或做个人项目。可以直接使用 Pi，也可以通过提示词让它适应你的工作流程，或者使用 SDK 构建由 Pi 驱动的应用。

## 开始使用 Pi

初次使用？按[快速入门](quickstart.md)安装 Pi、接入模型并完成第一个任务。

如果已经安装了 Pi，可以按你的需要继续阅读：

- [在终端中使用 Pi](usage.md)，添加文件、运行命令、调整正在进行的任务并导出结果。
- [选择模型和提供方](models.md)，接入订阅、API 密钥、本地模型或兼容端点。
- [继续会话或创建分支](sessions.md)，接着之前的工作，或在保留历史的同时尝试其他方案。
- [配置 Pi](configuration.md)，设置偏好、项目指令和可复用资源。
- [了解 Pi 的工作原理](how-pi-works.md)，包括工具、上下文、会话和智能体循环。

## 自定义 Pi

Pi 可以复用提示词、加载专项指令、添加可执行的集成、更换终端界面、接入模型服务，并通过 Pi 包分发这些资源。参考快速入门中的[自定义方式对照表](quickstart.md#choose-how-to-customize-pi)，选用足以满足需求的机制。

## 自动化或嵌入 Pi

- 使用[打印模式](cli.md#invocation-and-output)完成一次性任务或脚本任务。
- 使用 [JSON 事件流模式](json.md)读取单次运行产生的结构化事件。
- 使用 [RPC 模式](rpc.md)控制一个独立的 Pi 进程。
- 使用 [TypeScript SDK](sdk.md)在应用进程内运行 Pi。

## 参考手册和环境配置

可在参考手册中查询 [CLI 选项](cli.md)、[设置项](settings.md)、[模型提供方](providers.md)、[快捷键](keybindings.md)和[环境变量](environment-variables.md)。

有关特定平台与环境的帮助，请参阅[终端配置](terminal-setup.md)、[Windows](windows.md)、[tmux](tmux.md)、[Android 上的 Termux](termux.md)或[隔离运行](containerization.md)。

## 安全使用

Pi 的工具和扩展以 Pi 进程的权限运行。项目信任决定 Pi 加载哪些项目资源，工具调用仍需依靠操作系统层面的隔离。处理不可信的文件、仓库或扩展，或者让 Pi 无人值守运行前，请阅读[安全指南](security.md)。

## 中文文档目录

### 入门

- [快速入门](quickstart.md)
- [Pi 的工作原理](how-pi-works.md)

### 运行 Pi

- [在终端中使用 Pi](usage.md)
- [选择模型和提供方](models.md)
- [会话与上下文](sessions.md)
- [安全运行 Pi](security.md)
- [在隔离环境中运行 Pi](containerization.md)
- [使用 llama.cpp 运行本地模型](llama-cpp.md)
- [在 NVIDIA RTX 上运行本地模型](nvidia-rtx-llama-cpp.md)
- [终端配置](terminal-setup.md)
- [Shell 别名](shell-aliases.md)
- [在 tmux 中运行 Pi](tmux.md)
- [在 Windows 上运行 Pi](windows.md)
- [在 Android 上使用 Termux](termux.md)

### 自定义 Pi

- [配置 Pi](configuration.md)
- [提示词模板](prompt-templates.md)
- [技能](skills.md)
- [主题](themes.md)
- [Pi 包](packages.md)
- [连接 MCP 服务器](mcp.md)

### 基于 Pi 开发

- [编写扩展](extensions.md)
- [自定义模型提供方](custom-provider.md)
- [虚拟模型与路由](virtual-models.md)
- [构建终端界面组件](tui.md)
- [CLI 集成](cli-integration.md)
- [TypeScript SDK](sdk.md)

### 参考手册

- [命令行](cli.md)
- [Codemode](codemode.md)
- [斜杠命令](slash-commands.md)
- [设置项](settings.md)
- [模型配置](models-configuration.md)
- [环境变量](environment-variables.md)
- [快捷键](keybindings.md)
- [模型提供方](providers.md)
- [会话文件格式](session-format.md)
- [上下文压缩与分支摘要](compaction.md)
- [JSON 事件流](json.md)
- [RPC 协议](rpc.md)
- [RPC 命令](rpc-commands.md)
- [RPC 扩展界面](rpc-extension-ui.md)
- [消息类型](message-types.md)

# Pi

Pi 是一个可扩展的终端 AI 智能体。给它一个目标和一个工作目录，它就能查看文件、执行命令、编辑内容并完成多步骤任务。

你可以用 Pi 开发软件、整理研究笔记、写作、处理数据文件或开展个人项目。你可以直接使用 Pi，也可以通过提示词让它适应你的工作流程，或者使用 SDK 构建由 Pi 驱动的应用。

## 开始使用 Pi

第一次使用 Pi？按照[快速入门](quickstart.md)安装 Pi、连接模型并完成第一个任务。

如果已经安装 Pi，可以按目标继续阅读：

- [交互式使用 Pi](usage.md)：添加文件、运行命令、调整正在执行的任务，以及导出结果。
- [选择模型](../../packages/coding-agent/docs/models.md)：使用订阅、API 密钥、本地模型或兼容端点。
- [继续会话或创建分支](sessions.md)：接着上次的工作，或在保留历史的前提下尝试其他方法。
- [配置 Pi](configuration.md)：设置偏好、工作目录、指令和可复用资源。
- [了解 Pi 的工作原理](how-pi-works.md)：了解工具、上下文、会话和智能体循环。

## 自定义 Pi

Pi 可以复用提示词、加载专用指令、增加可执行的集成、改变终端界面、连接模型服务，并以包的形式分发这些资源。参考[快速入门中的自定义方式对照表](quickstart.md#choose-how-to-customize-pi)，选择能满足需求的最简单方式。

## 自动化或嵌入 Pi

- 使用[打印模式](../../packages/coding-agent/docs/cli.md#invocation-and-output)执行一次性任务或在脚本中调用 Pi。
- 使用 [JSON 事件流模式](../../packages/coding-agent/docs/json.md)读取单次运行产生的结构化事件。
- 使用 [RPC 模式](../../packages/coding-agent/docs/rpc.md)控制独立的 Pi 进程。
- 使用 [TypeScript SDK](../../packages/coding-agent/docs/sdk.md)在应用内运行 Pi。

## 查找参考和设置说明

可查阅 [CLI 选项](../../packages/coding-agent/docs/cli.md)、[设置](settings.md)、[模型提供商](../../packages/coding-agent/docs/providers.md)、[快捷键](keybindings.md)和[环境变量](environment-variables.md)参考。

有关特定平台的说明，请参阅[终端设置](terminal-setup.md)、[Windows](windows.md)、[tmux](tmux.md)、[Android 上的 Termux](termux.md)或[容器化](containerization.md)。

## 安全使用 Pi

Pi 的工具和扩展以 Pi 进程的权限运行。项目信任决定 Pi 加载哪些项目资源，但不会为工具调用提供沙箱。处理不受信任的文件、仓库、扩展，或运行无人值守的自动化之前，请阅读[安全](security.md)。

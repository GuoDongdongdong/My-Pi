# CLI 集成

默认情况下，运行 `pi` 会打开交互式终端界面。如果输入或输出经过管道或重定向，Pi 会改用打印模式。脚本和应用也可以显式选择打印、JSON 或 RPC 模式。

四种模式使用相同的智能体、会话、资源和工具。模式决定如何将输入交给 Pi、如何读取输出，以及进程是否继续运行以接收更多命令。

SDK 不是 CLI 模式。它把智能体直接嵌入 Node.js 或 Bun 进程。如果想使用 TypeScript 直接访问 Pi，而不是跨进程调用，请参阅 [SDK](../../packages/coding-agent/docs/sdk.md)。

## 选择模式

| 模式 | 接口 | 生命周期 | 适用场景 |
|---|---|---|---|
| 交互 | 终端界面 | 直到用户退出 | 用户直接与 Pi 交互 |
| 打印 | 在标准输出上提供最终文本 | 单次调用 | 脚本需要助手的最终回复 |
| JSON | 在标准输出上提供 JSONL 事件 | 单次调用 | 进程需要结构化的运行进度 |
| RPC | JSONL 命令、响应和事件 | 持续运行 | 进程需要双向控制 |

工作目录、模型、工具、资源和会话持久化仍由 CLI 选项独立决定，与模式无关。完整启动选项见[命令行](../../packages/coding-agent/docs/cli.md)。

## 打印到标准输出

打印模式执行给定的提示词，将助手的最终文本写入标准输出，然后退出：

```bash
pi --print "Summarize the changes in this repository"
```

只需要最终文本时，请使用打印模式，例如命令替换、管道和一次性任务。该模式不提供中间事件。

打印模式将错误写入标准错误。助手最终回复的停止原因为 `error` 或 `aborted` 时，退出状态为非零。如果回复因达到模型的输出令牌上限而截断（停止原因为 `length`），Pi 仍会将已生成的文本写入标准输出，并向标准错误写入警告，以非零状态退出。

未显式选择模式时，标准输入或标准输出不是 TTY 也会自动选择打印模式。这样可以直接使用管道，无须添加 `--print`。

## 流式输出 JSON 事件

JSON 模式先写入会话头，再以每行一个 JSON 对象的形式写入智能体事件和会话事件：

```bash
pi --mode json "Review this repository" > events.jsonl
```

这是结构化事件输出，不是单个 JSON 结果，也不限制模型回复的格式。

所有提示词都在进程启动时提供。进程流式输出本次运行的事件后退出，不接受之后发来的命令。

助手回复失败或中止，会反映在事件流中，但不会仅因此返回非零退出状态。需要判断成功或失败时，请检查事件。如果本次调用抛出异常，Pi 仍会以非零状态退出。

流式 `message_update` 记录包含增量，而不是不断增长的消息快照。先根据增量事件拼装实时输出，再用 `message_end` 中的最终消息替换它。

`agent_end` 之后可能还有自动恢复或排队的工作。`agent_settled` 表示本次运行的自动工作已完成。

标准输出专供 JSONL 使用。诊断信息和应用日志会写入标准错误。消息分帧、事件结构和重建规则见 [JSON 事件流](../../packages/coding-agent/docs/json.md)。

## 通过 RPC 控制 Pi

RPC 模式让 Pi 持续运行，另一个进程可以向它发送命令，并接收响应和事件：

```bash
pi --mode rpc --no-session
```

命令是写入标准输入的 JSON 对象。响应和事件是写入标准输出的 JSON 对象。每条记录占一行。

需要匹配请求和响应时，为命令添加 `id`。对应响应会回传相同的 ID。事件通常没有命令 ID，因为它们描述的是会话活动，不是单个请求。

`prompt` 返回成功意味着提示词已被接受、排队或处理，并不表示运行结束。如果需要确认完成，应继续读取事件，直到收到 `agent_settled`。

RPC 命令可以更改模型、检查状态、管理会话、运行 shell 命令和响应扩展界面请求。

扩展对话框采用请求—响应子协议。其他扩展界面更新属于通知，客户端可以显示或忽略。仅终端界面支持的扩展功能在非交互模式下不可用，或只提供部分功能。

集成 Node.js 或 TypeScript 时，优先使用 `@earendil-works/pi-coding-agent` 中的 `RpcClient`。它启动 Pi RPC 子进程，匹配请求和响应，提供带类型的命令方法，并将会话事件交给监听器。

[RPC 客户端示例](../../packages/coding-agent/examples/rpc-client.ts)发送一条提示词，流式接收文本和工具活动，等待 `agent_settled` 后关闭子进程。仓库的 TypeScript 检查包含这个示例。

`RpcClient.promptAndWait()` 会先安装事件监听器再发送提示词，避免响应过快引起的竞态。如果分开执行这些操作，请先订阅，再调用 `prompt()`，并且只在运行还未结束时调用 `waitForIdle()`。

客户端需要可运行的 Pi CLI 路径。仓库中的示例指向 `dist/cli.js`，因此从源码检出目录运行该示例前，需要先构建包。

如果你在构建不使用 `RpcClient` 的客户端，请先参阅 [RPC 协议](../../packages/coding-agent/docs/rpc.md)，然后使用 [RPC 命令](../../packages/coding-agent/docs/rpc-commands.md)和 [JSON 事件流](../../packages/coding-agent/docs/json.md)作为通信格式参考。

## 派生 Pi 并更改名称

在 Pi 的源码派生版本中，可以通过 `package.json` 更改 CLI 名称和配置目录：

```json
{
  "piConfig": {
    "name": "my-agent",
    "configDir": ".my-agent"
  }
}
```

更改顶层 `bin` 字段可设置可执行文件名。这些设置也会影响 CLI 标题、配置路径和由它们派生的环境变量名称。

## 示例和参考

- [RPC 客户端](../../packages/coding-agent/examples/rpc-client.ts)：带类型的 Node.js 集成
- [RPC 扩展界面](../../packages/coding-agent/examples/rpc-extension-ui.ts)：带扩展对话框的自定义终端客户端
- [命令行](../../packages/coding-agent/docs/cli.md)：启动选项和模式选择
- [JSON 事件流](../../packages/coding-agent/docs/json.md)：JSON 事件参考
- [RPC 协议](../../packages/coding-agent/docs/rpc.md)：RPC 生命周期、分帧、错误和关闭
- [RPC 命令](../../packages/coding-agent/docs/rpc-commands.md)：命令和响应参考
- [RPC 扩展界面](../../packages/coding-agent/docs/rpc-extension-ui.md)：扩展交互子协议
- [SDK 示例](../../packages/coding-agent/examples/sdk/)：进程内 TypeScript 集成

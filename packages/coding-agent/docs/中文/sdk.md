# TypeScript SDK

`@earendil-works/pi-coding-agent` 可以将 Pi 嵌入 Node.js 或 Bun 进程。从 TypeScript 直接访问命令行应用所用的智能体、会话、工具、模型和资源。

在 TypeScript 进程内集成 Pi 时使用 SDK。若想跨语言集成，或需要在单独的子进程运行 Pi，请参阅 [CLI 集成](cli-integration.md)。

```typescript
import { createAgentSession } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession();

try {
  await session.prompt("What files are in the current directory?");
  console.log(session.getLastAssistantText());
} finally {
  session.dispose();
}
```

这个示例会使用当前工作目录、发现的资源、已保存的设置和已配置的凭据。`prompt()` 返回的 Promise 在本次运行完成后兑现。

[完整的最小示例](../../examples/sdk/01-minimal.ts)还会流式输出文本事件。仓库的类型检查覆盖所有 [SDK 示例](../../examples/sdk/)。

<a id="session-management"></a>

## 会话生命周期

`createAgentSession()` 创建一个 `AgentSession`。它管理一次对话及其模型、工具、排队消息、压缩状态和扩展运行时。

通过 `session.messages`、`session.model`、`session.thinkingLevel`、`session.systemPrompt` 和 `session.getActiveToolNames()` 查看当前状态。

`session.systemPrompt` 是只读属性，返回当前实际生效的系统提示词，包含尚未发送给模型的改动。Pi 会在下次请求之前将工具变更声明给模型。

<a id="sessionmanager-api"></a>

### 会话存储

会话默认持久化。由 `SessionManager` 管理持久化或内存中的条目树，并跟踪当前活动叶节点。创建分支时会切换这个叶节点，原分支仍然保留。Pi 重建模型上下文时，由会话管理器选择活动分支并应用压缩。

最终发送给模型的上下文以 `SessionManager` 为准。要恢复外部历史，用包含这些历史条目的管理器创建会话即可。直接给 `session.agent.state.messages` 赋值不会替换持久化的上下文。

宿主应用无需保存会话文件时，使用内存管理器：

```typescript
import { createAgentSession, SessionManager } from "@earendil-works/pi-coding-agent";

const { session } = await createAgentSession({
  sessionManager: SessionManager.inMemory(),
});
```

关于创建、打开、恢复、列出和派生会话，见通过类型检查的[会话示例](../../examples/sdk/11-sessions.ts)。[会话文件格式](session-format.md)定义持久化 JSONL 的约定，[消息类型](message-types.md)定义对话记录中各类值。具体方法和签名见导出的 TypeScript 声明或 [`session-manager.ts`](../../src/core/session-manager.ts)。

`cwd` 指定工作目录，用于发现项目资源和上下文文件、归类会话，以及解析内置工具的路径。如果目标目录与 `process.cwd()` 不同，请显式传入。

`session.dispose()` 会中止当前工作，使扩展上下文失效，断开与智能体的连接，并移除事件监听器。会话用完后调用。

`AgentSessionRuntime` 提供 `newSession()`、`switchSession()`、`fork()` 和 `importFromJsonl()`。每个操作都会替换活动的 `AgentSession` 并为目标工作目录重建相应服务。

替换运行时后，已有订阅仍属于旧的 `AgentSession`，需要重新绑定。参阅[会话运行时示例](../../examples/sdk/13-session-runtime.ts)。

## 发送提示词

普通用户消息进入智能体之前，`prompt()` 会处理扩展命令并展开文件形式的提示词模板。智能体接受并开始运行后，返回的 Promise 要等运行结束才会兑现，自动重试也计入这次运行。

会话已经在流式输出时，发送提示词必须明确选择是引导当前运行还是作为后续消息。调用 `prompt()` 时如果省略这个选择，Promise 会被拒绝。

引导消息在当前助手轮次及其工具调用完成后送入。后续消息会等当前运行中的待办工作全部完成再送入。`steer()` 和 `followUp()` 直接提供这两种行为。输入进入队列就返回 `"queued"`，被扩展改写后进入队列也一样。如果输入由扩展消化，则返回 `"handled"`。

`abort()` 停止活动操作，并等待会话进入空闲状态。`waitForIdle()` 只等待空闲，当前操作会继续。

## 订阅事件

宿主应用需要流式输出时，应先订阅再发送提示词：

```typescript
const unsubscribe = session.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
});

try {
  await session.prompt("Explain this repository");
} finally {
  unsubscribe();
}
```

会话事件会报告消息更新、工具执行、队列、压缩、重试和运行生命周期的变化。

`message_end` 包含最终确定的完整消息。`agent_end` 表示一次底层智能体运行结束，此后仍可能发生自动恢复或执行排队的工作。

若宿主应用需要知道 Pi 何时结束本次自动处理，请使用 `agent_settled`。

## 配置会话

没有覆盖项时，工厂函数会创建 `ModelRuntime`、文件支持的 `SettingsManager`、持久化的 `SessionManager`、`DefaultResourceLoader`，以及配置中的默认工具。

可以显式指定以下配置：

- `modelRuntime`、`model`、`thinkingLevel` 和 `scopedModels` 控制模型的访问和选择。
- `settingsManager` 提供合并后的设置或内存配置。
- `sessionManager` 提供持久化或内存中的对话历史。
- `resourceLoader` 提供扩展、技能、提示词模板、主题和上下文文件。
- `tools`、`noTools`、`excludeTools` 和 `customTools` 控制启用的工具集合。

如果想使用标准资源发现机制，并覆盖其中一部分，使用 `DefaultResourceLoader`。如果宿主应用完全负责资源的存储和发现，则提供自定义 `ResourceLoader`。

<a id="inlineextension"></a>

可以通过 `DefaultResourceLoader` 提供内联扩展工厂。只有当诊断和启动输出需要稳定名称时，才为它指定 `InlineExtension` 名称。带名称且设置了 `replaceable: true` 的内联扩展，如果发现另一个扩展在加载时注册了同名的工具、命令或标志，就会被跳过，以免两个扩展同时加载并产生冲突。CLI 内置的 Codemode、工具搜索和 MCP 扩展都可被替换。将带名称的条目标记为 `builtin: true` 后，它会提供 `builtin:<name>` 扩展的代码，并按已配置的扩展文件加载。它默认会加载，也会出现在 `pi config` 中。可在 `extensions` 设置中用 `-builtin:<name>` 禁用，或用 `noExtensions` 禁用扩展。可以用 `additionalExtensionPaths: ["builtin:<name>"]` 显式加载。这类扩展在确定项目信任之后加载，因此无法处理 `project_trust`。CLI 的内置扩展采用这种机制。

<a id="codemode-mcp"></a>

CLI 会将 `codemode`、`tool_search` 和 MCP 加载为内置扩展。SDK 会话需要把 `createCodemodeExtension()`、`createToolSearchExtension()` 和 `createMcpExtension()` 添加到 `DefaultResourceLoader` 的 `extensionFactories`。`codemode` 和 `tool_search` 注册后默认处于停用状态。可用 `defaultTools` 设置启用它们（`["+codemode", "+tool_search"]` 会保留其他默认工具），也可让 MCP 扩展按服务器的暴露方式启用它们：服务器设为 `codemode` 时启用 `codemode`，设为 `deferred` 时启用 `tool_search`。MCP 扩展会在 `session_start` 时连接服务器，因此要调用 `session.bindExtensions()`。见 [Codemode 和 MCP](../../examples/sdk/14-codemode-mcp.ts)。

另外可读[模型](../../examples/sdk/02-custom-model.ts)、[工具](../../examples/sdk/05-tools.ts)、[扩展](../../examples/sdk/06-extensions.ts)和[完整控制](../../examples/sdk/12-full-control.ts)的专题示例。

## 示例

| 示例 | 用途 |
|---|---|
| [最小示例](../../examples/sdk/01-minimal.ts) | 创建会话、发送提示词、观察输出并释放会话 |
| [自定义模型](../../examples/sdk/02-custom-model.ts) | 选择模型和推理级别 |
| [系统提示词](../../examples/sdk/03-custom-prompt.ts) | 替换系统提示词或追加指令 |
| [技能](../../examples/sdk/04-skills.ts) | 发现、过滤和添加技能 |
| [工具](../../examples/sdk/05-tools.ts) | 选择内置工具及其工作目录 |
| [扩展](../../examples/sdk/06-extensions.ts) | 加载文件扩展和内联扩展 |
| [上下文文件](../../examples/sdk/07-context-files.ts) | 添加或替换项目指令 |
| [提示词模板](../../examples/sdk/08-prompt-templates.ts) | 添加文件形式的提示词模板 |
| [凭据](../../examples/sdk/09-api-keys-and-oauth.ts) | 配置凭据和模型的存储 |
| [设置](../../examples/sdk/10-settings.ts) | 提供文件支持或内存中的设置 |
| [会话](../../examples/sdk/11-sessions.ts) | 控制会话持久化和恢复 |
| [完整控制](../../examples/sdk/12-full-control.ts) | 替换默认的资源发现与状态管理服务 |
| [会话运行时](../../examples/sdk/13-session-runtime.ts) | 安全替换活动会话 |
| [Codemode 和 MCP](../../examples/sdk/14-codemode-mcp.ts) | 添加 `codemode`、`tool_search` 和 MCP 扩展 |

<a id="exports"></a>

## 相关资料

- [选择模型](models.md)介绍模型选择和兼容端点，[提供方](providers.md)介绍凭据和特定提供方的配置方式。
- [配置](configuration.md)介绍常规资源发现和设置，[设置项](settings.md)列出全部设置。
- [会话与上下文](sessions.md)介绍会话行为，[会话文件格式](session-format.md)定义持久化条目，[消息类型](message-types.md)定义共用的对话记录值。
- [扩展](extensions.md)、[技能](skills.md)和[提示词模板](prompt-templates.md)介绍由 `ResourceLoader` 提供的资源。
- [CLI 集成](cli-integration.md)介绍进程内 SDK 集成以外的打印、JSON 和 RPC 模式。

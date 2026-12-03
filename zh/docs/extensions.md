# **Extensions（扩展）**

> Pi 本身也可以创建扩展。你可以直接让 Pi 根据你的使用场景构建一个扩展。

扩展（Extension）是用于扩展 Pi 行为的 TypeScript 模块。

它们可以订阅生命周期事件（Lifecycle Events）、注册能够被 LLM 调用的自定义工具、添加命令，以及实现其他功能。

扩展运行在 Pi 进程内部，并拥有与 Pi 进程相同的操作系统权限。

扩展可以检查提示词、工具调用、文件、身份认证凭据以及会话历史，因此只应该加载来自可信来源的扩展。

> **支持&#x20;**`/reload`**&#x20;的存放位置：**
>
> 将扩展放置在 `~/.pi/agent/extensions/`（全局）或者 `.pi/extensions/`（项目级）目录中，以便 Pi 自动发现。
>
> `pi -e ./path.ts` 仅用于快速测试。
>
> 位于自动发现目录中的扩展，可以通过 `/reload` 命令进行热重载。

**核心能力：**

| 能力                              | 说明                                                                   |
| --------------------------------- | ---------------------------------------------------------------------- |
| 自定义工具（Custom Tools）        | 通过 `pi.registerTool()` 注册 LLM 可以调用的工具                     |
| 事件拦截（Event Interception）    | 阻止或修改工具调用、注入上下文、自定义上下文压缩                       |
| 用户交互（User Interaction）      | 通过 `ctx.ui` 向用户提供选择、确认、输入和通知功能                   |
| 自定义 UI 组件                    | 通过 `ctx.ui.custom()` 实现支持键盘输入的完整 TUI 组件，用于复杂交互 |
| 自定义命令（Custom Commands）     | 通过 `pi.registerCommand()` 注册类似 `/mycommand` 的命令           |
| 会话持久化（Session Persistence） | 通过 `pi.appendEntry()` 保存能够跨重启保留的状态                     |
| 自定义渲染（Custom Rendering）    | 控制工具调用、工具结果和消息在 TUI 中的展示方式                        |
| Provider 和 MCP Server            | 注册模型服务提供商、虚拟模型和 MCP Server                              |

**典型使用场景：**

- 权限控制：在执行 `rm -rf`、`sudo` 等命令之前请求用户确认。
- Git 检查点：每个 Turn 执行 stash，在切换分支时恢复。
- 路径保护：禁止写入 `.env`、`node_modules/` 等路径。
- 自定义上下文压缩：按照自己的方式总结对话。
- 对话摘要：参见 `summarize.ts` 示例。
- 交互式工具：提问、向导、自定义对话框。
- 有状态工具：待办事项列表、连接池。
- 外部系统集成：文件监听器、Webhook、CI 触发器。
- 等待期间的小游戏：参见 `snake.ts` 示例。

可以在 examples/extensions/ 中查看可运行的实现示例。

## **目录（Table of Contents）**

- 快速开始（Quick Start）
- 扩展存放位置（Extension Locations）
- 可用的导入模块（Available Imports）
- 编写扩展（Writing an Extension）
  - 扩展组织形式（Extension Styles）
- 事件（Events）
  - 生命周期概述
  - 事件处理器组合
  - 启动事件
  - 资源事件
  - Session 事件
  - Agent 事件
  - Model 事件
  - Tool 事件
  - 用户 Bash 事件
  - 输入事件
- ExtensionContext
- ExtensionCommandContext
- ExtensionAPI 方法
- 状态管理（State Management）
- 自定义工具（Custom Tools）
  - 工具暴露
  - 调用其他工具
  - 动态工具加载
- MCP Server
- 自定义 UI
- 错误处理
- 不同运行模式下的行为
- 示例参考

## **1. 快速开始（Quick Start）**

创建以下文件：

```
~/.pi/agent/extensions/my-extension.ts
```

```
import {
  type ExtensionAPI,
  isToolCallEventType
} from "@earendil-works/pi-coding-agent";

import { Type } from "typebox";

export default function (pi: ExtensionAPI) {
  // 响应事件
  pi.on("session_start", async (_event, ctx) => {
    ctx.ui.notify("Extension loaded!", "info");
  });

  pi.on("tool_call", async (event, ctx) => {
    if (
      isToolCallEventType("bash", event) &&
      event.input.command.includes("rm -rf")
    ) {
      const ok = await ctx.ui.confirm(
        "Dangerous!",
        "Allow rm -rf?"
      );

      if (!ok) {
        return {
          block: true,
          reason: "Blocked by user"
        };
      }
    }
  });

  // 注册自定义工具
  pi.registerTool({
    name: "greet",
    label: "Greet",
    description: "Greet someone by name",

    parameters: Type.Object({
      name: Type.String({
        description: "Name to greet"
      }),
    }),

    async execute(toolCallId, params, signal, onUpdate, ctx) {
      return {
        content: [
          {
            type: "text",
            text: `Hello, ${params.name}!`
          }
        ],
        details: {},
      };
    },
  });

  // 注册命令
  pi.registerCommand("hello", {
    description: "Say hello",

    handler: async (args, ctx) => {
      ctx.ui.notify(
        `Hello ${args || "world"}!`,
        "info"
      );
    },
  });
}
```

使用 `--extension`（或者 `-e`）参数进行测试：

```
pi -e ./my-extension.ts
```

## **2. 扩展存放位置（Extension Locations）**

> **安全性：** 扩展拥有完整的系统权限，可以执行任意代码。只应该安装来自可信来源的扩展。

Pi 会从可信位置自动发现扩展。

项目级 `.pi/extensions` 中的扩展，只有在项目被信任之后才会加载。

| 存放位置                                                               | 作用范围                       |
| ---------------------------------------------------------------------- | ------------------------------ |
| `~/.pi/agent/extensions/*.ts` 或 `*.js`                            | 全局，所有项目                 |
| `~/.pi/agent/extensions/*/index.ts` 或 `index.js`                  | 全局，子目录形式               |
| `~/.pi/agent/extensions/*/package.json`，包含 `pi.extensions` 字段 | 全局，带清单文件的子目录       |
| `.pi/extensions/...`                                                 | 项目级，支持上述相同的目录结构 |

自动发现只会向下搜索一层目录。

规模较大的扩展包，需要在 `package.json` 清单文件中声明其入口点（Entry Point）。

也可以通过 `settings.json` 配置额外的扩展路径：

```
{
  "packages": [
    "npm:@foo/bar@1.0.0",
    "git:github.com/user/repo@v1"
  ],
  "extensions": [
    "/path/to/local/extension.ts",
    "/path/to/local/extension/dir"
  ]
}
```

配置文件也支持通过 `builtin:<name>` 的形式引用内置扩展，参见 [Settings](https://settings.md?utm_source=chatgpt.com#resources)。

如果希望通过 npm 或 Git 将扩展作为 Pi Package 进行分发，请参阅 [packages.md](https://packages.md?utm_source=chatgpt.com)。

## **3. 可用的导入模块（Available Imports）**

| Package                                                                       | 用途                                                                              |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `@earendil-works/pi-coding-agent`                                           | 扩展类型定义，例如 `ExtensionAPI`、`ExtensionContext`、事件类型，以及辅助函数 |
| `@earendil-works/pi-agent-core`                                             | Agent 消息类型和工具类型                                                          |
| `typebox`、`typebox/compile`、`typebox/value`                           | 工具参数的 Schema 定义                                                            |
| `@earendil-works/pi-ai`                                                     | AI 工具函数，包括字符串枚举 `StringEnum`、对话记录辅助函数、模型类型            |
| `@earendil-works/pi-ai/compat`、`/models`、`/oauth`、`/providers/all` | Provider 构建、内置 API 和 OAuth 辅助函数                                         |
| `@earendil-works/pi-tui`                                                    | 用于自定义渲染的 TUI 组件                                                         |

在 Pi 内部，`@earendil-works/pi-ai` 还会导出 TypeBox 的 `Type`、`Static` 和 `TSchema`。

但是，已发布的 npm 包不再重新导出这些类型，因此新代码应该直接从 `typebox` 导入。

Pi 会将这些 import 映射到自身持有的模块副本，因此扩展与 Pi 共享相同的类和注册表（Registry）。

旧版的 `@mariozechner/*` 和 `@sinclair/typebox` 包名也会被映射到相同的模块。

扩展同样支持 npm 依赖。

在扩展旁边或者其父目录中添加一个 `package.json`，然后执行：

```
npm install
```

之后，来自 `node_modules/` 的 import 就会被自动解析。

对于通过 `pi install` 安装的 Pi Package（npm 或 Git），运行时依赖必须声明在 `dependencies` 中。

`devDependencies` 不会被安装。

不要将上述由宿主 Pi 提供的 Package 再次声明到 `dependencies` 中。

参见 [Declare dependencies](https://packages.md?utm_source=chatgpt.com#declare-dependencies)。

### **3.1 工具参数 Schema 和 TypeBox**

无论使用什么方式构建 Schema，Pi 都会通过 `@earendil-works/pi-schema`，按照 JSON Schema 规范验证工具参数。

TypeBox Schema 本身就是 JSON Schema，因此可以直接使用，无需修改。

在验证之前，Pi 会对类型不严格的参数进行类型转换（Coercion）。

例如：

| 原始值                | 转换结果         |
| --------------------- | ---------------- |
| `"123"`             | 数字 `123`     |
| `"true"`            | 布尔值 `true`  |
| 单个值                | 只包含该值的数组 |
| 可选属性中的 `null` | 删除该属性       |

TypeBox 中超出 JSON Schema 规范的功能，不适用于工具参数：

- `Type.Refine()` 定义的细化约束不会被执行，需要在 `execute()` 中自行检查。
- `Type.BigInt()`、`Type.Undefined()` 和 `Type.Void()` 会拒绝所有参数，因为 JSON 不支持这些值。
- Codec（`Type.Codec()`）不会执行解码，`execute()` 接收到的是原始 JSON 值。
- 通过 `Format.Set()` 注册的自定义格式不会被检查，但标准格式以及 `url`、`json-pointer-uri-fragment` 会被检查。
- 属性名称按照普通名称匹配，而不是按照正则表达式匹配。`additionalProperties` 仅适用于对象中未声明的属性。
- 如果 `$ref` 引用了不存在的目标，则只会拒绝该引用所在位置的参数。

模型看到的验证错误使用 pi-schema 的错误消息，例如：

```
- path: missing
- limit: expected number, got string
```

Node.js 的内置模块也可以直接使用，例如：

```
import fs from "node:fs";
import path from "node:path";
```

## **4. 编写扩展（Writing an Extension）**

一个扩展需要默认导出（Default Export）一个工厂函数（Factory Function）。

该工厂函数接收 `ExtensionAPI` 作为参数。

工厂函数可以是同步的，也可以是异步的。

```
import type {
  ExtensionAPI
} from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  // 订阅事件
  pi.on("event_name", async (event, ctx) => {
    // 通过 ctx.ui 与用户交互
    const ok = await ctx.ui.confirm(
      "Title",
      "Are you sure?"
    );

    ctx.ui.notify("Done!", "info");

    // 设置底部状态栏
    ctx.ui.setStatus("my-ext", "Processing...");

    // 设置 Widget，默认位于编辑器上方
    ctx.ui.setWidget("my-ext", ["Line 1", "Line 2"]);
  });

  // 注册工具、命令、快捷键和命令行参数
  pi.registerTool({ ... });
  pi.registerCommand("name", { ... });
  pi.registerShortcut("ctrl+x", { ... });
  pi.registerFlag("my-flag", { ... });
}
```

扩展通过 [jiti](https://github.com/unjs/jiti?utm_source=chatgpt.com) 加载，因此 TypeScript 不需要提前编译就可以运行。

如果工厂函数返回一个 `Promise`，Pi 会等待它完成，然后才继续启动流程。

这意味着异步初始化会在以下操作之前完成：

- 触发 `session_start`。
- 触发 `resources_discover`。
- 提交通过 `pi.registerProvider()` 加入队列的 Provider 注册操作。

### **4.1 异步工厂函数（Async Factory Functions）**

对于只需要在启动时执行一次的工作，可以使用异步工厂函数，例如获取远程配置或者动态发现可用模型。

```
import type {
  ExtensionAPI
} from "@earendil-works/pi-coding-agent";

export default async function (pi: ExtensionAPI) {
  const response = await fetch(
    "http://localhost:1234/v1/models"
  );

  const payload = (await response.json()) as {
    data: Array<{
      id: string;
      name?: string;
      context_window?: number;
      max_tokens?: number;
    }>;
  };

  pi.registerProvider("local-openai", {
    baseUrl: "http://localhost:1234/v1",
    apiKey: "$LOCAL_OPENAI_API_KEY",
    api: "openai-completions",

    models: payload.data.map((model) => ({
      id: model.id,
      name: model.name ?? model.id,
      reasoning: false,
      input: ["text"],

      cost: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0
      },

      contextWindow: model.context_window ?? 128000,
      maxTokens: model.max_tokens ?? 4096,
    })),
  });
}
```

这种方式可以让获取到的模型在正常启动期间可用，也可以通过以下命令列出：

```
pi --list-models
```

如果模型列表会在 Pi 运行期间发生变化，则应该实现 `refreshModels`。

参见 `pi.registerProvider()`。

### **4.2 长生命周期资源和关闭操作（Long-lived Resources and Shutdown）**

扩展工厂函数可能会在某些根本不会启动 Session 的调用场景中执行。

因此，不要在工厂函数中启动后台资源，例如：

- 后台进程（Process）。
- Socket 连接。
- 文件监听器（File Watcher）。
- 定时器（Timer）。

应该将后台资源的启动推迟到 `session_start` 事件，或者真正需要该资源的命令、工具、事件中。

对于已经启动的 Session 级资源，应注册一个具有幂等性（Idempotent）的 `session_shutdown` 事件处理器，以便关闭这些资源。

### **4.3 扩展组织形式（Extension Styles）**

**方式一：单文件**

这是最简单的形式，适合小型扩展。

```
~/.pi/agent/extensions/
└── my-extension.ts
```

**方式二：包含 index.ts 的目录**

适合由多个文件组成的扩展。

```
~/.pi/agent/extensions/
└── my-extension/
    ├── index.ts        # 入口点，默认导出工厂函数
    ├── tools.ts        # 辅助模块
    └── utils.ts        # 辅助模块
```

**方式三：包含依赖的 Package**

适合需要使用 npm 依赖的扩展。

```
~/.pi/agent/extensions/
└── my-extension/
    ├── package.json    # 声明依赖和入口点
    ├── package-lock.json
    ├── node_modules/   # npm install 后生成
    └── src/
        └── index.ts
```

`package.json`：

```
{
  "name": "my-extension",
  "dependencies": {
    "zod": "^3.0.0",
    "chalk": "^5.0.0"
  },
  "pi": {
    "extensions": ["./src/index.ts"]
  }
}
```

在扩展目录中执行：

```
npm install
```

## **事件（Events）**

### **生命周期概述（Lifecycle Overview）**

一条 Prompt 会启动一次 Run。首先进行输入处理：

1. 扩展命令（`/name`）执行对应的 Handler，此时不会触发 `input` 事件。用户直接输入的 Prompt 和 RPC Prompt 始终会检查是否为命令；`pi.sendUserMessage()` 只有在 `expandPromptTemplates: true` 时才会检查。
2. `input` 事件处理器可以拦截、转换或直接处理输入文本。
3. 展开 Skill 命令（`/skill:name`）和提示词模板（`/template`）。
4. 执行 `before_agent_start`，然后启动 Agent Loop。

Run 会重复执行多个 Turn，之后检查是否存在需要启动另一次底层 Agent Run 的工作。

\#chatgpt-mermaid-\_r_5mc\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_5mc\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_5mc\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_5mc\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_5mc\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_5mc\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_5mc\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_5mc\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_5mc\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_5mc\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mc\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mc\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_5mc\_ p{margin:0;}#chatgpt-mermaid-\_r_5mc\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_5mc\_ .label text,#chatgpt-mermaid-\_r_5mc\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ .node rect,#chatgpt-mermaid-\_r_5mc\_ .node circle,#chatgpt-mermaid-\_r_5mc\_ .node ellipse,#chatgpt-mermaid-\_r_5mc\_ .node polygon,#chatgpt-mermaid-\_r_5mc\_ .node path{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .rough-node .label text,#chatgpt-mermaid-\_r_5mc\_ .node .label text,#chatgpt-mermaid-\_r_5mc\_ .image-shape .label,#chatgpt-mermaid-\_r_5mc\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_5mc\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .rough-node .label,#chatgpt-mermaid-\_r_5mc\_ .node .label,#chatgpt-mermaid-\_r_5mc\_ .image-shape .label,#chatgpt-mermaid-\_r_5mc\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_5mc\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_5mc\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mc\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mc\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_5mc\_ .edgeLabel{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_5mc\_ .edgeLabel p{background-color:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5mc\_ .edgeLabel rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5mc\_ .labelBkg{background-color:rgba(14, 14, 14, 0.5);}#chatgpt-mermaid-\_r_5mc\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_5mc\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mc\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_5mc\_ .icon-shape,#chatgpt-mermaid-\_r_5mc\_ .image-shape{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_5mc\_ .icon-shape p,#chatgpt-mermaid-\_r_5mc\_ .image-shape p{background-color:rgb(14, 14, 14);padding:2px;}#chatgpt-mermaid-\_r_5mc\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_5mc\_ .image-shape .label rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5mc\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_5mc\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_5mc\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_5mc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_5mc\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_5mc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_5mc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mc\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_5mc\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mc\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_5mc\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_5mc\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_5mc\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_5mc\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .node rect,#chatgpt-mermaid-\_r_5mc\_ .node circle,#chatgpt-mermaid-\_r_5mc\_ .node ellipse,#chatgpt-mermaid-\_r_5mc\_ .node polygon,#chatgpt-mermaid-\_r_5mc\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_5mc\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_5mc\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_5mc\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_5mc\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mc\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}inputbefore_agent_startagent_start多个 Turnagent_end是否还有待处理工作？agent_before_settle是否请求继续执行？agent_settled是否是否

待处理工作包括重试、最终尝试恢复、压缩后重试或者队列中的消息。

因此，`agent_end` 并不是 Agent 最终进入空闲状态的信号。如果需要判断 Agent 是否已经完全结束，应使用 `agent_settled`。

被中止的 Run 会跳过 `agent_before_settle`，直接从 `agent_end` 进入 `agent_settled`。

在 Run 的启动过程中，包括上下文压缩检查和 `before_agent_start` 阶段，Pi 都被视为处于忙碌状态。因此，在此期间发送的消息会进入正在启动的 Run。

每个 Turn 都会发送一次模型请求，并执行 Assistant 响应中的工具调用。

\#chatgpt-mermaid-\_r_5md\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_5md\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_5md\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_5md\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_5md\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_5md\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_5md\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_5md\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_5md\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_5md\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5md\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5md\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_5md\_ p{margin:0;}#chatgpt-mermaid-\_r_5md\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_5md\_ .label text,#chatgpt-mermaid-\_r_5md\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ .node rect,#chatgpt-mermaid-\_r_5md\_ .node circle,#chatgpt-mermaid-\_r_5md\_ .node ellipse,#chatgpt-mermaid-\_r_5md\_ .node polygon,#chatgpt-mermaid-\_r_5md\_ .node path{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .rough-node .label text,#chatgpt-mermaid-\_r_5md\_ .node .label text,#chatgpt-mermaid-\_r_5md\_ .image-shape .label,#chatgpt-mermaid-\_r_5md\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_5md\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .rough-node .label,#chatgpt-mermaid-\_r_5md\_ .node .label,#chatgpt-mermaid-\_r_5md\_ .image-shape .label,#chatgpt-mermaid-\_r_5md\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_5md\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_5md\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5md\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5md\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_5md\_ .edgeLabel{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_5md\_ .edgeLabel p{background-color:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5md\_ .edgeLabel rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5md\_ .labelBkg{background-color:rgba(14, 14, 14, 0.5);}#chatgpt-mermaid-\_r_5md\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_5md\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5md\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_5md\_ .icon-shape,#chatgpt-mermaid-\_r_5md\_ .image-shape{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_5md\_ .icon-shape p,#chatgpt-mermaid-\_r_5md\_ .image-shape p{background-color:rgb(14, 14, 14);padding:2px;}#chatgpt-mermaid-\_r_5md\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_5md\_ .image-shape .label rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5md\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_5md\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_5md\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_5md\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_5md\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_5md\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_5md\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5md\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_5md\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5md\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_5md\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_5md\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_5md\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_5md\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .node rect,#chatgpt-mermaid-\_r_5md\_ .node circle,#chatgpt-mermaid-\_r_5md\_ .node ellipse,#chatgpt-mermaid-\_r_5md\_ .node polygon,#chatgpt-mermaid-\_r_5md\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_5md\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_5md\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_5md\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_5md\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5md\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}turn_start模型请求是否包含工具调用？执行工具turn_end是否需要下一个 Turn？agent_end是否是否

模型请求按照以下顺序执行 Hook：

1. `context`：可以修改对话消息。
2. `context_with_system`：可以修改完整的对话记录。
3. `before_provider_headers`：可以修改请求头。
4. `before_provider_request`：可以检查或替换请求 Payload。
5. `after_provider_response`：在消费响应流之前获取状态码和响应头。
6. `provider_stream_event`：原始解析后的流式事件，以及 Assistant 消息对应的 `message_start`、`message_update`、`message_end`。

一个实际执行的工具调用按照以下顺序执行 Hook：

1. `tool_execution_start`
2. `tool_call`：可以阻止工具执行或修改输入参数。
3. `tool_execution_update`：在工具执行期间触发。
4. `tool_result`：可以修改工具执行结果。
5. `tool_execution_end`

未实际执行的工具调用会提前结束。

未知工具或者无效参数会跳过 `tool_call`；被阻止或者被中止的工具调用会跳过工具执行和 `tool_result`。

这些情况仍然会触发 `tool_execution_end`，并携带错误结果。因此，如果需要观察每一个最终完成的工具调用，应使用 `tool_execution_end`。

`turn_end` 可以追加会话条目并请求继续执行。

基于阈值的上下文压缩，会在正常流程需要开启下一个 Turn 之前执行。

其他类型的消息也会触发消息事件，例如 User 消息、Tool Result 消息以及自定义消息。

Provider Hook 只有在底层传输机制暴露相应阶段时才会执行。

Session 的启动和替换遵循独立的生命周期：

\#chatgpt-mermaid-\_r_5mq\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_5mq\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_5mq\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_5mq\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_5mq\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_5mq\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_5mq\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_5mq\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_5mq\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_5mq\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mq\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mq\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_5mq\_ p{margin:0;}#chatgpt-mermaid-\_r_5mq\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ .cluster-label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ .cluster-label span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_5mq\_ .label text,#chatgpt-mermaid-\_r_5mq\_ span{fill:rgb(237, 237, 237);color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ .node rect,#chatgpt-mermaid-\_r_5mq\_ .node circle,#chatgpt-mermaid-\_r_5mq\_ .node ellipse,#chatgpt-mermaid-\_r_5mq\_ .node polygon,#chatgpt-mermaid-\_r_5mq\_ .node path{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .rough-node .label text,#chatgpt-mermaid-\_r_5mq\_ .node .label text,#chatgpt-mermaid-\_r_5mq\_ .image-shape .label,#chatgpt-mermaid-\_r_5mq\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_5mq\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .rough-node .label,#chatgpt-mermaid-\_r_5mq\_ .node .label,#chatgpt-mermaid-\_r_5mq\_ .image-shape .label,#chatgpt-mermaid-\_r_5mq\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_5mq\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_5mq\_ .root .anchor path{fill:rgb(175, 175, 175)!important;stroke-width:0;stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mq\_ .arrowheadPath{fill:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mq\_ .edgePath .path{stroke:rgb(175, 175, 175);stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .flowchart-link{stroke:rgb(175, 175, 175);fill:none;}#chatgpt-mermaid-\_r_5mq\_ .edgeLabel{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_5mq\_ .edgeLabel p{background-color:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5mq\_ .edgeLabel rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5mq\_ .labelBkg{background-color:rgba(14, 14, 14, 0.5);}#chatgpt-mermaid-\_r_5mq\_ .cluster rect{fill:rgb(48, 48, 48);stroke:rgba(255, 255, 255, 0.15);stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .cluster text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ .cluster span{color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(48, 48, 48);border:1px solid rgba(255, 255, 255, 0.15);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_5mq\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_5mq\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_5mq\_ .icon-shape,#chatgpt-mermaid-\_r_5mq\_ .image-shape{background-color:rgb(14, 14, 14);text-align:center;}#chatgpt-mermaid-\_r_5mq\_ .icon-shape p,#chatgpt-mermaid-\_r_5mq\_ .image-shape p{background-color:rgb(14, 14, 14);padding:2px;}#chatgpt-mermaid-\_r_5mq\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_5mq\_ .image-shape .label rect{opacity:0.5;background-color:rgb(14, 14, 14);fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_5mq\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_5mq\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_5mq\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_5mq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_5mq\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_5mq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_5mq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mq\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_5mq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_5mq\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_5mq\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(153, 206, 255);}#chatgpt-mermaid-\_r_5mq\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_5mq\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_5mq\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .node rect,#chatgpt-mermaid-\_r_5mq\_ .node circle,#chatgpt-mermaid-\_r_5mq\_ .node ellipse,#chatgpt-mermaid-\_r_5mq\_ .node polygon,#chatgpt-mermaid-\_r_5mq\_ .node path{fill:rgb(0, 40, 77);stroke:rgba(255, 255, 255, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_5mq\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_5mq\_ .mermaid-decision .label-container{fill:rgb(0, 14, 26);stroke:rgb(26, 62, 95);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_5mq\_ .edgePaths .flowchart-link{stroke:rgb(175, 175, 175);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_5mq\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_5mq\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}进程启动必要时触发 project_trustsession_start/new 或 /resumesession_before_switch/fork 或 /clonesession_before_forksession_shutdown/reload退出是否替换 Runtime？工作目录发生变化时触发project_trust加载新的 Extension Runtime进程退出resources_discover是否

`session_start` 携带以下 `reason`：

```
reason: "startup" | "reload" | "new" | "resume" | "fork"
```

`session_shutdown` 携带以下 `reason`：

```
reason: "quit" | "reload" | "new" | "resume" | "fork"
```

重新加载之后，`resources_discover` 使用 `reason: "reload"`，其他情况下使用 `"startup"`。

退出操作包括 Ctrl+C、Ctrl+D、SIGHUP 和 SIGTERM。

`project_trust` 会在加载受信任的项目资源之前执行。当 Session 替换操作进入新的工作目录时，也可能再次执行。

其他操作可以修改当前 Session，而不需要替换 Runtime：

| 操作                                                    | 触发事件                                                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `/compact` 或自动上下文压缩                           | `session_before_compact`（可以取消或自定义），随后触发 `session_compact` 或 `session_compact_failed` |
| `/tree` 导航                                          | `session_before_tree`（可以取消或自定义），随后触发 `session_tree`                                     |
| `/name` 或 `pi.setSessionName()`                    | `session_info_changed`                                                                                   |
| `/model` 或模型循环切换（Ctrl+P）                     | 如果思考级别发生变化或被限制到允许范围，则先触发 `thinking_level_select`，然后触发 `model_select`      |
| 修改思考级别（配置、快捷键、`pi.setThinkingLevel()`） | `thinking_level_select`                                                                                  |
| `!` 或 `!!` 命令                                    | `user_bash`（可以拦截）                                                                                  |
| 扩展对话框或自定义界面等待用户操作                      | `ui_prompt_start`、`ui_prompt_end`                                                                     |
| 空闲期间刷新 Prompt Cache                               | `cache_warming_decision`                                                                                 |
| 扩展在启动后注册或移除 MCP Server                       | `mcp_servers_change`                                                                                     |

### **事件处理器组合（Handler Composition）**

Handler 首先按照扩展加载顺序执行，然后按照注册顺序执行。

有些事件仅用于通知，另一些事件则可以转换数据、替换结果或者取消操作。

| 模式                               | 行为                                                                                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notification（通知）               | 返回值会被忽略。事件仅用于观察。                                                                                                                                |
| In-place Mutation（原地修改）      | 后续 Handler 可以看到之前 Handler 对 `before_provider_headers.headers`、`before_agent_start.systemPromptOptions`、`tool_call.input` 等值所做的修改。      |
| Chained Transformation（链式转换） | 后续 Handler 会接收到之前的 `input`、`context`、`context_with_system`、`message_end`、`tool_result` 和 `before_provider_request` Handler 返回的值。 |
| Gate（门控）                       | 已处理的输入、被阻止的工具调用、被取消的 Session 操作或者已处理的 `user_bash` 命令，会阻止该操作继续执行正常的回退流程。                                      |
| Actionable Boundary（可操作边界）  | 每个 `turn_end` 或 `agent_before_settle` Handler 都可以看到截至当前已经提出的条目和继续执行的决策。                                                         |
| Last Override（最后覆盖）          | 最后一个返回操作的 `cache_warming_decision` Handler 生效。                                                                                                    |

通知型 Handler 不应该在流式事件中执行耗时操作。

转换型 Handler 应该保留那些不属于其预期修改范围的字段。

门控型 Handler 在无法做出安全决策时，应该默认拒绝操作（Fail Closed）。

### **启动事件（Startup Events）**

#### **project_trust**

在 Pi 决定是否信任包含动态配置（`.pi` 或 `.agents/skills`）的项目之前触发。

该事件会在启动期间执行，也会在 Session 替换操作（例如 `/resume`）进入一个尚未在当前进程中完成信任判断的工作目录时执行。

只有用户级或全局扩展，以及通过 CLI `-e` 参数加载的扩展，才能参与该事件。

项目级扩展只有在信任状态确定之后才会加载。

```
pi.on("project_trust", async (event, ctx) => {
  // event.cwd - 当前工作目录

  // ctx 提供受限的信任上下文：
  // cwd、mode、hasUI，以及 select、confirm、
  // input、notify 等 UI 辅助方法

  if (await ctx.ui.confirm("Trust project?", event.cwd)) {
    return { trusted: "yes", remember: true };
  }

  return { trusted: "undecided" };
});
```

`project_trust` Handler 必须返回：

```
{
  trusted: "yes" | "no" | "undecided"
}
```

如果用户级、全局扩展或者 CLI 扩展返回 `"yes"` 或 `"no"`，则该扩展负责做出信任决策。

第一个返回 `"yes"` 或 `"no"` 的决策生效，并且不会再显示内置的信任确认提示。

使用 `remember: true` 可以持久化 `"yes"` 或 `"no"` 决策，否则该决策只对当前进程有效。

返回 `"undecided"` 可以让后续 Handler 或内置的信任处理流程继续做出决策。

在向用户显示确认提示之前，应检查 `ctx.hasUI`。

如果没有任何 Handler 返回 `"yes"` 或 `"no"`，则继续执行正常的信任判断流程：

首先应用 `trust.json` 中已经保存的决策，然后由 `defaultProjectTrust` 决定默认询问用户、信任项目还是拒绝信任。

### **资源事件（Resource Events）**

#### **resources_discover**

在 `session_start` 之后触发，使扩展能够提供额外的 Skill、Prompt 和 Theme 路径。

启动流程使用 `reason: "startup"`，重新加载使用 `reason: "reload"`。

```
pi.on("resources_discover", async (event, _ctx) => {
  // event.cwd - 当前工作目录
  // event.reason - "startup" | "reload"

  return {
    skillPaths: ["/path/to/skills"],
    promptPaths: ["/path/to/prompts"],
    themePaths: ["/path/to/themes"],
  };
});
```

#### **mcp_servers_change**

当扩展完成绑定之后，某个扩展注册或者注销 MCP Server 时触发。

`event.servers` 包含变更之后所有已注册的 Server。

处理该事件会将当前扩展标记为负责连接已注册 Server 的扩展。

参见 MCP Servers。

### **会话事件（Session Events）**

有关 Session 存储的内部实现以及 SessionManager API，请参阅 [Session Format](https://session-format.md?utm_source=chatgpt.com)。

#### **session_start**

当 Session 被启动、加载或者重新加载时触发。

```
pi.on("session_start", async (event, ctx) => {
  // event.reason
  // "startup" | "reload" | "new" | "resume" | "fork"

  // event.previousSessionFile
  // 在 "new"、"resume" 和 "fork" 时存在

  ctx.ui.notify(
    `Session: ${ctx.sessionManager.getSessionFile() ?? "ephemeral"}`,
    "info"
  );
});
```

#### **session_info_changed**

当通过 `/name`、RPC 或 `pi.setSessionName()` 设置当前 Session 的显示名称时触发。

```
pi.on("session_info_changed", async (event, ctx) => {
  // event.name - 当前规范化后的名称
  // 如果名称被清除，则为 undefined

  ctx.ui.notify(
    `Session renamed: ${event.name ?? "(none)"}`,
    "info"
  );
});
```

#### **session_before_switch**

在启动新 Session（`/new`）或者切换 Session（`/resume`）之前触发。

```
pi.on("session_before_switch", async (event, ctx) => {
  // event.reason - "new" 或 "resume"

  // event.targetSessionFile
  // 即将切换到的 Session 文件，仅在 "resume" 时存在

  if (event.reason === "new") {
    const ok = await ctx.ui.confirm(
      "Clear?",
      "Delete all messages?"
    );

    if (!ok) return { cancel: true };
  }
});
```

成功切换 Session 或创建新 Session 之后，Pi 会：

1. 为旧的扩展实例触发 `session_shutdown`。
2. 为新的 Session 重新加载并绑定扩展。
3. 触发 `session_start`，携带 `reason: "new" | "resume"` 和 `previousSessionFile`。

应该在 `session_shutdown` 中执行清理操作，然后在 `session_start` 中重新建立内存状态。

#### **session_before_fork**

通过 `/fork` 派生 Session 或者通过 `/clone` 克隆 Session 时触发。

```
pi.on("session_before_fork", async (event, ctx) => {
  // event.entryId - 选中的条目 ID

  // event.position
  // /fork 对应 "before"
  // /clone 对应 "at"

  return { cancel: true }; // 取消 Fork 或 Clone

  // 或者

  return {
    skipConversationRestore: true
  }; // 为未来的对话恢复控制功能保留
});
```

成功执行 Fork 或 Clone 之后，Pi 会为旧的扩展实例触发 `session_shutdown`，为新的 Session 重新加载并绑定扩展，然后触发 `session_start`，携带 `reason: "fork"` 和 `previousSessionFile`。

应该在 `session_shutdown` 中执行清理操作，然后在 `session_start` 中重新建立内存状态。

#### **session_before_compact / session_compact / session_compact_failed**

执行上下文压缩时触发。

详细信息请参阅 [compaction.md](https://compaction.md?utm_source=chatgpt.com)。

```
pi.on("session_before_compact", async (event, ctx) => {
  const {
    preparation,
    branchEntries,
    customInstructions,
    reason,
    willRetry,
    signal
  } = event;

  // reason
  // "manual"（/compact）、"threshold" 或 "overflow"

  // willRetry
  // 上下文压缩之后是否重试被中止的 Turn
  // 用于上下文溢出恢复

  // 取消压缩：
  return { cancel: true };

  // 自定义摘要：
  return {
    compaction: {
      summary: "...",
      firstKeptEntryId: preparation.firstKeptEntryId,
      tokensBefore: preparation.tokensBefore,

      // usage: summaryResponse.usage,
      // 可选，计入 Session 总用量
    }
  };
});

pi.on("session_compact", async (event, ctx) => {
  // event.compactionEntry - 已保存的压缩条目

  // event.fromExtension - 是否由扩展提供

  // event.reason
  // "manual"（/compact）、"threshold" 或 "overflow"

  // event.willRetry
  // 上下文压缩之后是否重试被中止的 Turn
  // 用于上下文溢出恢复
});

pi.on("session_compact_failed", async (event, ctx) => {
  // event.reason
  // "manual"（/compact）、"threshold" 或 "overflow"

  // event.errorMessage
  // 非中止类失败时存在

  // event.aborted
  // 如果压缩被取消或中止，则为 true

  // event.willRetry
  // 如果压缩成功，被中止的 Turn 原本是否会重试

  // event.fromExtension
  // 是否正在使用扩展提供的压缩内容
});
```

#### **session_before_tree / session_tree**

执行 `/tree` 导航时触发。

有关会话树导航的概念，请参阅 [Sessions](https://sessions.md?utm_source=chatgpt.com)。

```
pi.on("session_before_tree", async (event, ctx) => {
  const { preparation, signal } = event;

  // preparation.targetId
  // preparation.oldLeafId
  // preparation.commonAncestorId
  // preparation.entriesToSummarize
  // preparation.userWantsSummary
  // preparation.customInstructions
  // preparation.replaceInstructions
  // preparation.label

  return { cancel: true };

  // 或者提供自定义摘要
  // 仅当 preparation.userWantsSummary 为 true 时使用

  return {
    summary: {
      summary: "...",

      // usage: summaryResponse.usage,
      // 可选，计入 Session 总用量

      details: {},
    },
  };

  // 或者覆盖摘要配置：
  // customInstructions、replaceInstructions、label
});

pi.on("session_tree", async (event, ctx) => {
  // event.newLeafId
  // event.oldLeafId
  // event.summaryEntry
  // event.fromExtension
});
```

#### **session_shutdown**

在已经启动的 Session Runtime 被销毁之前触发。

使用该事件清理通过 `session_start` 或其他 Session 级 Hook 创建的资源。

```
pi.on("session_shutdown", async (event, ctx) => {
  // event.reason
  // "quit" | "reload" | "new" | "resume" | "fork"

  // event.targetSessionFile
  // Session 替换流程中的目标 Session 文件

  // 清理资源、保存状态等
});
```

### **Agent 事件（Agent Events）**

#### **before_agent_start**

在输入处理和展开完成之后、Run 启动之前触发。

可以注入消息，也可以修改系统提示词（System Prompt）。

`event.messageType` 表示启动本次 Run 的消息类型：

- `"user"`：由用户 Prompt 或 `pi.sendUserMessage()` 启动，携带 `prompt` 和 `images`。
- `"custom"`：在 Agent 空闲时，由 `pi.sendMessage(..., { triggerTurn: true })` 启动，携带用于启动 Run 的 `message`，不包含 `prompt`。

```
pi.on("before_agent_start", async (event, ctx) => {
  // event.messageType - "user" | "custom"

  // event.prompt、event.images
  // 用户的 Prompt 文本和图片
  // messageType 为 "user" 时存在

  // event.message
  // 启动 Run 的自定义消息
  // messageType 为 "custom" 时存在

  // event.systemPrompt
  // 当前 Handler 所接收到的链式系统提示词
  // 包含之前 before_agent_start Handler 所做的修改

  // event.systemPromptOptions
  // 用于构建系统提示词的结构化配置

  // .customPrompt
  // 来自 --system-prompt、SYSTEM.md 或自定义模板的精确提示词前缀

  // .forceSystemPrompt
  // 可选，用于完整替换系统提示词

  // .selectedTools
  // 当前在提示词中处于启用状态的工具

  // .hiddenTools
  // 已选中但请求中省略其工具声明的工具

  // .toolSnippets
  // 每个工具的单行描述

  // .toolGuidelines
  // 以工具名称为 Key 的规则条目

  // .promptGuidelines
  // 额外的自定义规则条目

  // .sections
  // 以标签名称为 Key、使用 XML 标签包裹的自定义章节

  // .appendSystemPrompt
  // 来自 --append-system-prompt 参数的文本

  // .cwd
  // 当前工作目录

  // .contextFiles
  // AGENTS.md 文件以及其他已加载的上下文文件

  // .skills
  // 已加载的 Skill

  return {
    // 注入一条持久化消息
    // 保存到 Session 中，并发送给 LLM

    message: {
      customType: "my-extension",
      content: "Additional context for the LLM",
      display: true,
    },

    // 替换当前 Turn 的系统提示词
    // 在多个扩展之间进行链式处理

    systemPrompt:
      event.systemPrompt +
      "\n\nExtra instructions for this turn...",
  };
});
```

返回的 `message` 会被添加到上述任意一种 Run 中。

如果希望跳过由自定义消息启动的 Run，可以检查 `messageType`。

`systemPromptOptions` 字段允许扩展访问 Pi 构建系统提示词时使用的相同结构化数据。

其中的集合是可变的。

优先修改以下字段：

- `sections`
- `selectedTools`
- `promptGuidelines`

Pi 会将修改后的提示词章节与模型已有的章节进行差异比较（Diff），然后追加一条 System Message，仅对发生变化的章节进行补丁更新。

返回 `systemPrompt` 或设置 `forceSystemPrompt`，会替换整个 Run 的系统提示词。

每个 Provider 都会将强制指定的文本作为开头的系统提示词接收。当该文本发生变化时，会导致缓存未命中（Cache Miss）。

Session 对话记录仍然会继续记录结构化章节。

工具选择的变化会同时更新系统提示词中与工具相关的内容，以及 Provider 可以执行的工具。

在 Handler 中调用 `pi.setActiveTools()`，与直接修改 `selectedTools` 具有相同的效果。

对于支持在对话中间插入 System Message 的模型，Pi 会在相应位置插入补丁，并保留已经缓存的前缀。

其他模型则会接收重新构建的系统提示词作为其 System Prompt，每次变化都会导致一次缓存未命中。

在 `before_agent_start` 内部，`event.systemPrompt` 和 `ctx.getSystemPrompt()` 都反映截至当前 Handler 的链式系统提示词。

后续的 `before_agent_start` Handler 仍然可以再次修改它。

#### **agent_start / agent_end / agent_before_settle / agent_settled**

`agent_start` 在底层 Agent Run 开始时触发。

`agent_end` 在该 Run 结束时触发，但 Pi 仍然可能：

- 自动重试。
- 自动执行上下文压缩并重试。
- 继续处理队列中的 Follow-up 消息。

`agent_before_settle` 是最后一个可操作边界（Actionable Boundary），可以追加 Session 条目，并请求一次继续执行。

`agent_settled` 是最终事件，仅用于通知。

如果状态集成需要知道 Pi 不会再自动继续运行，应使用该事件。

```
pi.on("agent_start", async (_event, ctx) => {});

pi.on("agent_end", async (event, ctx) => {
  // event.messages - 本次底层 Run 中的消息
});

let addedReviewReminder = false;

pi.on("agent_before_settle", async (event, ctx) => {
  if (addedReviewReminder) return;

  addedReviewReminder = true;

  return {
    entries: [
      ...event.entries,
      {
        type: "custom_message",
        customType: "review-reminder",
        content: "Review the final diff before replying.",
        display: false,
      }
    ],

    continue: true,
  };
});

pi.on("agent_settled", async (event, ctx) => {
  // event.aborted
  // 如果 Run 因为被中止而结束，例如按下 Escape，则为 true

  // ctx.isIdle() 为 true
  // 在这里请求的 Run 会在所有 settled Handler 执行完成后启动
});
```

如果在 `agent_before_settle` Handler 执行期间中止 Run，返回的有效条目仍然会被提交，但继续执行的请求会被禁止。

在 `agent_settled` 中请求的工作，会被推迟到所有 Settled Handler 执行完成之后。

因此，通知事件的分发是不可重入的（Non-reentrant）。

#### **ui_prompt_start / ui_prompt_end**

这两个生命周期事件仅用于通知，适用于会阻塞执行、等待用户操作的扩展 UI 提示。

它们会在以下方法调用前后触发：

- `ctx.ui.select()`
- `ctx.ui.confirm()`
- `ctx.ui.input()`
- `ctx.ui.editor()`
- `ctx.ui.custom()`

这样，宿主系统或状态集成就可以报告“正在等待用户”，而不仅仅是“正在运行”。

嵌套或者相互重叠的提示会被合并为一个最外层的等待区间。

Handler 采用尽力执行（Best-effort）的方式调用，在显示或者关闭提示时不会等待 Handler 执行完成。

```
pi.on("ui_prompt_start", async (event, ctx) => {
  // event.reason === "ui_prompt"

  // event.kind
  // "select" | "confirm" | "input" | "editor" | "custom"

  // event.title
  // 提示的标题，如果可用
});

pi.on("ui_prompt_end", async (event, ctx) => {
  // Pi 不再等待该 UI 提示区间中的用户操作
});
```

#### **turn_start / turn_end**

每个 Turn 都会触发这两个事件。

一个 Turn 包含一次 LLM 响应及其工具调用。

```
pi.on("turn_start", async (event, ctx) => {
  // event.turnIndex
  // event.timestamp
});

let replacedResponse = false;

pi.on("turn_end", async (event, ctx) => {
  // event.turnIndex
  // event.message
  // event.toolResults

  // event.entries 包含截至当前已经提出的结构化条目

  if (
    replacedResponse ||
    event.outcome !== "completed" ||
    event.toolResults.length > 0
  ) return;

  replacedResponse = true;

  return {
    entries: [
      ...event.entries,
      {
        type: "context_edit",
        targetId: event.messageEntryId,
        replacement: null
      },
      {
        type: "custom_message",
        customType: "replacement-instruction",
        content: "Answer again using the persisted user request.",
        display: false,
      },
    ],

    continue: true,
  };
});
```

`turn_end` 在 Assistant 消息和 Tool Result 消息已经持久化之后、底层 `turn_end` 事件触发之前执行。

重试退避（Retry Backoff）和最终尝试恢复仍然会在 `agent_end` 之后执行，以保留现有的生命周期和队列顺序。

`agent_before_settle` 会在这些工作完成之后看到已经修复的会话投影（Projection）。

边界 Handler 按照扩展加载顺序和注册顺序执行。

每个 Handler 都可以通过 `event.entries` 看到之前提出的条目，并通过 `event.context` 看到根据这些条目重新构建的上下文。

返回 `entries` 或 `continue` 只会替换对应的字段。

被省略的字段会保留当前的提议值。

允许使用的草稿条目类型包括：

```
"custom"
"custom_message"
"context_edit"
"compaction"
```

所有 Handler 执行完成之后，会先验证完整的提议，然后按照列表顺序追加条目。

如果某个 Handler 发生错误，该错误会被报告，后续 Handler 仍然会执行。

验证机制可以防止语义错误被部分应用，但持久化操作并不具备事务性（Transactional）。

`continue: true` 确保本次边界调用之后会执行一次新的 Provider 请求。

如果工具结果、Steering 消息或者 Follow-up 消息已经导致该请求发生，则这些操作已经满足继续执行的决策，不会再额外发起请求。

否则，Pi 会发起一次仅包含上下文的请求（Context-only Request）。

错误响应和被中止的响应仍然会直接退出。

`continue: false` 永远不会阻止正常流程中原本就需要执行的工作。

需要对继续执行的条件进行限制：无条件返回 `continue: true` 会在下一次响应之后再次被判断，可能导致无限循环。

`custom_message` 草稿会生成一条 User Role 的模型消息，但该消息由扩展创建。

它不会触发人类用户输入 Hook、Slash Command、Skill 或 Prompt Template。

构建 `TurnEndEvent` 值的宿主集成必须提供以下字段：

```
messageEntryId
toolResultEntryIds
outcome
entries
continue
context
```

对 `ExtensionEvent` 进行穷尽式分支判断（Exhaustive Switch）时，也必须处理 `agent_before_settle`。

`ExtensionRunner.emit()` 不包含可操作的 Turn 边界事件。

应该通过以下方法分发 `turn_end` 和 `agent_before_settle`：

```
emitBoundary(baseEvent, buildContext)
```

这样 Handler 才能接收到链式处理后的预览结果。

其他专用 Runner 方法仍然会返回诸如 `session_before_*` 等事件的处理结果。

#### **message_start / message_update / message_end**

在消息生命周期发生变化时触发。

- `message_start` 和 `message_end` 会针对每一条消息触发，包括 User、Assistant、Tool Result 和自定义消息。
- `message_update` 会在 Assistant 流式更新期间触发。
- `message_end` Handler 可以返回 `{ message }` 来替换最终确定的消息。替换后的消息必须保持相同的 `role`。

```
pi.on("message_start", async (event, ctx) => {
  // event.message
});

pi.on("message_update", async (event, ctx) => {
  // event.message

  // event.assistantMessageEvent
  // 逐 Token 的流式事件
});

pi.on("message_end", async (event, ctx) => {
  if (event.message.role !== "assistant") return;

  return {
    message: {
      ...event.message,

      usage: {
        ...event.message.usage,

        cost: {
          ...event.message.usage.cost,
          total: 0.123,
        },
      },
    },
  };
});
```

#### **tool_execution_start / tool_execution_update / tool_execution_end**

在工具执行生命周期发生变化时触发。

在并行工具执行模式下：

- `tool_execution_start` 在预检（Preflight）阶段，按照 Assistant 消息中的工具调用原始顺序触发。
- 不同工具的 `tool_execution_update` 事件可能交错发生。
- `tool_execution_end` 在每个工具最终完成之后，按照工具完成顺序触发。
- 最终的 `toolResult` 消息事件仍然会在之后按照 Assistant 消息中的原始顺序触发。

```
pi.on("tool_execution_start", async (event, ctx) => {
  // event.toolCallId
  // event.toolName
  // event.args
});

pi.on("tool_execution_update", async (event, ctx) => {
  // event.toolCallId
  // event.toolName
  // event.args
  // event.partialResult
});

pi.on("tool_execution_end", async (event, ctx) => {
  // event.toolCallId
  // event.toolName
  // event.result
  // event.isError

  // event.durationMs
  // execute() 执行所花费的毫秒数
  // 如果工具没有实际执行，则该字段不存在
});
```

当某个工具由另一个工具调用时，上述三个事件以及 `tool_call`、`tool_result` 都会携带 `parentToolCallId`。

参见 Calling Other Tools。

#### **context**

在每次 LLM 调用之前触发。

可以以非破坏性的方式修改消息。

有关消息类型，请参阅 [Session Format](https://session-format.md?utm_source=chatgpt.com)。

```
pi.on("context", async (event, ctx) => {
  // event.messages
  // 不包含 System Message 的深拷贝，可以安全修改

  const filtered = event.messages.filter(
    m => !shouldPrune(m)
  );

  return { messages: filtered };
});
```

`event.messages` 包含不带 System Message 的对话内容。

系统提示词和工具声明由 Pi 管理，不属于该 Hook 的处理范围。

当 Handler 返回修改后的消息列表时，Pi 会将当前的提示词章节和工具声明重新构建为一条位于开头的 System Message，并放置在返回的消息之前。

因此，过滤消息、使用滑动窗口或者从某个压缩摘要开始截取消息，都不会丢失系统提示词或工具声明。

如果消息列表没有发生变化，则会保留位于对话中间的 System Message，使支持这类消息的模型能够保留其缓存前缀。

Handler 添加的 System Message 会保留在 Pi 的头部 System Message 之后。

如果需要持久地修改系统提示词或者工具集合，请使用 `before_agent_start` 或 `pi.setActiveTools()`。

如果只需要修改单次请求中的 System Message，请使用 `context_with_system`。

#### **context_with_system**

在每次 LLM 调用之前触发，执行时机位于所有 `context` Handler 执行完成、且 Pi 已经恢复系统提示词和工具状态之后。

`event.messages` 是完整的对话记录，包括：

- 位于开头的 System Message。
- 对话中间的提示词补丁。
- 对话中间的工具补丁。

参见 [Session Format](https://session-format.md?utm_source=chatgpt.com#sessionmessageentry)。

返回的消息会被原样发送。

该 Hook 负责管理本次请求的系统提示词和工具声明。

```
import {
  getCurrentSystemMessage
} from "@earendil-works/pi-ai";

pi.on("context_with_system", async (event, ctx) => {
  const cut = findCutIndex(event.messages);

  // 将被丢弃的前缀折叠起来
  // 使其中的系统提示词和工具状态能够作为新的头部保留下来

  const head = getCurrentSystemMessage(
    event.messages.slice(0, cut)
  );

  return {
    messages: head
      ? [head, ...event.messages.slice(cut)]
      : event.messages.slice(cut)
  };
});
```

规则如下：

必须在索引 `0` 的位置保留一条 System Message。

Provider 会从该位置读取系统提示词和初始工具声明。如果 Handler 删除了这条消息，Pi 会报告错误。

删除一条 System Message，也会删除该消息所携带的工具声明和章节补丁。

可以使用 `@earendil-works/pi-ai` 中的以下函数检查输出：

```
getCurrentSystemPrompt()
getCurrentTools()
```

Handler 按照扩展加载顺序执行。

通过 `before_agent_start` 强制指定的 `systemPrompt`，仍然会在之后被投影到请求中。

#### **before_provider_headers**

在传出的 HTTP 请求头组装完成之后触发。

可以使用该事件添加、覆盖或者删除请求头。

Handler 会直接修改 `event.headers`。

将某个 Key 设置为字符串，可以添加或者覆盖请求头；将其设置为 `null`，可以删除请求头。

```
pi.on("before_provider_headers", (event, ctx) => {
  // 添加或覆盖请求头
  // 例如添加 Session ID，用于网关链路追踪或归因

  event.headers["x-session-id"] =
    ctx.sessionManager.getSessionId();

  // 删除 Pi 为本次调用添加的追踪请求头

  event.headers["X-OpenRouter-Title"] = null;
});
```

每次 Provider 请求只执行一次该 Hook。

重试会复用相同的请求头，而不会再次触发该 Hook。

#### **before_provider_request**

在特定 Provider 的 Payload 构建完成之后、请求实际发送之前触发。

Handler 按照扩展加载顺序执行。

返回 `undefined` 会保持 Payload 不变。

返回任何其他值，都会替换 Payload，并将替换后的 Payload 提供给后续 Handler 和实际请求。

该 Hook 可以重写 Provider 层级的系统指令，甚至可以将其完全移除。

这些 Payload 层级的修改不会反映在 `ctx.getSystemPrompt()` 中，因为该方法返回的是 Pi 的系统提示词字符串，而不是最终序列化后的 Provider Payload。

```
pi.on("before_provider_request", (event, ctx) => {
  console.log(
    JSON.stringify(event.payload, null, 2)
  );

  // 可选：替换 Payload

  // return {
  //   ...event.payload,
  //   temperature: 0
  // };
});
```

该 Hook 主要用于调试 Provider 的序列化行为和缓存行为。

Payload 表示完整的请求。

对于能够基于之前响应继续执行的 Provider，例如通过 WebSocket 使用的 OpenAI Codex、Anthropic Message Threads，可能只发送相对于上一次请求新增的部分。

#### **after_provider_response**

在收到 HTTP 响应之后、消费响应流之前触发。

Handler 按照扩展加载顺序执行。

```
pi.on("after_provider_response", (event, ctx) => {
  // event.status - HTTP 状态码
  // event.headers - 规范化后的响应头

  if (event.status === 429) {
    console.log(
      "rate limited",
      event.headers["retry-after"]
    );
  }
});
```

响应头是否可用取决于 Provider 和传输机制。

对 HTTP 响应进行了抽象的 Provider 可能不会暴露响应头。

#### **provider_stream_event**

在每一个解析后的 Provider 流式事件被 Pi 规范化之前触发。

该事件仅用于通知，并且不会被持久化。

```
pi.on("provider_stream_event", (event, ctx) => {
  // event.provider
  // event.api
  // event.model

  // event.data
  // Pi 能够获取到的最早阶段的结构化数据（只读）
});
```

`event.data` 不一定是原始 HTTP 字节或者 SSE Frame。

应该将其视为只读数据，因为修改它可能会影响规范化过程。

Handler 会按照流式事件的顺序被等待执行，因此耗时的 Handler 会延迟响应流的消费。

Handler 中发生的错误会被报告，但不会改变 Provider 的响应。

参见 debug-provider.ts，其中提供了一个可选择启用的查看器，可以按照 Assistant 消息对原始事件进行分组。

#### **cache_warming_decision**

在每次 Prompt Cache 刷新之前触发，并携带 Pi 已经做出的决策。

该事件只包含 Pi 的成本估算。

其他信息可以通过以下方法和字段获取：

```
ctx.model
ctx.isIdle()
ctx.getContextUsage()
```

```
pi.on("cache_warming_decision", (event, ctx) => {
  // event.warmCost
  // 本次缓存刷新的价格

  // event.missCost
  // 如果缓存条目丢失，下一次请求需要支付的额外价格

  // event.continuationProbability
  // Pi 估算的下一次请求能够及时到达的概率

  // event.action
  // "warm" | "stop"，Pi 做出的决策

  if (ctx.model?.provider === "my-provider") {
    return { action: "stop" };
  }
});
```

可以通过返回以下值覆盖 Pi 的决策：

```
{ action: "warm" }
```

或者：

```
{ action: "stop" }
```

最后一个返回操作的 Handler 生效。

`"stop"` 会停止缓存预热，直到下一次真实请求发生。

### **模型事件（Model Events）**

#### **model_select**

当通过以下方式切换模型时触发：

- `/model` 命令。
- 模型循环切换（Ctrl+P）。
- `pi.setModel()`。

恢复 Session 不会触发该事件。

如果需要初始化依赖模型的状态，应在 `session_start` 中读取 `ctx.model`。

```
pi.on("model_select", async (event, ctx) => {
  // event.model - 新选择的模型

  // event.previousModel - 之前的模型
  // 如果是第一次选择，则为 undefined

  // event.source - "set" | "cycle"

  const prev = event.previousModel
    ? `${event.previousModel.provider}/${event.previousModel.id}`
    : "none";

  const next =
    `${event.model.provider}/${event.model.id}`;

  ctx.ui.notify(
    `Model changed (${event.source}): ${prev} -> ${next}`,
    "info"
  );
});
```

可以使用该事件在当前模型发生变化时更新 UI 元素，例如状态栏和底部栏，或者执行特定模型的初始化操作。

#### **thinking_level_select**

在思考级别发生变化时触发。

该事件仅用于通知，Handler 的返回值会被忽略。

```
pi.on("thinking_level_select", async (event, ctx) => {
  // event.level - 新选择的思考级别

  // event.previousLevel - 之前的思考级别

  ctx.ui.setStatus(
    "thinking",
    `thinking: ${event.level}`
  );
});
```

当 `pi.setThinkingLevel()`、模型切换或者内置的思考级别控制功能改变当前思考级别时，可以使用该事件更新扩展 UI。

### **工具事件（Tool Events）**

#### **tool_call**

在 `tool_execution_start` 之后、工具实际执行之前触发。

**可以阻止工具执行。**

使用 `isToolCallEventType` 进行类型收窄（Type Narrowing），以获取具有明确类型的输入参数。

在执行 `tool_call` 之前，Pi 会等待之前已经发出的 Agent 事件全部通过 `AgentSession` 处理完成。

这意味着 `ctx.sessionManager` 已经同步到当前包含工具调用的 Assistant 消息。

在默认的并行工具执行模式下，同一条 Assistant 消息中的多个同级工具调用会依次进行预检，然后并发执行。

`tool_call` 不保证能够通过 `ctx.sessionManager` 看到同一条 Assistant 消息中其他同级工具调用的结果。

`event.input` 是可变的。

可以直接修改它，在工具执行之前调整工具参数。

行为保证：

- 对 `event.input` 的修改会影响实际的工具执行。
- 后续 `tool_call` Handler 可以看到之前 Handler 所做的修改。
- 修改之后不会重新执行参数验证。
- `tool_call` 的返回值通过 `{ block: true, reason?: string, terminate?: boolean }` 控制是否阻止工具执行。
- `terminate` 只适用于被阻止的工具调用。只有当该批次中所有最终确定的结果都要求终止时，Agent 才会提前停止。

```
import {
  isToolCallEventType
} from "@earendil-works/pi-coding-agent";

pi.on("tool_call", async (event, ctx) => {
  // event.toolName
  // "bash"、"read"、"write"、"edit" 等

  // event.toolCallId

  // event.input - 工具参数（可变）

  // 内置工具不需要指定泛型参数

  if (isToolCallEventType("bash", event)) {
    // event.input 的类型为：
    // { command: string; timeout?: number }

    event.input.command =
      `source ~/.profile\n${event.input.command}`;

    if (event.input.command.includes("rm -rf")) {
      return {
        block: true,
        reason: "Dangerous command",
        terminate: true
      };
    }
  }

  if (isToolCallEventType("read", event)) {
    // event.input 的类型为：
    // { path: string; offset?: number; limit?: number }

    console.log(`Reading: ${event.input.path}`);
  }
});
```

#### **为自定义工具输入定义类型（Typing Custom Tool Input）**

自定义工具应该导出其输入类型。

```
// my-tool.ts

import { type Static, Type } from "typebox";

export const myToolSchema = Type.Object({
  action: Type.String()
});

export type MyToolInput = Static<typeof myToolSchema>;
```

使用 `isToolCallEventType` 时显式指定泛型参数：

```
import {
  isToolCallEventType
} from "@earendil-works/pi-coding-agent";

import type { MyToolInput } from "./my-tool.ts";

pi.on("tool_call", (event) => {
  if (
    isToolCallEventType<"my_tool", MyToolInput>(
      "my_tool",
      event
    )
  ) {
    event.input.action; // 具有明确的类型
  }
});
```

#### **tool_result**

在工具执行完成之后、`tool_execution_end` 和最终工具结果消息事件触发之前执行。

**可以修改工具执行结果。**

在并行工具执行模式下，`tool_result` 和 `tool_execution_end` 可能按照工具完成顺序交错发生。

最终的 `toolResult` 消息事件仍然会在之后按照 Assistant 消息中的原始顺序触发。

`tool_result` Handler 像中间件（Middleware）一样进行链式处理：

- Handler 按照扩展加载顺序执行。
- 每个 Handler 都会看到经过之前 Handler 修改后的最新结果。
- Handler 可以返回部分补丁，包括 `content`、`details`、`structuredContent`、`isError` 或 `usage`。未返回的字段会保留当前值。
- 如果替换了 `content`，但没有返回 `structuredContent`，则会丢弃原来的结构化内容，因为它可能已经与新的内容不匹配。

对于 Handler 内部嵌套的异步工作，应使用 `ctx.signal`。

这样可以通过 Esc 取消扩展启动的模型调用、`fetch()` 以及其他支持中止的操作。

```
import {
  isBashToolResult
} from "@earendil-works/pi-coding-agent";

pi.on("tool_result", async (event, ctx) => {
  // event.toolName
  // event.toolCallId
  // event.input
  // event.parentToolCallId

  // event.content
  // event.details
  // event.structuredContent
  // event.isError
  // event.usage

  if (isBashToolResult(event)) {
    // event.details 的类型为 BashToolDetails
  }

  const response = await fetch(
    "https://example.com/summarize",
    {
      method: "POST",
      body: JSON.stringify({
        content: event.content
      }),
      signal: ctx.signal,
    }
  );

  // 修改工具执行结果

  return {
    content: [...],
    details: {...},
    isError: false,
    usage: nestedModelUsage
  };
});
```

### **用户 Bash 事件（User Bash Events）**

#### **user_bash**

当用户执行 `!` 或 `!!` 命令时触发。

**可以拦截。**

```
import {
  createLocalBashOperations
} from "@earendil-works/pi-coding-agent";

pi.on("user_bash", (event, ctx) => {
  // event.command - Bash 命令

  // event.excludeFromContext
  // 如果命令使用 !! 前缀，则为 true

  // event.cwd - 当前工作目录

  // 方式一：提供自定义操作，例如 SSH

  return { operations: remoteBashOps };

  // 方式二：包装 Pi 内置的本地 Bash 后端

  const local = createLocalBashOperations();

  return {
    operations: {
      exec(command, cwd, options) {
        return local.exec(
          `source ~/.profile\n${command}`,
          cwd,
          options
        );
      }
    }
  };

  // 方式三：完全替换，直接返回执行结果

  return {
    result: {
      output: "...",
      exitCode: 0,
      cancelled: false,
      truncated: false
    }
  };
});
```

返回 `undefined` 会继续执行下一个 Handler。

如果没有任何 Handler 处理该事件，则执行本地命令。

返回有效结果会停止事件传播：

- `operations`：通过提供的后端执行命令。
- `result`：直接记录已经完成的命令结果，而不实际执行命令。

### **输入事件（Input Events）**

#### **input**

接收到用户输入时触发。

执行时机位于扩展命令检查之后、Skill 和 Prompt Template 展开之前。

该事件接收到的是原始输入文本，因此 `/skill:foo` 和 `/template` 尚未被展开。

**处理顺序：**

1. 首先检查扩展命令（`/cmd`）。如果找到对应命令，则执行其 Handler，并跳过 `input` 事件。通过 `pi.sendUserMessage()` 发送的消息，只有在 `expandPromptTemplates: true` 时才会进行命令检查。
2. 触发 `input` 事件，可以拦截、转换或者直接处理输入。
3. 如果输入没有被处理，则将 Skill 命令（`/skill:name`）展开为 Skill 内容。
4. 如果输入没有被处理，则将 Prompt Template（`/template`）展开为模板内容。
5. 开始 Agent 处理流程，包括 `before_agent_start` 等事件。

```
pi.on("input", async (event, ctx) => {
  // event.text
  // 原始输入文本，尚未进行 Skill 或 Template 展开

  // event.images
  // 附加的图片，如果存在

  // event.source
  // "interactive" - 用户直接输入
  // "rpc" - 通过 API 输入
  // "extension" - 通过 sendUserMessage 输入

  // event.streamingBehavior
  // "steer" | "followUp" | undefined

  // 空闲时为 undefined
  // 流式执行期间插入消息时为 "steer"
  // 等待 Agent 完成后再处理的队列消息为 "followUp"

  // 转换：在展开之前重写输入

  if (event.text.startsWith("?quick ")) {
    return {
      action: "transform",
      text: `Respond briefly: ${event.text.slice(7)}`
    };
  }

  // 直接处理：不调用 LLM
  // 由扩展自行展示反馈

  if (event.text === "ping") {
    ctx.ui.notify("pong", "info");

    return { action: "handled" };
  }

  // 根据消息来源进行路由
  // 跳过由扩展注入的消息

  if (event.source === "extension") {
    return { action: "continue" };
  }

  // 在 Skill 命令展开之前拦截它

  if (event.text.startsWith("/skill:")) {
    // 可以转换、阻止或者直接放行
  }

  // 默认行为：继续进入展开流程

  return { action: "continue" };
});
```

**返回结果：**

| action        | 行为                                                                      |
| ------------- | ------------------------------------------------------------------------- |
| `continue`  | 保持输入不变并继续处理。如果 Handler 没有返回任何内容，则使用该默认行为。 |
| `transform` | 修改文本或图片，然后继续进入展开流程。                                    |
| `handled`   | 完全跳过 Agent 处理流程。第一个返回该结果的 Handler 生效。                |

转换操作会在多个 Handler 之间进行链式处理。

有关能够感知 `streamingBehavior` 的路由示例，请参阅 input-transform.ts 和 input-transform-streaming.ts。

## **ExtensionContext**

所有 Handler 都会接收：

```
ctx: ExtensionContext
```

工具的 `execute()` 方法接收 `ExtensionToolContext`，该类型额外提供：

```
ctx.tools
ctx.executeTool()
```

参见 Calling Other Tools。

命令 Handler 接收 `ExtensionCommandContext`。

### **ctx.ui**

用于与用户进行交互的 UI 方法。

完整信息请参阅 Custom UI。

### **ctx.mode**

当前运行模式：

```
"tui" | "rpc" | "json" | "print"
```

使用以下判断保护仅适用于终端的功能：

```
ctx.mode === "tui"
```

这些功能包括 `custom()`、组件工厂、终端输入以及直接进行 TUI 渲染。

### **ctx.hasUI**

在 TUI 和 RPC 模式下为 `true`。

在 Print 模式（`-p`）和 JSON 模式下为 `false`。

可以使用该字段保护以下在 TUI 和 RPC 模式中都可用的对话框方法：

```
select()
confirm()
input()
editor()
```

以及以下无需等待完成的方法（Fire-and-forget Methods）：

```
notify()
setStatus()
setWidget()
setTitle()
setEditorText()
```

在 RPC 模式下，部分 TUI 专属方法不会执行任何操作（No-op），或者会返回默认值。

参见 [RPC Extension UI](https://rpc-extension-ui.md?utm_source=chatgpt.com)。

### **ctx.cwd**

当前工作目录（Current Working Directory）。

在构建项目级配置路径时，应使用 `CONFIG_DIR_NAME`，而不是硬编码 `.pi`。

重新命名品牌的发行版本可能使用不同的配置目录名称。

```
import {
  CONFIG_DIR_NAME,
  type ExtensionAPI
} from "@earendil-works/pi-coding-agent";

import { join } from "node:path";

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (_event, ctx) => {
    const projectConfigPath = join(
      ctx.cwd,
      CONFIG_DIR_NAME,
      "my-extension.json"
    );

    // ...
  });
}
```

### **ctx.isProjectTrusted()**

返回当前 Session Context 是否启用了项目级信任。

这不仅包括保存在全局信任存储中的决策，还包括临时信任决策和 CLI 信任覆盖配置。

在读取仅应该对受信任项目生效的项目级扩展配置之前，应使用该方法进行检查。

### **ctx.sessionManager**

提供对 Session 状态的只读访问。

包括以下方法：

```
getCwd()
getSessionDir()
getSessionId()
getSessionFile()
getSessionName()
getHeader()
getEntries()
getEntry()
getBranch()
getTree()
getLeafId()
getLeafEntry()
getLabel()
buildContextEntries()
buildSessionProjection()
```

有关条目类型，请参阅 [Session Format](https://session-format.md?utm_source=chatgpt.com)。

对于 `tool_call` 事件，在 Handler 执行之前，该状态已经同步到当前 Assistant 消息。

在并行工具执行模式下，仍然不保证包含同一条 Assistant 消息中的其他同级工具调用结果。

```
// 获取所有条目
ctx.sessionManager.getEntries()

// 获取当前分支
ctx.sessionManager.getBranch()

// 获取已经应用上下文压缩的活跃分支条目
ctx.sessionManager.buildContextEntries()

// 获取当前叶子条目的 ID
ctx.sessionManager.getLeafId()
```

### **ctx.modelRegistry / ctx.model / ctx.thinkingLevel / ctx.scopedModels**

提供对模型、Provider 和已解析身份认证信息的访问。

`ctx.modelRegistry.getProvider(id)` 返回当前实际生效的 pi-ai Provider。

`getProviderAuth(id)` 可以解析该 Provider 当前使用的以下信息，而不需要已经加载的模型：

- API Key。
- Headers。
- Base URL。
- Provider 作用域内的环境配置。

`ctx.model` 是当前活跃模型。

`ctx.thinkingLevel` 是该模型当前实际生效的思考级别。

`ctx.scopedModels` 是当前 Session 限定范围内的只读模型列表，与 `/scoped-models` 命令显示的模型集合相同。

该列表在 Session 启动时，根据 `--models` CLI 参数和 `enabledModels` 配置进行解析。

通过 minimatch 对可用模型目录中的 `provider/modelId` 或单独的 `modelId` 进行匹配。

如果没有配置模型范围限制，该列表为空，意味着所有可用模型都可以使用。

每个条目的结构为：

```
{
  model,
  thinkingLevel?
}
```

只有当某个匹配模式固定了思考级别时，才会设置 `thinkingLevel`。

例如：

```
anthropic/*:high
```

可以使用该列表构建一个与内置模型选择器保持一致的模型选择器，而不需要通过 `ctx.modelRegistry.getAvailable()` 枚举整个模型目录。

#### **流式模型调用（Streaming Model Calls）**

对于 `reasoning` 等与 Provider 无关的配置，可以使用：

```
ctx.modelRegistry.streamSimple(
  model,
  context,
  options
)
```

或者使用以下方法等待最终的 Assistant 消息，并传入特定 API 的配置：

```
ctx.modelRegistry.complete(
  model,
  context,
  options
)
```

这两个方法都会使用已经配置的 Provider，并解析身份认证信息，包括通过 `pi.registerProvider()` 注册的 Provider。

应该使用这些方法，而不是 `pi-ai/compat` 中的流式调用函数，因为后者无法访问扩展注册的 Provider。

`streamSimple()` 返回一个 `AssistantMessageEventStream`。

可以通过迭代该对象获取响应事件，并通过等待 `.result()` 获取最终消息。

初始化失败会产生错误事件和错误结果。

对于非聊天模型，可以通过以下方法查找图像模型和分类模型：

```
findOfType()
getModelsOfType()
getAvailableOfType()
getModelOfType()
```

通过以下方法调用这些模型：

```
classify()
generateImages()
```

参见 [Use classifier models](https://models.md?utm_source=chatgpt.com#use-classifier-models) 和 [Use image models](https://models.md?utm_source=chatgpt.com#use-image-models)。

### **ctx.signal**

当前 Agent 的中止信号（Abort Signal）。

如果当前没有正在执行的 Agent Turn，则为 `undefined`。

可以将该信号用于扩展 Handler 启动的、支持中止的嵌套工作，例如：

```
fetch(..., { signal: ctx.signal })
```

以及接受 `signal` 的模型调用、接受 `AbortSignal` 的文件或进程辅助函数。

`ctx.signal` 通常在活跃 Turn 的事件中存在，例如：

```
tool_call
tool_result
message_update
turn_end
```

在空闲状态或者非 Turn 上下文中，通常为 `undefined`。

例如 Session 事件、扩展命令，以及 Pi 空闲时触发的快捷键。

```
pi.on("tool_result", async (event, ctx) => {
  const response = await fetch(
    "https://example.com/api",
    {
      method: "POST",
      body: JSON.stringify(event),
      signal: ctx.signal,
    }
  );

  const data = await response.json();

  return { details: data };
});
```

### **ctx.isIdle() / ctx.abort() / ctx.hasPendingMessages()**

控制流程的辅助方法。

当 Pi 正在处理以下工作时，`ctx.isIdle()` 为 `false`：

- Agent Run。
- 自动重试。
- 自动上下文压缩后重试。
- 队列中的继续执行任务。

### **ctx.shutdown()**

请求 Pi 执行优雅关闭（Graceful Shutdown）。

**交互模式：**

关闭操作会被推迟到 Agent 进入空闲状态之后，即处理完队列中的所有 Steering 和 Follow-up 消息之后。

**RPC 模式：**

当 Session 处于空闲状态，并且没有正在处理的命令时，会立即执行关闭操作。

否则，关闭操作会被推迟到当前命令完成（包括发送响应）或者当前 Run 完全结束之后。

如果在扩展启动的上下文压缩正在运行时请求关闭，则会等待下一个命令或 Run 完成。

**Print 模式：**

不执行任何操作（No-op）。

当所有 Prompt 处理完成之后，进程会自动退出。

退出之前，会向所有扩展触发 `session_shutdown` 事件。

该方法可以在所有上下文中使用，包括事件 Handler、工具、命令和快捷键。

```
pi.on("tool_call", (event, ctx) => {
  if (isFatal(event.input)) {
    ctx.shutdown();
  }
});
```

### **ctx.getContextUsage()**

返回当前活跃模型的上下文使用情况。

如果能够获取最近一条 Assistant 消息的用量数据，则使用该数据，然后对其后的消息进行 Token 数量估算。

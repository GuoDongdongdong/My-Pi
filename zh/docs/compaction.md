# **上下文压缩参考文档（Compaction Reference）**

本文档介绍自动上下文压缩（Automatic Compaction）、分支摘要（Branch Summarization）、持久化条目（Persisted Entries）以及扩展钩子（Extension Hooks）。

有关用户操作流程，请参阅 [Sessions and Context](https://sessions.md?utm_source=chatgpt.com#manage-conversation-context)。

**相关源代码文件**（[Pi GitHub 仓库](https://github.com/earendil-works/pi?utm_source=chatgpt.com)）：

| 源码文件                                                                                                                                                                               | 作用                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| [core/compaction/compaction.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/compaction.ts?utm_source=chatgpt.com)                     | 自动上下文压缩逻辑                                        |
| [core/compaction/branch-summarization.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/branch-summarization.ts?utm_source=chatgpt.com) | 分支摘要逻辑                                           |
| [core/compaction/utils.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/utils.ts?utm_source=chatgpt.com)                               | 公共工具函数，包括文件追踪、序列化                                |
| [core/session-manager.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts?utm_source=chatgpt.com)                                 | 条目类型定义，包括 `CompactionEntry`、`BranchSummaryEntry` |
| [core/extensions/types.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/extensions/types.ts?utm_source=chatgpt.com)                               | 扩展事件类型定义                                         |

上述文件均位于 `packages/coding-agent/src/` 目录下。

如果需要查看项目中的 TypeScript 类型定义，可以检查：

```
node_modules/@earendil-works/pi-coding-agent/dist/
```

## **1. 概述（Overview）**

Pi 有两种摘要机制：

| 机制                         | 触发条件                    | 目的                |
| -------------------------- | ----------------------- | ----------------- |
| Compaction（上下文压缩）          | 上下文超过阈值，或者执行 `/compact` | 对旧消息生成摘要，释放上下文空间  |
| Branch Summarization（分支摘要） | 使用 `/tree` 切换分支         | 在切换分支时保留原分支的上下文信息 |

两种机制使用非常相似的结构化摘要格式，并且都会累积追踪文件操作。

摘要请求会禁用提示词缓存写入（Prompt Cache Writes），因为这些一次性提示词通常不会被重复使用。

## **2. 上下文压缩（Compaction）**

### **2.1 何时触发（When It Triggers）**

当满足以下条件时，Pi 会触发自动上下文压缩：

```
contextTokens > contextWindow - reserveTokens
```

其中：

- `contextTokens`：当前上下文的 Token 数量。
- `contextWindow`：模型的上下文窗口大小。
- `reserveTokens`：预留的上下文 Token 数量。

默认情况下，`reserveTokens` 为 16384，可以通过以下配置文件修改：

```
~/.pi/agent/settings.json
```

或者：

```
<project-dir>/.pi/settings.json
```

`reserveTokens` 仅用于决定何时开始压缩。

摘要生成请求使用模型的输出长度限制。必要时会降低该限制，以确保输入和输出能够同时容纳在模型的上下文窗口中。

在包含多个 Turn 的 Agent Run 中，Pi 会在工具执行完成、工具结果追加到会话之后，以及下一次 Assistant 响应开始之前，检查标准化的投影上下文（Canonical Projected Context）。

如果超过阈值，Pi 会：

1. 在 `prepareNextTurn` 阶段执行上下文压缩。
2. 执行已有的补充 Steering 消息轮询机制。
3. 触发 `turn_start` 事件。

如果刚完成的这一批工具调用已经使当前 Run 结束，并且没有排队的消息需要模型再次响应，那么 Pi 会跳过这次 Turn 之间的上下文检查。

Pi 还会在接收新的用户提示词之前进行检查，并在底层 Run 结束后执行最终尝试的上下文溢出恢复。

当出现以下情况时，可以选择执行一次压缩并重试的恢复操作：

- Provider 返回上下文溢出（Context Overflow）错误。
- 最终响应提前以 `stopReason: "length"` 结束。

对于包含工具调用、但因长度限制而结束的响应，Pi 会保留其合成的失败工具结果，并继续遵循正常的工具和消息队列调度机制，而不是强制结束 Run。

你也可以通过以下命令手动触发压缩：

```
/compact [instructions]
```

其中 `instructions` 是可选参数，用于指定摘要需要重点关注的内容。

### **2.2 工作原理（How It Works）**

上下文压缩包含以下五个步骤：

1. **寻找切分点（Find Cut Point）**

   从最终确定的会话投影末尾开始向前遍历，不断累加估算的 Token 数量，直到达到 `keepRecentTokens`。

   `keepRecentTokens` 默认为 20000，可以在全局或项目级的 `settings.json` 中配置。
2. **提取消息（Extract Messages）**

   收集从上一次保留边界（如果不存在，则从会话起点）到当前切分点之前的投影消息。
3. **生成摘要（Generate Summary）**

   调用 LLM，按照结构化格式对消息进行总结。

   如果之前已经存在摘要，则将之前的摘要作为迭代上下文一并传入。
4. **追加条目（Append Entry）**

   保存一个 `CompactionEntry`，其中包含生成的摘要以及 `firstKeptEntryId`。
5. **重新构建上下文（Rebuild Context）**

   Session 为下一次模型请求重新构建上下文，使用摘要以及从 `firstKeptEntryId` 开始的消息。

**压缩前：**

条目 1～3 将被总结，条目 4～9 保留原始消息。

**压缩后（追加新的条目）：**

**LLM 实际看到的上下文：**

hdr：会话头部；usr：用户消息；ass：Assistant 消息；tool：工具结果；cmp：压缩条目。

当多次执行上下文压缩时，下一次需要总结的消息范围从上一次压缩的保留边界（`firstKeptEntryId`）开始，而不是从上一次的压缩条目本身开始。

如果在当前路径中找不到该保留条目，则退回到上一次压缩条目之后的位置。

对于不保留任何原始消息的压缩（Retain-none Compaction），压缩条目会将自身 ID 记录为 `firstKeptEntryId`。下一次压缩从该条目之后开始。

这样可以确保上一次压缩中保留下来的消息，也能够被纳入下一次摘要生成过程。

此外，在写入新的 `CompactionEntry` 之前，Pi 会根据重新构建并经过上下文编辑的会话投影，重新计算 `tokensBefore`。

这样，Token 数量就能够准确反映本次压缩实际替换的上下文。

被省略的原始条目仍然保存在会话中，但不会影响切分点选择、摘要生成、检查点或 Token 数量估算。

### **2.3 上下文溢出和长度限制的恢复顺序（Overflow and Length Recovery Ordering）**

恢复操作会保留现有的生命周期和消息队列顺序。

已经完成的尝试仍然对 `turn_end` 和 `agent_end` 事件可见。

随后，在 Run 结束后的恢复阶段，Pi 会修复持久化的模型上下文，再发起一次新的重试。

```
持久化最终 Assistant 响应
    ↓
触发扩展及公开的 turn_end 事件
    ↓
触发扩展及公开的 agent_end 事件
    ↓
针对选定的尝试追加 context_edit 省略操作
    ↓
对于上下文溢出或长度限制：
执行 session_before_compact
如果成功，则追加压缩条目
    ↓
以一个全新的 Run 开始重试
```

如果恢复阶段的上下文压缩失败或者被取消：

- Pi 保留已经执行的省略编辑。
- 不追加压缩条目。
- 不安排内部重试。
- 已经排队的工作仍然遵循正常的 Steering 和 Follow-up 规则。

`agent_before_settle` 事件看到的是恢复处理完成后、已经修复的会话投影。

原始对话记录、导出功能、计费统计以及历史搜索扩展，仍然可以访问被省略的尝试。

### **2.4 用户消息跨度的拆分（Split User-message Spans）**

一个用户消息跨度（User-message Span）从一条 User 消息开始，包含直到下一条 User 消息出现之前的所有 Turn。

通常情况下，上下文压缩会在用户消息边界处进行切分。

但是，当单个用户消息跨度超过 `keepRecentTokens` 时，切分点会落在该跨度内部的某条 Assistant 消息处。

这种情况称为用户消息跨度拆分（Split User-message Span）。

```
单个用户消息跨度超过 Token 预算：

entry:  0     1     2     3      4     5      6      7     8
      ┌─────┬─────┬─────┬──────┬─────┬──────┬──────┬─────┬──────┐
      │ hdr │ usr │ ass │ tool │ ass │ tool │ tool │ ass │ tool │
      └─────┴─────┴─────┴──────┴─────┴──────┴──────┴─────┴──────┘
              ↑                                     ↑
       turnStartIndex = 1                  firstKeptEntryId = 7
              │                                     │
              └──── turnPrefixMessages (1-6) ───────┘
                                                    └── 保留 (7-8)

isSplitTurn = true

messagesToSummarize = []
// 不存在更早的用户消息跨度

turnPrefixMessages = [usr, ass, tool, ass, tool, tool]
```

对于被拆分的用户消息跨度，Pi 会生成两种摘要，并将它们合并：

1. **历史摘要（History Summary）**：总结之前的上下文（如果存在）。
2. **用户消息跨度前缀摘要（User-message-span Prefix Summary）**：总结被拆分的用户消息跨度的前半部分。

### **2.5 切分点规则（Cut Point Rules）**

合法的切分点包括：

- User 消息。
- Assistant 消息。
- `BashExecution` 消息。
- 自定义消息，包括 `custom_message` 和 `branch_summary`。

绝不能在工具结果（Tool Result）处进行切分，因为工具结果必须与对应的工具调用保留在一起。

只有当一个上下文不可见的后缀同时满足以下条件时，压缩准备阶段才会将保留边界向该后缀内部推进：

- 后缀包含一次已被省略的 Assistant 尝试。
- 后缀不包含任何未被省略、且能够产生上下文内容的条目。

恢复阶段通过 `context_edit` 执行的省略操作符合这一规则。天然不会进入上下文的元数据也可以与这些省略操作共存。

仅有元数据，或者新追加的自定义消息，都不会推动切分点移动。

如果存在影响候选输入或待摘要前缀的替换编辑，也会阻止保留边界向前推进，因为被省略的 Assistant 响应所回答的是编辑之前的输入。

但是，对于最终会被省略的后缀条目，对它们执行替换操作仍然是安全的。

这样，当恢复后的输入超过 Token 预算时，Pi 可以对该输入进行总结，同时保留那些使废弃尝试继续处于省略状态的编辑操作。

此外，这也避免了内部记录管理操作影响新模型输入是否应当原样保留。

### **2.6 CompactionEntry 数据结构**

定义在 [session-manager.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts?utm_source=chatgpt.com) 中：

```
interface CompactionEntry<T = unknown> {
  type: "compaction";
  id: string;
  parentId: string | null;
  timestamp: string;
  summary: string;
  firstKeptEntryId: string;
  tokensBefore: number;

  usage?: Usage;       // 生成摘要时的 LLM 用量
  fromHook?: boolean;  // 如果由扩展提供，则为 true（历史遗留字段名）
  details?: T;         // 与具体实现相关的数据
}

// 默认压缩机制使用以下结构作为 details
// 定义在 compaction.ts 中
interface CompactionDetails {
  readFiles: string[];
  modifiedFiles: string[];
}
```

扩展可以在 `details` 中存储任意能够进行 JSON 序列化的数据。

默认的上下文压缩机制会追踪文件操作，但自定义扩展实现可以使用自己的数据结构。

Pi 生成的摘要和扩展提供的摘要，都会在能够获取 LLM `usage` 时保存该数据，以确保会话总用量包含摘要生成所消耗的资源。

具体实现请参阅：

- [`prepareCompaction()`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/compaction.ts?utm_source=chatgpt.com)
- [`compact()`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/compaction.ts?utm_source=chatgpt.com)

如果需要通过代码直接生成摘要：

- `generateSummary()`：返回摘要文本。
- `generateSummaryWithUsage()`：返回 `{ text, usage }`。

## **3. 分支摘要（Branch Summarization）**

### **3.1 何时触发（When It Triggers）**

当你使用 `/tree` 命令导航到另一个分支时，Pi 会询问你是否需要对即将离开的分支中的工作生成摘要。

这样可以将原分支中的上下文信息注入到新的分支中。

### **3.2 工作原理（How It Works）**

分支摘要包含以下五个步骤：

1. **寻找公共祖先（Find Common Ancestor）**

   找到旧位置和新位置共同拥有的最深层节点。
2. **收集条目（Collect Entries）**

   从旧的叶子节点开始，沿着会话树向上遍历，直到公共祖先。
3. **根据预算进行准备（Prepare with Budget）**

   按照从新到旧的顺序收集消息，直到达到 Token 预算。
4. **生成摘要（Generate Summary）**

   调用 LLM，按照结构化格式生成摘要。
5. **追加条目（Append Entry）**

   在导航目标位置保存一个 `BranchSummaryEntry`。

**导航前的会话树：**

公共祖先：A。需要生成摘要的条目：B、C、D。

**导航并生成摘要之后：**

原分支仍然存在，其摘要被追加到新分支中。

### **3.3 累积文件追踪（Cumulative File Tracking）**

默认的上下文压缩和分支摘要机制都会累积追踪文件。

两种机制都会从需要总结的消息中提取工具调用所涉及的文件操作。

上下文压缩还会继承上一次由 Pi 生成的压缩摘要中的文件列表。

分支摘要则会继承其待摘要条目中，由 Pi 生成的分支摘要所包含的文件列表。

因此，文件追踪信息会在多次默认上下文压缩以及嵌套的默认分支摘要之间不断累积。

对于由扩展生成的摘要，即 `fromHook` 字段为 `true` 的摘要，Pi 不会自动继承其中的文件列表。

扩展需要自行管理其 `details` 数据格式。

### **3.4 BranchSummaryEntry 数据结构**

定义在 [session-manager.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts?utm_source=chatgpt.com) 中：

```
interface BranchSummaryEntry<T = unknown> {
  type: "branch_summary";
  id: string;
  parentId: string | null;
  timestamp: string;
  summary: string;

  fromId: string;      // 导航之前所在的条目
  usage?: Usage;       // 生成摘要时的 LLM 用量
  fromHook?: boolean;  // 如果由扩展提供，则为 true（历史遗留字段名）
  details?: T;         // 与具体实现相关的数据
}

// 默认分支摘要使用以下结构作为 details
// 定义在 branch-summarization.ts 中
interface BranchSummaryDetails {
  readFiles: string[];
  modifiedFiles: string[];
}
```

与上下文压缩一样，扩展可以在 `details` 中存储自定义数据。

具体实现请参阅以下函数：

- [`collectEntriesForBranchSummary()`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/branch-summarization.ts?utm_source=chatgpt.com)
- [`prepareBranchEntries()`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/branch-summarization.ts?utm_source=chatgpt.com)
- [`generateBranchSummary()`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/branch-summarization.ts?utm_source=chatgpt.com)

## **4. 摘要格式（Summary Format）**

上下文压缩摘要和分支摘要都包含以下内容：

| 英文                        | 中文            |
| ------------------------- | ------------- |
| Goal                      | 目标            |
| Constraints & Preferences | 约束与偏好         |
| Progress                  | 当前进度          |
| Key Decisions             | 关键决策          |
| Next Steps                | 后续步骤          |
| Critical Context          | 关键上下文，仅用于压缩摘要 |

上下文压缩摘要还包含 `Critical Context`，而分支摘要在 `Next Steps` 之后结束。

在相关情况下，Pi 会在这两种摘要格式的末尾追加文件列表。

上下文压缩摘要使用以下格式（这里将模板内容翻译成中文，实际原文使用英文标题）：

```
## 目标（Goal）

[用户试图完成的事情]

## 约束与偏好（Constraints & Preferences）

- [用户提到的需求]

## 进度（Progress）

### 已完成（Done）

- [x] [已经完成的任务]

### 进行中（In Progress）

- [ ] [当前正在进行的工作]

### 受阻（Blocked）

- [存在的问题，如果有的话]

## 关键决策（Key Decisions）

- **[决策]**：[做出该决策的原因]

## 后续步骤（Next Steps）

1. [接下来应该做什么]

## 关键上下文（Critical Context）

- [继续工作所需要的数据]

<read-files>
path/to/file1.ts
path/to/file2.ts
</read-files>

<modified-files>
path/to/changed.ts
</modified-files>
```

### **4.1 消息序列化（Message Serialization）**

在生成摘要之前，Pi 会通过 [`serializeConversation()`](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/utils.ts?utm_source=chatgpt.com) 将消息序列化为文本。

序列化后的格式如下：

```
[User]: 用户说的内容
[Assistant]: Assistant 的响应文本
[Assistant tool calls]: read(path="foo.ts"); edit(path="bar.ts", ...)
[Tool result]: 工具执行结果
```

这样可以防止模型将这些内容当作一段需要继续进行的对话。

思考块（Thinking Blocks）会被省略。

Provider 返回的是真实推理过程的摘要，而重新传入的思考内容通常并不属于模型实际使用的上下文。

因此，如果将这些内容也包含在摘要请求中，可能会导致摘要请求本身比它需要总结的上下文还要大。

在序列化过程中，工具结果会被截断至 **2000 个字符（Characters，而不是 Tokens）**。

超出该限制的内容会被替换为一个标记，该标记会说明有多少字符被截断。

这样做可以将摘要请求控制在合理的 Token 预算内，因为工具执行结果，尤其是 `read` 和 `bash` 的结果，通常是上下文中占用空间最大的部分。

## **5. 通过扩展实现自定义摘要（Custom Summarization via Extensions）**

扩展可以拦截并自定义上下文压缩和分支摘要这两种机制。

有关事件类型的定义，请参阅 [extensions/types.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/extensions/types.ts?utm_source=chatgpt.com)。

### **5.1 session_before_compact**

该事件会在自动上下文压缩或者执行 `/compact` 命令之前触发。

扩展可以通过该事件：

- 取消上下文压缩。
- 提供自定义的摘要。

有关类型定义，请参阅 `SessionBeforeCompactEvent` 和 `CompactionPreparation`。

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

  // preparation.messagesToSummarize
  // 需要生成摘要的消息

  // preparation.turnPrefixMessages
  // 用户消息跨度的前缀（当 isSplitTurn 为 true 时）

  // preparation.previousSummary
  // 上一次压缩生成的摘要

  // preparation.fileOps
  // 提取出来的文件操作

  // preparation.tokensBefore
  // 压缩之前的上下文 Token 数量

  // preparation.firstKeptEntryId
  // 保留消息的起始位置

  // preparation.settings
  // 应用模型级覆盖配置之后的有效配置

  // branchEntries
  // 当前分支中的所有条目，可用于维护自定义状态

  // reason
  // 压缩原因：
  // "manual"（手动执行 /compact）
  // "threshold"（达到阈值）
  // "overflow"（上下文溢出）

  // willRetry
  // 压缩完成后是否重试被中止的 Turn
  // 用于上下文溢出恢复

  // signal
  // AbortSignal，应传递给 LLM 调用

  // 取消压缩：
  return { cancel: true };

  // 提供自定义摘要：
  return {
    compaction: {
      summary: "Your summary...",
      firstKeptEntryId: preparation.firstKeptEntryId,
      tokensBefore: preparation.tokensBefore,

      // usage: summaryResponse.usage,
      // 可选，计入会话总用量

      details: { /* 自定义数据 */ },
    }
  };
});
```

注意：原文代码中的两个 `return` 是分别展示取消压缩和提供自定义摘要两种方式，并不是要求在实际代码中连续执行。

#### **将消息转换为文本（Converting Messages to Text）**

如果你希望使用自己的模型生成摘要，可以使用 `serializeConversation` 将消息转换为文本。

```
import {
  convertToLlm,
  serializeConversation
} from "@earendil-works/pi-coding-agent";

pi.on("session_before_compact", async (event, ctx) => {
  const { preparation } = event;

  // 将 AgentMessage[] 转换为 Message[]
  // 然后序列化为文本
  const conversationText = serializeConversation(
    convertToLlm(preparation.messagesToSummarize)
  );

  // 返回的文本格式：
  // [User]: message text
  // [Assistant]: response text
  // [Assistant tool calls]: read(path="..."); bash(command="...")
  // [Tool result]: output text

  // 将文本发送给自己的模型，生成摘要
  const { summary, usage } = await myModel.summarize(
    conversationText
  );

  return {
    compaction: {
      summary,
      firstKeptEntryId: preparation.firstKeptEntryId,
      tokensBefore: preparation.tokensBefore,
      usage,
    }
  };
});
```

有关使用其他模型执行上下文压缩的完整示例，请参阅：

custom-compaction.ts

### **5.2 session_compact_failed**

当手动或自动上下文压缩失败，或者压缩操作被中止时，会触发该事件。

这对于遥测扩展（Telemetry Extensions）非常有用，因为它们需要将 `session_before_compact` 发起的压缩尝试与最终执行结果对应起来。

```
pi.on("session_compact_failed", async (event, ctx) => {
  const {
    reason,
    errorMessage,
    aborted,
    willRetry,
    fromExtension
  } = event;

  // reason
  // "manual"（手动执行 /compact）
  // "threshold"（达到阈值）
  // "overflow"（上下文溢出）

  // errorMessage
  // 非中止类失败时提供的错误信息

  // aborted
  // 如果压缩被取消或中止，则为 true

  // willRetry
  // 如果压缩成功，被中止的 Turn 原本是否会重试

  // fromExtension
  // 是否正在使用扩展提供的压缩内容
});
```

### **5.3 session_before_tree**

该事件会在执行 `/tree` 导航之前触发。

无论用户是否选择生成分支摘要，该事件都会触发。

扩展可以通过该事件：

- 取消导航操作。
- 提供自定义分支摘要。

```
pi.on("session_before_tree", async (event, ctx) => {
  const { preparation, signal } = event;

  // preparation.targetId
  // 即将导航到的目标条目 ID

  // preparation.oldLeafId
  // 当前所在位置，即将离开的叶子节点

  // preparation.commonAncestorId
  // 公共祖先节点 ID

  // preparation.entriesToSummarize
  // 将要生成摘要的条目

  // preparation.userWantsSummary
  // 用户是否选择生成摘要

  // 完全取消导航：
  return { cancel: true };

  // 提供自定义摘要
  // 仅当 userWantsSummary 为 true 时使用
  if (preparation.userWantsSummary) {
    return {
      summary: {
        summary: "Your summary...",

        // usage: summaryResponse.usage,
        // 可选，计入会话总用量

        details: { /* 自定义数据 */ },
      }
    };
  }
});
```

有关类型定义，请参阅 `SessionBeforeTreeEvent` 和 `TreePreparation`。

同样，这段示例中的取消导航和提供自定义摘要是两种不同的使用方式。

## **6. 配置（Settings）**

可以在以下文件中配置上下文压缩：

```
~/.pi/agent/settings.json
```

或者：

```
<project-dir>/.pi/settings.json
```

配置示例：

```
{
  "compaction": {
    "enabled": true,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  }
}
```

| 配置项                | 默认值     | 描述                          |
| ------------------ | ------- | --------------------------- |
| `enabled`          | `true`  | 是否启用自动上下文压缩                 |
| `reserveTokens`    | `16384` | 剩余上下文 Token 数量低于该值时，触发自动压缩  |
| `keepRecentTokens` | `20000` | 保留最近的 Token 数量，这部分内容不进行摘要压缩 |

可以通过以下配置禁用自动压缩：

```
{
  "compaction": {
    "enabled": false
  }
}
```

即使禁用了自动压缩，仍然可以使用 `/compact` 命令手动执行上下文压缩。

### **6.1 针对不同模型的覆盖配置（Per-model Overrides）**

可以使用 `compaction.modelOverrides` 为不同模型设置不同的 Token 预算。

```
{
  "compaction": {
    "reserveTokens": 16384,
    "keepRecentTokens": 20000,
    "modelOverrides": {
      "some-provider/big-model": {
        "reserveTokens": 400000
      }
    }
  }
}
```

对于上下文窗口大小为 100 万 Token 的模型，该覆盖配置会在上下文超过 60 万 Token 时触发压缩，同时仍然保留默认的最近 20000 Token。

其他模型继续使用普通配置中的 16384 Token 预留空间。

### **模型级压缩配置示例**

假设模型上下文窗口为 1,000,000 Tokens

压缩触发阈值

# **600,000**

预留空间

# **400,000**

60%

40%

超过阈值后执行压缩

20,000 Tokens 原始近期消息

压缩后的完整上下文还包含摘要、系统提示词等内容，上图仅表示近期原始消息的保留预算。

覆盖配置中的 Key 必须是精确匹配且区分大小写的 `provider/modelId`，包括模型 ID 内部可能存在的斜杠。

`reserveTokens` 和 `keepRecentTokens` 两个字段会分别独立地按照以下优先级进行回退：

```
模型级覆盖配置（Model Override）
    ↓ 如果未配置
普通配置（Ordinary Setting）
    ↓ 如果未配置
内置默认值（Built-in Default）
```

这些值必须是非负的安全整数（Non-negative Safe Integers）。

如果匹配到的模型覆盖配置包含非法值，那么在读取时会抛出错误。

只有未配置的字段才会回退到普通配置。

模型覆盖配置中的每个条目都必须是对象。

如果普通 Token 配置中存在非法值，即使当前模型拥有合法的覆盖配置，在读取时仍然会抛出错误。

只有未配置的普通配置项才会使用内置默认值。

`enabled` 始终是全局性的配置，不支持针对单个模型单独设置。

解析完成后的配置值会用于：

- 手动上下文压缩。
- 所有自动压缩阈值检查。
- 上下文溢出恢复。
- 扩展可以访问的 `preparation.settings`。

切换模型会影响后续的上下文检查和压缩操作，但不会修改普通配置。

如果某次上下文压缩已经开始执行，那么该操作会继续使用开始执行时所捕获的模型和配置。

分支摘要的配置不受影响。

模型级覆盖配置同时支持全局配置和项目级配置。

在查找具体配置项之前，这两个配置文件会进行递归合并（Recursive Merge）。

因此，全局配置中的模型专属配置，其优先级高于项目级配置中的普通回退配置。

如果项目希望修改该模型的配置，就必须显式覆盖对应的模型条目。

更多细节请参阅 [Settings — Per-model Compaction Overrides](https://settings.md?utm_source=chatgpt.com#per-model-compaction-overrides)。

## **附：核心概念对照表**

以下是我额外整理的术语对照表，不属于原文，方便你后续阅读 Pi 的 Compaction 相关源码。

| 概念                       | 含义                     |
| ------------------------ | ---------------------- |
| Compaction               | 上下文压缩                  |
| Branch Summarization     | 分支摘要                   |
| Context Window           | 模型上下文窗口                |
| `contextTokens`          | 当前上下文 Token 数量         |
| `reserveTokens`          | 用于确定压缩触发阈值的预留 Token 数量 |
| `keepRecentTokens`       | 近期原始消息的保留 Token 预算     |
| Cut Point                | 上下文压缩的切分点              |
| `firstKeptEntryId`       | 压缩后保留的起始条目 ID          |
| `messagesToSummarize`    | 需要生成摘要的历史消息            |
| `turnPrefixMessages`     | 被拆分的用户消息跨度的前缀消息        |
| `isSplitTurn`            | 是否发生用户消息跨度拆分           |
| `tokensBefore`           | 压缩前的上下文 Token 数量       |
| `CompactionEntry`        | 持久化的压缩摘要条目             |
| `BranchSummaryEntry`     | 持久化的分支摘要条目             |
| `context_edit`           | 上下文编辑条目                |
| Session Projection       | 从会话记录投影得到的上下文表示        |
| Message Serialization    | 将消息转换为文本的过程            |
| Overflow Recovery        | 上下文溢出恢复                |
| Cumulative File Tracking | 累积文件操作追踪               |
| Extension Hook           | 扩展钩子                   |

## **附：Pi 上下文压缩整体流程**

根据上述文档，可以将 Pi 的上下文压缩机制归纳为下面的流程。这是额外整理的示意图，并非原文中的源码级调用链。

**理解 Pi 的上下文压缩机制，最重要的是区分 Session 中持久化的原始历史和实际发送给 LLM 的 Context。**

Compaction 并不是删除 Session 中的历史消息，而是通过追加摘要条目，改变后续模型请求的上下文构建方式。原始消息仍然保存在会话树中。

因此，Pi 的上下文压缩本质上涉及三个核心模块：

| 模块              | 职责                 |
| --------------- | ------------------ |
| Agent Loop      | 决定什么时候需要检查并触发压缩    |
| Compaction      | 决定压缩哪些消息，以及如何生成摘要  |
| Session Manager | 持久化压缩结果，并重新构建模型上下文 |

这三个模块之间的协作关系，也是阅读这部分源码时值得重点关注的内容。
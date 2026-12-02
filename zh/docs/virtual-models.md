# 虚拟模型

虚拟模型是一个可选模型，会为每次请求挑选一个实际模型。它可以根据任务、成本或会话状态进行路由。例如，路由器可以把简单问题交给小模型，把难题交给大模型，而用户只需选择一个模型。

在[扩展](../../packages/coding-agent/docs/extensions.md)中注册虚拟模型。与其他模型一样，它们会出现在 `/model`、`--model`、限定模型列表和设置中。虚拟模型可以列在任意提供商下，包括本身有实际模型的提供商，例如 `openai-codex/auto`。

## 选择与派发

选择虚拟模型时，也会选择一个思考级别。路由器为每次请求将这两项映射到实际模型和实际思考级别：

```
selected (virtual model, virtual level)  ->  dispatched (physical model, physical level)
jev/auto:low                             ->  anthropic/claude-sonnet-4-5:high
```

虚拟思考级别是路由器的输入。它的含义由路由器决定，不必对应某个推理预算。

Pi 分别记录这两组值：

| | 选择 | 派发 |
|---|---|---|
| 记录位置 | `model_change` 和 `thinking_level_change` 条目 | 每条助手消息的 `provider`、`api`、`model`、`thinkingLevel` |
| 可查看的位置 | `ctx.model`、`ctx.thinkingLevel`、`PI_MODEL`、`PI_REASONING_LEVEL`、`/model` | 每次响应的助手消息 |

提供商只接收实际模型。助手消息记录实际模型，因此，在不同实际模型间重放对话与手动切换模型后的行为相同。恢复会话时，Pi 从最新的 `model_change` 条目恢复虚拟模型选择。如果该虚拟模型已不再注册，Pi 会回退到上次回复的实际模型。

在交互模式下，底部状态栏在所选模型旁显示路由到的模型，例如 `auto • high → gpt-5.6-luna • medium`。`/session` 列出每个实际模型的费用。

计算上下文用量时使用生成最近一次回复的实际模型的限制，即使该回复发生在切换到虚拟模型之前。如果没有这类回复，则使用虚拟模型声明的限制（如果有）。压缩既会检查这套限制，也会再次检查每个请求所路由到的模型的限制。如果该模型的上下文窗口容纳不了对话，Pi 会在发送请求前压缩上下文，但不会改变路由器的选择。

## 注册虚拟模型

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerVirtualModel({
    provider: "router",
    id: "auto",
    name: "Auto",
    thinkingLevels: ["low", "high"],
    route(request, ctx) {
      // Tool follow-ups and retries stay on the model that handled the turn.
      const sticky = request.failed ?? request.previous;
      if (request.reason !== "user" && sticky) {
        return { model: sticky.model, thinkingLevel: sticky.thinkingLevel ?? "medium" };
      }
      const id = request.thinkingLevel === "high" ? "claude-sonnet-4-5" : "claude-haiku-4-5";
      return { model: ctx.modelRegistry.find("anthropic", id)!, thinkingLevel: "medium" };
    },
  });
}
```

- `provider` 是模型所在的提供商，可以是任意提供商 ID。一个提供商可以同时列出多个虚拟模型和实际模型。如果使用实际提供商的 ID，虚拟模型在该提供商有凭据时可用；使用未被任何提供商占用的 ID 时，虚拟模型始终可用。
- `id` 不能与该提供商的实际模型 ID 重复。如果之后刷新目录时加入了同 ID 的实际模型，则虚拟模型会隐藏它。
- `thinkingLevels` 列出可选的思考级别，默认为 `["off"]`。
- `contextWindow` 和 `maxTokens` 会在首次回复前显示。未设置的限制视为未知。
- `input` 列出可选输入类型，默认为文本和图像。不支持图像的实际模型会收到占位符。

注册遵循与 `pi.registerProvider()` 相同的排队和重新加载规则。用相同提供商和 ID 再次注册会替换原虚拟模型。`pi.unregisterVirtualModel(provider, id)` 可以移除它，`pi.unregisterProvider()` 则不会。SDK 代码无须扩展即可注册：`modelRuntime.registerVirtualModel(definition)`。

## 路由请求

使用虚拟模型时，每个请求发出前都会运行 `route(request, ctx)`，返回 `{ model, thinkingLevel }`。可以用 `ctx.modelRegistry` 查找目录中提供商已有凭据的任意实际模型。虚拟模型不能路由到另一个虚拟模型。Pi 会将思考级别限制在返回模型支持的范围内。

| 字段 | 含义 |
|---|---|
| `model`、`thinkingLevel` | 所选虚拟模型和思考级别 |
| `reason` | 发起请求的原因，见下表 |
| `previous` | `messages` 中最近一次成功回复的实际模型和思考级别 |
| `failed` | 对于 `retry`：失败请求的实际模型、思考级别和助手 `message`；该消息已从 `messages` 移除。消息包含 `stopReason` 和 `errorMessage`。如果路由本身失败，此字段不存在 |
| `state` | 当前会话分支上一次返回的路由器状态，见下文 |
| `messages` | 此次请求的对话，包括系统消息 |
| `signal` | 请求的中止信号 |

| `reason` | 请求类型 |
|---|---|
| `user` | 用户编写的消息之后的第一个请求，包括引导消息和后续消息 |
| `continuation` | 智能体循环中的其他请求，例如收到工具结果或扩展消息后的请求 |
| `retry` | 请求失败后的自动重试，包括上下文溢出并完成压缩后的重试 |
| `direct` | 智能体循环外发出的请求，例如生成压缩摘要，或扩展调用 `ctx.modelRegistry.streamSimple()` |

遇到 `continuation` 时返回 `previous`，遇到 `retry` 时返回 `failed`，可以保持提示词缓存和思考签名有效。可以在轮次之间切换模型，但会失去提示词缓存。重试也可切换模型，例如 `failed.message.errorMessage` 表明提供商过载或上下文溢出时。

如果 `route()` 抛出异常、返回虚拟模型或返回缺少凭据的模型，请求将以错误响应结束。

## 保留路由状态

`route()` 可以在返回模型时一并返回 `state`。Pi 会把它存入会话分支，并在后续请求中通过 `request.state` 传回。可以用它保存对话记录中没有的信息，例如分类结果或路由阶段：

```typescript
pi.registerVirtualModel<{ phase: "plan" | "build" }>({
  provider: "router",
  id: "phased",
  name: "Phased",
  route(request, ctx) {
    const state = request.state ?? { phase: "plan" };
    const id = state.phase === "plan" ? "claude-opus-4-5" : "claude-haiku-4-5";
    return { model: ctx.modelRegistry.find("anthropic", id)!, thinkingLevel: "medium", state };
  },
});
```

- 状态必须可以序列化为 JSON。返回 `undefined` 或 `request.state` 本身会保留当前状态。
- 在发送请求前，Pi 会将其他返回对象存为新状态，即使其内容与当前状态相同。只在状态发生变化时返回新对象。即使随后请求失败，状态也会保留。
- 状态随会话树保存，因此创建分支和用 `/tree` 导航时，会读取相应分支的状态。压缩不会清除状态。
- `direct` 请求没有状态，Pi 会忽略这类请求返回的状态。

对话记录已经保存所选模型及所有派发的模型，`ctx.sessionManager.getBranch()` 可获取两类记录。

路由器可以通过 `ctx.modelRegistry` 调用其他模型。例如，先用 `ctx.modelRegistry.findOfType("classifier", provider, id)` 查找分类模型，再调用 `ctx.modelRegistry.classify()`。这会增加该轮生成首个令牌前的延迟。

完整的路由器示例见 [`jev-router.ts`](../../packages/coding-agent/examples/extensions/jev-router.ts)。它先使用 Jev 分类器选出的高能力 OpenAI Codex 模型制定计划，并让该模型完成第一次编辑；随后切换一次到更便宜的模型，接受一次提示词缓存未命中。当前阶段保存在路由器状态中。

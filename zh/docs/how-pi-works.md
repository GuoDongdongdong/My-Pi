# **Pi 的工作原理（How Pi Works）**

Pi 负责协调模型请求（Model Request）、工具执行（Tool Execution）、上下文组装（Context Assembly）以及会话存储（Session Storage）。

会话（Session）是 Pi 对一次完整对话过程的记录，其中包括消息、工具调用及其执行结果、模型切换、上下文压缩以及其他事件。

会话中的消息和事件构成一棵树。树中的每一条路径都是一个分支（Branch）。以当前条目为终点的分支称为活跃分支（Active Branch），它为下一次模型请求提供历史上下文。

## **1. Agent 循环（Agent Loop）**

用户提交的消息会被添加到活跃分支中。Pi 根据以下内容构建模型请求：

- 系统提示词（System Prompt）
- 活跃分支（Active Branch）
- 可用工具（Available Tools）
- 模型配置（Model Settings）

随后，通过选定的模型服务提供商（Provider）发送请求。

Provider 以流式（Streaming）的方式返回 Assistant 响应，其中可以包含文本和工具调用。

Pi 记录该响应，执行其中的每一个工具调用，并记录工具执行结果。至此，一个轮次（Turn）完成。

如果工具执行结果或队列中的消息需要再次请求模型，Pi 就会开启下一个 Turn。否则，本次运行（Run）结束。

引导消息（Steering Messages）会在当前 Assistant Turn 结束后插入。

后续消息（Follow-up Messages）会在 Agent 完成所有待处理工作后插入。

中止操作（Abort）会停止当前 Run，并将队列中尚未处理的消息返回到输入编辑器中。

## **2. 上下文（Context）**

活跃分支负责提供对话历史。Pi 将会话中的条目转换为模型能够识别的消息格式，包括 User 消息、Assistant 消息和工具结果消息（Tool Result）。

Pi 根据自身的基础指令和发现的上下文文件构建系统提示词。模型请求中还会携带工具定义（Tool Definitions）和 Skill 描述（Skill Descriptions）。

完整的 Skill 指令会在需要时按需加载。

扩展（Extensions）可以添加额外的指令，也可以对上下文进行转换。

提示词模板（Prompt Templates）会在编辑器中的输入成为 User 消息之前，对其进行展开。

选中的文件、图片、粘贴的文本以及 Shell 命令的输出，都可以成为消息内容的一部分。

## **3. 会话（Sessions）**

持久化会话以 JSONL 文件的形式存储。

会话树中的每个条目（Entry）都有一个唯一 ID，并引用其父条目（Parent Entry）。当前条目决定了哪个分支是活跃分支。

从较早的条目继续对话，会在同一个会话文件中创建一个新的分支。

派生（Fork）和克隆（Clone）操作则会将选定的历史记录复制到一个新的会话文件中。

模型上下文根据活跃分支重新构建。

上下文压缩（Compaction）会插入一个摘要条目，在后续模型请求中使用该摘要替代较早的消息。

原始条目仍然保留在会话树中，并不会因为上下文压缩而被删除。

## **4. 交互接口（Interfaces）**

交互模式（Interactive Mode）在终端中渲染会话事件和 Agent 事件。

打印模式（Print Mode）执行一条提示词，并输出最终响应。

JSON 模式（JSON Mode）以 JSONL 格式输出 Agent 事件。

RPC 模式（RPC Mode）通过标准输入（stdin）接收 JSONL 格式的命令，并通过标准输出（stdout）返回响应和事件。

TypeScript SDK 则允许在同一个进程内创建和控制 Agent 会话。

所有交互接口都使用相同的 Agent 机制和会话管理机制。

## **5. 扩展与资源（Extensions and Resources）**

扩展（Extensions）是加载到 Pi 进程中的 TypeScript 模块。

扩展的工厂函数（Factory Function）可以注册以下内容：

- 工具（Tools）
- 命令（Commands）
- 快捷键（Shortcuts）
- 模型服务提供商（Providers）
- 事件处理器（Event Handlers）
- 渲染器（Renderers）
- 终端用户界面（Terminal UI）

Skill 提供按需加载的指令和相关辅助文件。

提示词模板（Prompt Templates）提供可重复使用的消息文本。

主题（Themes）提供终端的颜色配置。

Pi Packages 则通过 npm 或 Git 分发上述资源。

## **6. 信任与权限（Trust and Permissions）**

在加载项目配置和项目资源之前，Pi 会先确定项目的信任状态（Project Trust）。

在完成信任判断以及项目资源加载之后，Pi 才会加载上下文文件。

已启用的工具使用 Pi 进程所拥有的操作系统权限。

扩展也直接在 Pi 进程内部执行。

## **附：核心概念对照表**

为了方便后续阅读 Pi 源码，这里额外整理一下文档中的核心术语。

| 英文术语            | 中文含义        | 作用                          |
| --------------- | ----------- | --------------------------- |
| Session         | 会话          | 保存完整的对话历史及相关事件              |
| Entry           | 会话条目        | 会话树中的一个节点                   |
| Branch          | 分支          | 会话树中的一条历史路径                 |
| Active Branch   | 活跃分支        | 当前用于构建模型上下文的路径              |
| Run             | 一次 Agent 运行 | 包含一个或多个 Turn                |
| Turn            | 轮次          | 一次模型请求、响应及相关工具执行            |
| Agent Loop      | Agent 循环    | 驱动模型请求和工具执行的循环机制            |
| Steering        | 引导消息        | 在 Agent 运行期间插入消息，引导后续执行     |
| Follow-up       | 后续消息        | 当前待处理工作完成后再处理的消息            |
| Compaction      | 上下文压缩       | 使用摘要替代较早的上下文                |
| Fork            | 会话派生        | 基于选定历史创建独立的新会话              |
| Clone           | 会话克隆        | 将选定的会话历史复制到新会话              |
| Provider        | 模型服务提供商     | 提供模型请求及响应能力                 |
| Extension       | 扩展          | 通过 TypeScript 代码扩展 Pi 的运行能力 |
| Skill           | 技能          | 按需加载的指令及辅助资源                |
| Prompt Template | 提示词模板       | 可复用的消息文本模板                  |
| Project Trust   | 项目信任        | 控制是否信任并加载项目相关配置和资源          |

其中，**Session、Run、Turn、Agent Loop、Context** 是理解 Pi 核心运行机制时最重要的几个概念。
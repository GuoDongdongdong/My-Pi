# 提示词模板

提示词模板把 Markdown 文件变成可复用的 `/` 命令。如果你想重复使用同一个提示词，但不需要新增可执行逻辑或一整套配套指令，就可以使用模板。

模板可以接收参数，并出现在命令补全中。Pi 可以从用户配置、项目配置、显式指定的路径或 Pi 包中加载模板。只有授予项目信任后，Pi 才会加载项目配置。

## 创建模板

创建 `~/.pi/agent/prompts/review.md`：

```markdown
---
description: Review staged git changes
argument-hint: "[focus]"
---
Review the staged changes. Focus on ${1:-correctness, security, and error handling}.
```

文件名决定命令名，因此可以用 `/review` 调用这个模板。`description` 会显示在命令补全中；如果省略，Pi 会使用第一行非空内容。

`argument-hint` 是可选项。用 `<尖括号>` 表示必填参数，用 `[方括号]` 表示可选参数。

在正在使用的会话中添加或修改模板后，运行 `/reload`。

<a id="invoke-a-template"></a>

## 使用模板

在编辑器中输入模板命令：

```text
/review
/review concurrency
```

Pi 会先展开模板，再把展开后的文本交给智能体。除非同名扩展命令处理了该输入，否则扩展会先通过 `input` 事件收到原始输入。

模板支持以下替换语法：

| 语法 | 结果 |
|---|---|
| `$1`、`$2`、… | 指定位置的一个参数 |
| `$@` 或 `$ARGUMENTS` | 用空格连接所有参数 |
| `${1:-default}` | 第一个参数，若缺失则使用默认值 |
| `${@:-default}` | 所有参数，若缺失则使用默认值 |
| `${@:N}` | 从第 `N` 个位置开始的所有参数 |
| `${@:N:L}` | 从第 `N` 个位置开始的 `L` 个参数 |

参数采用类似 shell 的引号规则。例如，`/review "API compatibility"` 传入一个包含空格的参数。引号只有出现在参数开头时才会开始引用，因此 `doesn't` 这类单词中的撇号会原样保留；没有匹配结束引号的引号也会原样保留。在引号内，在同种引号前加反斜杠可保留该引号，因此 `/review "the \"fast\" path"` 传入的是 `the "fast" path`；其他反斜杠按原样保留。

<a id="choose-where-it-loads"></a>

## 添加到 Pi

将模板放到用户或项目的提示词目录中。按约定自动查找时，Pi 只加载目录直属的 `.md` 文件。

设置和包可以指定嵌套目录中的 Markdown 文件；包清单可以通过显式路径和通配模式缩小查找范围。相关选项见[设置](settings.md#resources)和 [Pi 包](packages.md)。

授予项目信任后，项目模板才会在编辑器中成为可用命令。信任不熟悉的项目之前，请先检查模板内容。参阅[安全](security.md#understand-project-trust)。

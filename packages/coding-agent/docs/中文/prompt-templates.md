# 提示词模板

提示词模板将 Markdown 文件变成可复用的 `/` 命令。适合反复使用同一段提示词的场景，无需添加可执行逻辑或额外的配套指令。

模板可以接收参数，并显示在命令补全中。Pi 可以从个人配置、项目配置、显式路径或 Pi 包中加载模板。项目配置只在授予项目信任后加载。

## 创建模板

新建 `~/.pi/agent/prompts/review.md`：

```markdown
---
description: Review staged git changes
argument-hint: "[focus]"
---
Review the staged changes. Focus on ${1:-correctness, security, and error handling}.
```

文件名决定命令名，因此此模板通过 `/review` 调用。`description` 会显示在命令补全中。省略时，Pi 使用第一行非空内容。

`argument-hint` 可省略。必填参数用 `<angle brackets>` 标记，可选参数用 `[square brackets]` 标记。

在活动会话中添加或修改模板后，运行 `/reload`。

<a id="invoke-a-template"></a>

## 使用模板

在编辑器中输入模板命令：

```text
/review
/review concurrency
```

Pi 会在展开模板后将结果交给智能体。同名的扩展命令可以先处理输入，否则扩展会先通过 `input` 事件收到原始输入。

模板支持以下替换语法：

| 语法 | 结果 |
|---|---|
| `$1`、`$2`、… | 一个位置参数 |
| `$@` 或 `$ARGUMENTS` | 用空格连接所有参数 |
| `${1:-default}` | 第一个参数，缺失时使用默认值 |
| `${@:-default}` | 所有参数，缺失时使用默认值 |
| `${@:N}` | 从第 `N` 个位置开始的所有参数 |
| `${@:N:L}` | 从第 `N` 个位置开始的 `L` 个参数 |

参数采用类似 Shell 的引号规则。例如，`/review "API compatibility"` 传入一个含有空格的参数。引号只有出现在参数开头才会开启引用，因此 `doesn't` 中的撇号仍是普通文本，找不到配对结束引号时也会按文本处理。在带引号的参数里，反斜杠如果紧跟在同种引号之前，就会转义该引号。例如 `/review "the \"fast\" path"` 会得到 `the "fast" path`。其余反斜杠按原样保留。

<a id="choose-where-it-loads"></a>

## 添加到 Pi

请将模板放入用户或项目的提示词目录。常规提示词目录只加载直接位于目录下的 `.md` 文件。

设置和 Pi 包可以选中嵌套的 Markdown 文件。包清单可通过显式路径和 glob 模式缩小资源发现范围。参阅[设置](settings.md#resources)和 [Pi 包](packages.md)了解这些选项。

提示词模板会在编辑器中成为命令。审查项目模板后再授予项目信任。

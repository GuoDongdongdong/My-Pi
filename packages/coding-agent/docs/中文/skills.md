# 技能

技能为 Pi 提供某类工作的专项指令和配套文件。Pi 会把每个可用技能的名称和描述提供给模型，在任务需要时才加载完整指令。

如果一项工作需要比提示词模板更多的上下文，同时只需要指令和文件，可以用技能。技能可附带脚本、参考资料和其他资源。

Pi 实现了 [Agent Skills 规范](https://agentskills.io/specification)。大多数无效字段只会触发警告，Pi 仍能启动。

## 创建技能

一个技能是包含 `SKILL.md` 的目录：

```text
pdf-tools/
├── SKILL.md
├── scripts/
│   └── extract.sh
├── references/
│   └── formats.md
└── assets/
    └── template.json
```

`SKILL.md` 开头是元数据区（frontmatter），接着是直接给模型的指令：

```markdown
---
name: pdf-tools
description: Extract text and tables from PDF files. Use when reading, converting, or inspecting PDFs.
---

# PDF tools

Read `references/formats.md` before converting a document. Run scripts relative to this skill directory.
```

描述决定模型会在什么情况下考虑加载技能。写清楚技能的功能和适用场景。像“处理 PDF”这样的描述太笼统，模型难以据此选择。

引用配套文件时，使用相对于技能目录的路径。Pi 会告诉模型技能的位置，供它解析这些路径。

## 技能的加载过程

启动时，Pi 扫描已配置的技能位置，并将名称、描述和路径加入系统提示词。完整指令留待任务需要时读取。

任务匹配时，模型会读取 `SKILL.md` 并遵循其中的指令。这样，详细说明只会在需要时占用上下文。模型也可能漏掉合适的技能，需要强制加载时可用 `/skill:name`。

`/skill:name` 后的参数会附在加载的指令之后，作为用户请求送入：

```text
/skill:pdf-tools extract report.pdf
```

要让技能只通过显式命令调用，在元数据中设定 `disable-model-invocation: true`。`enableSkillCommands` [设置](settings.md)控制技能命令是否显示在交互式命令搜索中。手动输入的 `/skill:name` 命令仍然有效。

<a id="choose-where-it-loads"></a>

## 添加到 Pi

将技能放入用户或项目的技能目录。Pi 会递归发现含有 `SKILL.md` 的目录。

Pi 也支持 Agent Skills 的 `~/.agents/skills/` 和 `.agents/skills/` 位置。项目中的 `.agents/skills/` 会从工作目录向上查找，有仓库根目录时到该处为止。

Pi 接受某些独立的 Markdown 技能文件。包含 `SKILL.md` 的目录更便于在不同实现间使用，因此优先采用这种形式。其他位置参阅[设置](settings.md#resources)和 [Pi 包](packages.md)。

项目技能可以指示模型执行脚本或修改文件。对陌生技能，请先检查其指令和配套文件，再授予项目信任。

## 编写可移植的元数据

Agent Skills 规范定义了以下字段：

| 字段 | 用途 |
|---|---|
| `name` | 命令和显示名称 |
| `description` | 供模型选择技能时使用的描述 |
| `license` | 许可证名称或附带的许可证文件 |
| `compatibility` | 环境要求 |
| `metadata` | 额外的键值元数据 |
| `allowed-tools` | 实验性的预批准工具列表 |
| `disable-model-invocation` | 从模型的自动选择范围中隐藏此技能 |

名称使用小写字母、数字和连字符。连字符不能出现在开头或末尾，也不能连续出现。名称最多 64 个字符，描述最多 1024 个字符。

Pi 既不要求声明的名称和父目录一致，也不会在两者不同时发出警告。其他 Agent Skills 实现可能有这一要求，因此建议使用相同名称。

格式错误的 `SKILL.md` 和缺少描述的技能不会加载。名称冲突时，保留先发现的技能并发出警告。

## 验证与共享技能

从能够发现该技能的位置运行 Pi，然后检查启动诊断信息及 `/skill:name` 命令。在活动会话中编辑技能后，运行 `/reload`。

可以通过 [Pi 包](packages.md)用 npm 或 Git 分发一个或多个技能。将环境配置保留在技能中，在包内声明需要的运行时依赖。

示例见 [Anthropic 技能集合](https://github.com/anthropics/skills)和 [Pi 技能集合](https://github.com/badlogic/pi-skills)。

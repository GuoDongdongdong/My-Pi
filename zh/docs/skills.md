# 技能（Skills）

技能为 Pi 提供针对特定工作的专用指令和配套文件。Pi 会列出每个可用技能的名称和描述，只在任务需要时才加载完整指令。

如果某个工作流程需要比提示词模板更多的上下文，但不需要新增可执行的集成接口，就可以使用技能。除了指令，技能还可以附带脚本、参考资料和资源文件。

Pi 实现了 [Agent Skills 规范](https://agentskills.io/specification)。大多数无效字段只会触发警告，不会阻止 Pi 启动。

## 创建技能

技能是一个包含 `SKILL.md` 的目录：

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

在 `SKILL.md` 开头填写元数据（frontmatter），然后直接写明操作指令：

```markdown
---
name: pdf-tools
description: 从 PDF 文件中提取文本和表格。读取、转换或检查 PDF 时使用。
---

# PDF 工具

转换文档前，请先阅读 `references/formats.md`。运行脚本时，以此技能目录为基准解析相对路径。
```

模型根据描述判断何时应考虑加载技能。请同时说明技能能做什么，以及它适用于哪些场景。避免使用“协助处理 PDF”之类过于宽泛的描述，因为这类描述不足以帮助模型判断何时选用该技能。

引用随技能附带的文件时，请使用相对于技能目录的路径。Pi 会告诉模型技能所在的位置，以便模型解析这些路径。

## 了解技能的加载方式

启动时，Pi 会扫描配置的技能位置，并将每个技能的名称、描述和路径添加到系统提示词中，但不会添加完整指令。

当任务与某个技能匹配时，模型会读取 `SKILL.md` 并遵循其中的指令。这样，详细指令只在需要时才进入上下文。模型可能漏掉相关技能；如果需要强制加载，请使用 `/skill:name`。

`/skill:name` 后的参数会作为用户请求附加到已加载的指令之后：

```text
/skill:pdf-tools extract report.pdf
```

如果只允许通过显式命令调用某个技能，请在 frontmatter 中设置 `disable-model-invocation: true`。`enableSkillCommands` [设置](../../packages/coding-agent/docs/settings.md)控制技能命令是否出现在交互式命令列表中；手动输入的 `/skill:name` 命令仍然可以使用。

<a id="choose-where-it-loads"></a>

## 将技能添加到 Pi

将技能放在用户或项目的技能目录中。Pi 会递归查找包含 `SKILL.md` 的目录。

Pi 也支持 Agent Skills 的约定位置 `~/.agents/skills/` 和 `.agents/skills/`。对于项目中的 `.agents/skills/`，Pi 会从当前工作目录开始，沿父目录逐级查找；如果存在仓库根目录，就在该处停止。

Pi 支持部分独立的 Markdown 技能文件，但包含 `SKILL.md` 的目录形式可在不同实现之间移植，应优先使用。其他位置见[设置](../../packages/coding-agent/docs/settings.md#resources)和 [Pi 软件包](../../packages/coding-agent/docs/packages.md)。

项目技能可以指示模型运行脚本或修改文件。在信任项目之前，请检查不熟悉的技能及其配套文件。

## 编写可移植的 frontmatter

Agent Skills 规范定义了以下字段：

| 字段 | 用途 |
|---|---|
| `name` | 命令名称和显示名称 |
| `description` | 提供给模型、用于判断何时选用该技能的描述 |
| `license` | 许可证名称或随技能附带的许可证文件 |
| `compatibility` | 运行环境要求 |
| `metadata` | 附加的键值对元数据 |
| `allowed-tools` | 实验性的预先批准工具列表 |
| `disable-model-invocation` | 不让模型自动选用此技能 |

名称只能使用小写字母、数字和连字符，不能以连字符开头或结尾，也不能包含连续的连字符。名称最多 64 个字符，描述最多 1024 个字符。

Pi 不要求声明的名称与 `SKILL.md` 所在目录的名称一致，两者不一致时也不会发出警告。其他 Agent Skills 实现可能要求两者一致，因此为了便于移植，建议使用相同的名称。

格式错误的 `SKILL.md` 和缺少描述的技能不会被加载。遇到同名技能时，Pi 会保留最先发现的技能并发出警告。

## 验证和分享技能

从能够发现该技能的位置启动 Pi，然后检查启动诊断信息和 `/skill:name` 命令。如果在会话期间编辑了技能，请运行 `/reload`。

可以使用 [Pi 软件包](../../packages/coding-agent/docs/packages.md)通过 npm 或 Git 分发一个或多个技能。将环境配置放在技能内部，并在软件包中声明所需的运行时依赖。

示例见 [Anthropic 技能合集](https://github.com/anthropics/skills)和 [Pi 技能合集](https://github.com/badlogic/pi-skills)。

# Pi 包

Pi 包把扩展、技能、提示词模板和主题作为一个整体安装和分发。如果想通过 npm 或 git 分享自定义功能，或把相关资源放在一起，就可以使用 Pi 包。

包可以是普通目录，也可以是 npm 包。它可以通过约定的目录公开资源，或在 `package.json` 的 `pi` 键下声明显式路径，还可以带有自己的运行时依赖。

## 安装和管理包

从 npm、git 或本地路径安装：

```bash
pi install npm:@example/pi-tools@1.0.0
pi install git:github.com/example/pi-tools@v1
pi install ./local-package
```

`pi list` 显示已配置的包。用 `pi remove <source>` 移除包，用 `pi update --extensions` 使已安装的包与配置一致。有关所有包命令和选项，请参阅[命令行](../../packages/coding-agent/docs/cli.md#package-commands)。

如果启动时无法安装已配置的包（例如 npm 无法连接注册表），Pi 会给出警告、跳过该包的资源，并继续运行。下次启动或运行 `/reload` 时，Pi 会尝试重新安装。`pi install` 和 `pi update --extensions` 则仍会报告失败，并以非零状态退出。

个人安装记录写入 `~/.pi/agent/settings.json`。加上 `--local` 或 `-l` 可将包声明写入 `.pi/settings.json`。只有授予项目信任后，Pi 才会从这个文件读取声明。

只有在确定项目信任后，Pi 才会安装和加载项目包。包可以执行扩展代码，也可以包含指示模型运行程序的技能。安装第三方包前请检查源码；授予项目信任前请检查项目的包声明。

使用 `--extension` 或 `-e`，可以在本次运行中试用一个包，而不把它加入设置：

```bash
pi -e npm:@example/pi-tools
```

Pi 将 `-e` 加载的包缓存到 `~/.pi/agent/tmp/extensions/`，并在每次启动和 `/reload` 时检查。若 npm 注册表中有符合版本要求的新版本，Pi 会重新安装 npm 包。锁定精确版本（例如 `@1.2.3`）的包不检查。对于 git 包，Pi 会拉取并重置到远程分支或指定引用；如果引用是已检出的提交哈希，则不拉取。如果检查失败或启用了离线模式，Pi 会加载缓存副本。

## 选择来源

| 来源 | 示例 | 行为 |
|---|---|---|
| npm | `npm:@example/pi-tools@1.0.0` | 安装到 Pi 的 npm 目录下 |
| git | `git:github.com/example/pi-tools@v1` | 克隆，并使检出内容与选定的引用一致 |
| URL | `https://github.com/example/pi-tools` | 按 git 来源处理 |
| 本地 | `./pi-tools` | 从解析出的路径直接加载，不复制 |

指定版本的 npm 包会锁定到该版本。Git 标签和提交也会锁定；更新包会调整检出内容，但不会更改配置的引用。

相对的本地路径以所在的设置文件为基准解析。文件路径会加载单个扩展；目录则遵循常规的包发现规则。

## 创建包

最简单的包使用约定目录：

```text
my-pi-package/
├── package.json
├── extensions/
├── skills/
├── prompts/
└── themes/
```

没有 `pi` 清单时，Pi 会从这些目录查找 TypeScript 和 JavaScript 扩展、技能目录、Markdown 提示词和 JSON 主题。

如果资源位于别处或需要筛选，请使用显式清单：

```json
{
  "name": "my-pi-package",
  "keywords": ["pi-package"],
  "pi": {
    "extensions": ["./src/extension.ts"],
    "skills": ["./resources/skills"],
    "prompts": ["./resources/prompts/*.md"],
    "themes": ["./resources/themes/*.json"]
  }
}
```

路径相对于包根目录。数组支持通配模式和排除项。如果通配遍历找不到以点开头的资源根目录或符号链接，请直接列出相应路径。

`pi-package` 关键字让 npm 包可以在 [Pi 包库](https://pi.dev/packages)中被发现。可选字段 `pi.image` 和 `pi.video` 可添加预览。

## 显示变更日志

包更新后，Pi 可以显示变更。下次重新启动时，Pi 会读取包的变更日志，并在 “Extension Updates” 下显示比上次看到的版本更新的条目，与 Pi 自己的变更日志处理方式相同。首次发现某个包时，Pi 只记录版本，不显示条目。

该功能只适用于加载了至少一个扩展的包。仅提供技能、提示词模板或主题的包不会显示变更日志。

Pi 默认读取包根目录中的 `CHANGELOG.md`。可将 `pi.changelogPath` 指向包内另一个文件，或设为 `""` 禁用变更日志：

```json
{
  "name": "my-pi-package",
  "version": "1.2.0",
  "pi": {
    "changelogPath": "./docs/CHANGELOG.md"
  }
}
```

版本标题使用与 Pi 变更日志相同的格式，例如 `## [1.2.0]` 或 `## 1.2.0 - 2026-01-01`。条目与 `package.json` 中的 `version` 字段匹配，因此只有这个字段变大时，git 包才会显示变更日志。`collapseChangelog` 可将这一部分缩减为每个包一行，例如 `Updated my-pi-package to v1.2.0.`。与 Pi 自己的变更日志不同，`/changelog` 不显示包的变更日志；需要详情时，请读取包的变更日志文件或访问其仓库。

## 声明依赖

将扩展导入的运行时包放入 `dependencies`。Pi 安装 npm 或 git 来源的包时，会安装该包的依赖。

Pi 为扩展和技能提供以下包：

- `@earendil-works/pi-ai`
- `@earendil-works/pi-agent-core`
- `@earendil-works/pi-coding-agent`
- `@earendil-works/pi-tui`
- `typebox`

在 `peerDependencies` 中用 `"*"` 版本范围声明上述宿主提供的包，不要将它们打包。当 Pi 用 npm、pnpm 或 Bun 安装受管理的 npm 包和 git 包时，会禁用自动安装对等依赖。本地包不会被安装或修改，其依赖树由包作者管理。

不要在 `dependencies` 中列出宿主提供的包。独立的物理副本可能避开 Pi 对已编译 ESM 的扩展模块映射，造成类、注册表和初始化工作重复。Pi 检测到这种清单配置时会报告扩展警告。用作依赖的其他 Pi 包必须包含在发布的归档中，并通过它们在 `node_modules` 下的资源路径引用。

已安装的包使用各自独立的模块根目录。不要依赖两个包共享某个依赖实例，也不要假定某个包能解析另一个包未在自身清单中声明的依赖。

## 选择包资源

在设置中使用对象形式，可以缩小包资源的加载范围：

```json
{
  "packages": [
    {
      "source": "npm:@example/pi-tools",
      "extensions": ["extensions/*.ts", "!extensions/legacy.ts"],
      "skills": [],
      "prompts": ["prompts/review.md"]
    }
  ]
}
```

对每种资源类型：

- 不写属性，加载包允许的全部资源。
- 用 `[]` 禁止加载该类型的任何资源。
- 用 `!pattern` 排除通配匹配项。
- 用 `+path` 选入一个允许的精确路径。
- 用 `-path` 排除一个精确路径。

筛选条件只会缩小包清单的范围，不能公开包本身未声明的资源。

运行 `pi config` 启用或禁用已发现的资源和 Pi 的内置扩展。它默认从个人配置开始，按 Tab 切换作用域，或运行 `pi config --local` 直接从项目覆盖项开始。

## 了解作用域和包标识

同一个包可以同时出现在个人设置和项目设置中。项目条目通常替换个人条目。设为 `autoload: false` 时，项目条目会在个人包的筛选条件上做增量修改，而不是替换个人条目。

Pi 按包名识别 npm 包，按不含引用的仓库 URL 识别 git 包，按解析后的绝对路径识别本地包。这样可以防止同一个包因声明方式不同而被重复加载。

打包之前，可参考[扩展](../../packages/coding-agent/docs/extensions.md)、[技能](skills.md)、[提示词模板](prompt-templates.md)和[主题](themes.md)设计各类资源。

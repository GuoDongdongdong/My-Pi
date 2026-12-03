# 配置 Shell 命令

Pi 会为每条 Bash 命令启动一个独立的非交互式 Shell 进程。非交互式 Bash 默认不会展开别名，通常也不会加载与交互式终端相同的启动文件。

用 `shellPath` 选择 Bash 可执行文件，用 `shellCommandPrefix` 在每条命令之前执行初始化操作。

## Pi 使用的 Shell

| 命令来源 | 使用的 Shell |
|---|---|
| 模型调用内置 `bash` 工具 | Pi 解析得到的 Bash 可执行文件 |
| 手动输入 `!command` 或 `!!command` | 同一个 Bash 可执行文件 |
| 模型调用可选的 `powershell` 工具 | PowerShell 7（`pwsh.exe`）或 Windows PowerShell |
| 扩展提供或替换 Shell 工具 | 由该扩展实现的操作决定 |

Pi 通常使用 `bash -c` 调用 Bash。在 Unix 上优先使用 `/bin/bash`，其次查找 `PATH` 中的 `bash`。如果找不到 Bash，则使用 `sh`。原生 Windows 依次检查配置的路径、Git Bash 和 `PATH` 中的 `bash.exe`。

## 选择 Bash 可执行文件

要指定 Bash 可执行文件，在 `~/.pi/agent/settings.json` 中设置 `shellPath`：

```json
{
  "shellPath": "~/.local/bin/bash"
}
```

在 Windows 上使用正斜杠或转义反斜杠：

```json
{
  "shellPath": "C:\\cygwin64\\bin\\bash.exe"
}
```

修改后运行 `/reload`。原生 Windows 的默认值见[在 Windows 上运行 Pi](windows.md)。

## 在每条 Bash 命令前执行初始化

使用 `shellCommandPrefix` 将初始化命令加到内置 `bash` 工具执行的命令和用户输入的 `!` 或 `!!` 命令之前：

```json
{
  "shellCommandPrefix": "export CI=1"
}
```

Pi 用换行符连接前缀和请求的命令。每次执行命令时都会重新运行前缀，因此应保持执行快速且无需交互输入。

## 启用 Bash 别名

把 Pi 所需的别名保存在与 Bash 兼容的文件中，便于单独加载。

创建 `~/.bash_aliases`：

```bash
alias ll='ls -la'
alias gs='git status --short'
```

然后配置 Pi 启用别名展开并加载该文件：

```json
{
  "shellCommandPrefix": "shopt -s expand_aliases\nsource ~/.bash_aliases"
}
```

运行 `/reload`，然后在 Pi 中验证别名：

```text
!ll
```

输出的列表应与 `ls -la` 相同。

别名必须使用兼容 Bash 的语法。不要直接在 Bash 中加载任意 `.zshrc`，因为 zsh 的选项、函数和插件可能无法解析或正常运行。

## 故障排查

### 前缀对 `!` 有效，但对扩展工具无效

`shellCommandPrefix` 仅配置 Pi 内置的 Bash 执行方式。替换 `bash` 工具或提供自己 Shell 操作的扩展，有各自的配置机制。请查阅该扩展的文档。

### 找不到 `shopt`

Pi 已回退到 `sh`，或 `shellPath` 指向其他 Shell。使用 `shopt` 等 Bash 专有命令前，请先安装 Bash 或将 `shellPath` 指向 Bash 可执行文件。

### 初始化命令等待输入

从 `shellCommandPrefix` 中移除需要交互的命令。Pi 会在每条 Bash 命令之前，在非交互进程中运行前缀。

完整的选项定义见 [Shell 设置](settings.md#shell)。

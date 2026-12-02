# 配置 shell 命令

Pi 为每条 Bash 命令启动一个独立的非交互式 shell 进程。非交互式 Bash 默认不展开别名，通常也不会加载与交互式终端相同的启动文件。

用 `shellPath` 选择 Bash 可执行文件，用 `shellCommandPrefix` 在每条命令前执行初始化操作。

## 确认 Pi 使用哪个 shell

| 命令来源 | 使用的 shell |
|---|---|
| 模型调用内置 `bash` 工具 | Pi 找到的 Bash 可执行文件 |
| 你输入 `!command` 或 `!!command` | 同一个 Bash 可执行文件 |
| 模型调用可选的 `powershell` 工具 | PowerShell 7（`pwsh.exe`）或 Windows PowerShell |
| 扩展提供或替换 shell 工具 | 由该扩展实现的操作决定 |

Pi 通常用 `bash -c` 调用 Bash。在 Unix 系统上，Pi 依次尝试 `/bin/bash`、`PATH` 中的 `bash`，都没有时使用 `sh`。在原生 Windows 上，Pi 先检查配置的路径，再查找 Git Bash，最后查找 `PATH` 上的 `bash.exe`。

## 选择 Bash 可执行文件

要让 Pi 使用指定的可执行文件，请在 `~/.pi/agent/settings.json` 中设置 `shellPath`：

```json
{
  "shellPath": "~/.local/bin/bash"
}
```

在 Windows 上，使用正斜杠，或者转义反斜杠：

```json
{
  "shellPath": "C:\\cygwin64\\bin\\bash.exe"
}
```

更改设置后运行 `/reload`。原生 Windows 上的默认行为见[在 Windows 上运行 Pi](windows.md)。

## 在每条 Bash 命令前执行初始化

设置 `shellCommandPrefix`，可在内置 `bash` 工具和手动输入的 `!` 或 `!!` 命令前添加 shell 初始化操作：

```json
{
  "shellCommandPrefix": "export CI=1"
}
```

Pi 用换行符连接前缀和要执行的命令。每条命令都会重新执行前缀，因此应确保初始化足够快，且不会要求用户输入。

## 启用 Bash 别名

将 Pi 需要的别名存放在兼容 Bash 的文件中，不要让它读取整份交互式 shell 配置。

创建 `~/.bash_aliases`：

```bash
alias ll='ls -la'
alias gs='git status --short'
```

接着配置 Pi，使 Bash 展开别名并加载该文件：

```json
{
  "shellCommandPrefix": "shopt -s expand_aliases\nsource ~/.bash_aliases"
}
```

运行 `/reload`，然后在 Pi 中验证别名：

```text
!ll
```

该命令应输出与 `ls -la` 相同的列表。

别名必须采用与 Bash 兼容的语法。不要在 Bash 中随意用 `source` 加载 `.zshrc`：其中的 zsh 选项、函数和插件可能无法正确解析或运行。

## 排查问题

### 前缀对 `!` 生效，但对扩展工具无效

`shellCommandPrefix` 只配置 Pi 内置的 Bash 执行方式。替换 `bash` 工具或提供自己的 shell 操作的扩展，自行控制初始化过程。请查看该扩展的文档。

### 找不到 `shopt`

Pi 已回退到 `sh`，或 `shellPath` 指向的不是 Bash。使用 `shopt` 等 Bash 专用初始化命令前，请安装 Bash 或将 `shellPath` 设为 Bash 可执行文件。

### 初始化命令等待输入

从 `shellCommandPrefix` 中删除交互式命令。该前缀在每条 Bash 命令之前于非交互式进程中执行。

完整定义见 [Shell 设置](settings.md#shell)。

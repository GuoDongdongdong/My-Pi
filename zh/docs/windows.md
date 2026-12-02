# 在 Windows 上运行 Pi

Pi 可以作为原生 Windows 进程运行，也可以在 Windows Subsystem for Linux（WSL）中运行。原生 Windows 默认使用 Git Bash 执行 Bash 命令，也可以让模型调用 PowerShell。在 WSL 中运行的 Pi 则使用 Linux 环境及其中安装的 Bash。

按照[快速入门](quickstart.md)安装 Pi 并完成认证，再参照本页选择和配置命令环境。

## 选择原生 Windows 或 WSL

| 环境 | 命令环境 | 适用场景 |
|---|---|---|
| 原生 Windows + Git Bash | 内置 `bash` 工具和 `!` 命令使用 Git Bash | 文件和开发工具主要在 Windows 上 |
| 原生 Windows + `powershell` 工具 | 模型调用工具时使用 PowerShell；`!` 命令仍可使用 Bash | 任务依赖 PowerShell 模块或 Windows 原生命令 |
| WSL | 使用选定 WSL 发行版中的 Linux Bash 和工具 | 文件和工具链已经在 Linux 或 WSL 中 |

## 在原生 Windows 上使用 Git Bash

大多数原生 Windows 用户只需安装 [Git for Windows](https://git-scm.com/download/win)。

Pi 按以下顺序查找 Bash：

1. `~/.pi/agent/settings.json` 中的 `shellPath`
2. `%ProgramFiles%\Git\bin\bash.exe` 下的 Git Bash
3. `%ProgramFiles(x86)%\Git\bin\bash.exe` 下的 Git Bash
4. `PATH` 中的 `bash.exe`，包括 Cygwin、MSYS2 或旧版 WSL Bash

启动 Pi 并输入以下命令，验证 shell 是否正常工作：

```text
!printf 'Bash is working\n'
```

如果 Pi 找不到 Bash，会报告检查过的位置。请安装 Git for Windows，把其他 Bash 可执行文件放到 `PATH` 中，或配置 `shellPath`。

## 让模型使用 PowerShell

可选的 `powershell` 工具优先使用 `pwsh.exe` 执行命令，不可用时回退到 Windows PowerShell。它使用 `-NoProfile -NonInteractive -ExecutionPolicy Bypass` 启动 PowerShell。管理员强制实施的执行策略仍可能优先生效。

Pi 按以下顺序查找 PowerShell：

1. `PATH` 中的 `pwsh.exe`
2. `%ProgramFiles%\PowerShell\7\pwsh.exe`
3. `PATH` 中的 `powershell.exe`
4. `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`

要把提供给模型的 `bash` 工具替换为 `powershell`，在 `~/.pi/agent/settings.json` 中添加：

```json
{
  "defaultTools": ["read", "powershell", "edit", "write"]
}
```

也可以使用 `["-bash", "+powershell"]` 达到相同目的，同时保留已经配置的其他默认工具。

重启 Pi，让它执行一条无害的 PowerShell 命令。编辑器中的 `!` 和 `!!` 命令仍使用 Bash。`powershell` 工具只在 Pi 作为原生 Windows 进程运行时可用。

其他工具组合见[设置](settings.md#tools)。

## WSL

Windows 上的 WSL 路径转换，以及 WSL 中额外的 Git 分支轮询，仅识别 `/mnt/<drive>`，不识别自定义挂载根目录。

从 Windows 使用旧版 WSL `bash.exe` 启动程序时，Pi 通过标准输入发送命令，以避免命令行引号解析问题。

## 使用自定义 Bash 可执行文件

如果 Bash 安装在 Pi 无法自动发现的位置，请设置 `shellPath`：

```json
{
  "shellPath": "C:\\cygwin64\\bin\\bash.exe"
}
```

JSON 用反斜杠引入转义序列。编写带反斜杠的 Windows 路径时，每个反斜杠都要写两次，如上例所示。

命令前缀、别名和完整的 shell 查找规则见[配置 shell 命令](shell-aliases.md)。

## 选择终端

Windows 终端通过控制台主机（conhost）运行 Pi。一些终端自带新版 conhost，另一些使用 Windows 内置的旧版，其中有影响 Pi 的缺陷。

推荐使用 [Windows Terminal](https://aka.ms/terminal)。它始终随附新版 conhost，Pi 在其中经过的测试也最充分。

最后更新：2026 年 10 月。

| 终端 | Conhost | 状态 |
|---|---|---|
| [Windows Terminal](https://aka.ms/terminal) | 随附新版 | 推荐 |
| [VS Code](https://code.visualstudio.com)、[Tabby](https://tabby.sh)、[WezTerm](https://wezterm.org) nightly | 随附新版 | 可用 |
| [Alacritty](https://alacritty.org) | 使用内置版，除非 `alacritty.exe` 同目录有来自 Windows Terminal 的 `conpty.dll` 和 `OpenConsole.exe` | 只有这两个文件存在时才可用 |
| WezTerm 20240203 及更早版本 | 随附旧版 | [已知问题](#known-issues) |
| 经典控制台（不通过 Windows Terminal 的 `cmd.exe` 或 PowerShell）、mintty（Git Bash）、ConEmu、Cmder、[Hyper](https://hyper.is)、Windows OpenSSH | 内置版 | [已知问题](#known-issues) |

## 配置 Windows Terminal

Windows Terminal 会占用或改写部分带修饰键的输入。参阅[终端设置中的 Windows Terminal](terminal-setup.md#windows-terminal)配置 `Shift+Enter` 和 `Alt+Enter`，并在[快捷键](keybindings.md)中查看 Pi 在 Windows 和 WSL 上的默认快捷键。

<a id="known-issues"></a>

## 已知问题

这些问题来自 conhost。微软已在源码中修复这些问题，但尚未宣布 Windows 内置的 conhost 何时会包含修复。

| 问题 | 影响范围 | 解决办法 |
|---|---|---|
| 从全屏切换到常规模式，或在全屏模式下按 `Ctrl+G`，会导致会话崩溃（[#9186](https://github.com/earendil-works/pi/issues/9186)、[microsoft/terminal#17515](https://github.com/microsoft/terminal/issues/17515)） | 内置 conhost | 使用自带新版 conhost 的终端，或用 `--tui-mode regular` 启动 Pi |
| 输入框中出现 `;0;rgb:0000/0000/0000` 等文本，并且 BEL 会打开外部编辑器（[#10256](https://github.com/earendil-works/pi/issues/10256)） | 其他终端背后的内置 conhost，例如 mintty、Windows OpenSSH | 使用自带新版 conhost 的终端 |
| 输入框中出现 `79` 或 `55` 等片段（[#10717](https://github.com/earendil-works/pi/issues/10717)） | WezTerm 20240203 | 使用 WezTerm nightly |
| 常规模式下，每次按键都在新的一行重绘输入内容（[#6300](https://github.com/earendil-works/pi/issues/6300)） | 内置 conhost、经典控制台 | 使用全屏模式（默认），或使用自带新版 conhost 的终端 |

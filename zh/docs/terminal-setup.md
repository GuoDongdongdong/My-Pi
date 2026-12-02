# 配置终端

大多数现代终端无须额外配置就能使用 Pi。如果组合键、滚动、链接、图像、颜色或输入法（IME）窗口的位置不符合预期，请参阅本页。

Pi 使用扩展按键协议，以便终端区分 `Shift+Enter`、`Alt+Enter` 等组合键和普通的 `Enter`。终端代理、复用器和 IDE 内置终端可能会更改或丢弃这些信息。

## 排查问题

| 现象 | 先参阅 |
|---|---|
| `Shift+Enter` 提交文本，而不是插入换行 | 下文对应的终端章节；如果使用 tmux，参阅[在 tmux 中运行 Pi](tmux.md) |
| `Alt+Enter` 无法将后续消息加入队列 | [WezTerm](#wezterm)、[Alacritty](#alacritty) 或 [Windows Terminal](#windows-terminal) |
| 全屏滚动异常缓慢 | [iTerm2](#iterm2) |
| 链接可用，但悬停时没有预览 | [Ghostty](#ghostty) |
| 无法检测行内图像或颜色支持 | [覆盖自动检测的功能](#override-detected-capabilities) |
| 输入法候选窗口位置不对 | [WezTerm](#wezterm) 或 [IntelliJ IDEA](#intellij-idea-integrated-terminal) |
| 组合键仅在 tmux 内失效 | [在 tmux 中运行 Pi](tmux.md) |

使用 `/hotkeys` 查看 Pi 当前生效的快捷键。如需更改，参阅[快捷键](keybindings.md)。

## Kitty

Kitty 不需要额外配置就支持所需的键盘协议。

## iTerm2

普通终端模式无须额外配置。

### 修复全屏滚动缓慢的问题

在全屏模式下，Pi 管理可视区域，因此 iTerm2 会发送鼠标滚轮事件，而不是滚动终端原生历史。即使快速滑动触控板，每次也可能只滚动约一行。

要更改这一行为：

1. 打开 **iTerm2 > Settings > Advanced**。
2. 搜索 **Trackpad scrolls fast?**。
3. 将其设为 **No**。

该设置对整个 iTerm2 生效，也可能改变原生触控板滚动行为。相关问题见 [iTerm2 issue 9619](https://gitlab.com/gnachman/iterm2/-/work_items/9619)。

## Apple Terminal

在终端支持时，Pi 会启用增强按键报告。如果 Terminal.app 按下 `Shift+Enter` 仍只发送普通 Return 或 `ESC` + Return，Pi 会读取本机 macOS 修饰键状态，将它处理为 `Shift+Enter`。如果未按住 Shift，`ESC` + Return 仍按 `Alt+Enter` 处理。

此回退机制仅在 Pi 和 Terminal.app 运行于同一台 Mac 时生效。如果通过 SSH 在另一台机器上运行 Pi，它无法读取本机修饰键状态。

## Ghostty

如果 `Alt+Backspace` 不生效，在 Ghostty 配置中添加以下映射：

```text
keybind = alt+backspace=text:\x1b\x7f
```

配置文件在 macOS 上是 `~/Library/Application Support/com.mitchellh.ghostty/config`，在 Linux 上是 `~/.config/ghostty/config`。

旧版 Claude Code 的配置可能包含：

```text
keybind = shift+enter=text:\n
```

这会发送原始换行符，Pi 无法将其与 `Ctrl+J` 区分。如果仅为了旧版 Claude Code 才添加这条映射，请删除它。Pi 已将 `Ctrl+J` 绑定为换行的替代键，因此这条映射看似有效，却仍会阻止 Pi 和 tmux 收到真正的 `Shift+Enter` 事件。

### 在全屏模式中打开链接

全屏模式下仍可点击链接。但 Pi 接管鼠标输入时，Ghostty 不会显示通常的悬停下划线或 URL 预览。要使用 Ghostty 原生的链接处理功能，在 macOS 上按住 `Shift+Command`，在 Linux 上按住 `Shift+Ctrl`。

## WezTerm

WezTerm 通常通过 xterm 扩展按键报告 `Shift+Enter`。要显式启用 Kitty 键盘协议，请创建 `~/.wezterm.lua`：

```lua
local wezterm = require 'wezterm'
local config = wezterm.config_builder()
config.enable_kitty_keyboard = true
return config
```

### 在 macOS 上转发 Alt+Enter

在 macOS 上，WezTerm 默认把 `Option+Enter` 绑定为全屏切换。要用它向 Pi 排队发送后续消息，请将以下条目加入 `config.keys` 表：

```lua
{
  key = 'Enter',
  mods = 'ALT',
  action = wezterm.action.SendString('\x1b[13;3u'),
}
```

完整的最小配置如下：

```lua
local wezterm = require 'wezterm'
local config = wezterm.config_builder()
config.keys = {
  {
    key = 'Enter',
    mods = 'ALT',
    action = wezterm.action.SendString('\x1b[13;3u'),
  },
}
return config
```

### 在 WSL 中定位输入法候选窗口

如果 WSL 中的中日韩输入法候选窗口没有跟随 Pi 的文本光标，请显示硬件光标：

```bash
export PI_HARDWARE_CURSOR=1
pi
```

也可以在 Pi 设置中将 `showHardwareCursor` 设为 `true`。

## Alacritty

Alacritty 通常可以报告 `Shift+Enter`。在 macOS 上，`Option+Enter` 可能被当成普通的 `Enter`。将以下内容加入 `~/.config/alacritty/alacritty.toml`，把该按键转发给 Pi：

```toml
[[keyboard.bindings]]
key = "Enter"
mods = "Alt"
chars = "\u001b[13;3u"
```

更改文件后重启 Alacritty。

## VS Code 集成终端

VS Code 1.109.5 和更新版本默认在集成终端中启用 Kitty 键盘协议。

对于早期版本，在 `keybindings.json` 中添加 `Shift+Enter` 终端绑定：

```json
{
  "key": "shift+enter",
  "command": "workbench.action.terminal.sendSequence",
  "args": { "text": "\u001b[13;2u" },
  "when": "terminalFocus"
}
```

用户的 `keybindings.json` 文件通常位于：

- macOS：`~/Library/Application Support/Code/User/keybindings.json`
- Linux：`~/.config/Code/User/keybindings.json`
- Windows：`%APPDATA%\\Code\\User\\keybindings.json`

## Zed 集成终端

在 Zed 的 `keymap.json` 中添加以下绑定：

```json
{
  "context": "Terminal",
  "bindings": {
    "shift-enter": ["terminal::SendText", "\u001b[13;2u"],
    "ctrl--": ["terminal::SendText", "\u001b[45;5u"],
    "ctrl-alt-]": ["terminal::SendText", "\u001b[93;7u"]
  }
}
```

## Windows Terminal

Windows Terminal 使用 Pi 在 Windows 和 WSL 上的默认快捷键。完整列表见[快捷键](keybindings.md)。

### 转发 Shift+Enter

Pi 在 Windows 上原生运行时会检查本机 Shift 键状态。按住 Shift 时，它会将普通 Return 或 `ESC` + Return 视为 `Shift+Enter`。这种回退机制在 WSL 或 SSH 中无效。若 `Shift+Enter` 仍会提交文本，请显式转发它。

使用 `Ctrl+Shift+,` 或 **Settings > Open JSON file** 打开 Windows Terminal 的 `settings.json`。把以下对象加入 `actions` 数组：

```json
{
  "command": { "action": "sendInput", "input": "\u001b[13;2u" },
  "keys": "shift+enter"
}
```

彻底关闭 Windows Terminal 再重新打开，然后确认在 Pi 中按 `Shift+Enter` 会插入换行。

### 用 Alt+Enter 发送后续消息

Windows Terminal 默认把 `Alt+Enter` 绑定为全屏切换。因此，Pi 在 Windows 和 WSL 上默认用 `Ctrl+Q` 发送后续消息。

如果要改用 `Alt+Enter`，请配置 Windows Terminal 转发这个组合键，然后在 Pi 的 `keybindings.json` 中把 `app.message.followUp` 绑定到 `alt+enter`。参阅[快捷键](keybindings.md#assign-keybindings)。

## xfce4-terminal 和 Terminator

这两个终端无法可靠区分带修饰键的 Enter 和普通的 `Enter`，因此 `Ctrl+Enter`、`Shift+Enter` 等自定义绑定可能不生效。

需要这些快捷键时，请选用支持现代扩展按键协议的终端，例如 Kitty、Ghostty、WezTerm、iTerm2、Windows Terminal 或兼容的 Alacritty 构建版本。

<a id="intellij-idea-integrated-terminal"></a>

## IntelliJ IDEA 集成终端

IntelliJ IDEA 内置终端无法可靠区分 `Shift+Enter` 和普通的 `Enter`。使用 `Ctrl+J` 换行，或在支持现代扩展按键协议的终端中运行 Pi。

如果输入法候选窗口没有跟随文本光标，请显示硬件光标：

```bash
export PI_HARDWARE_CURSOR=1
pi
```

<a id="override-detected-capabilities"></a>

## 覆盖自动检测的功能

Pi 自动检测终端是否支持 OSC 8 超链接、行内图像协议和真彩色。终端代理或复用器可能会使检测结果不准确。

| 功能 | 环境变量 | 设置 |
|---|---|---|
| 超链接 | `PI_HYPERLINKS=1\|0\|auto` | `terminal.hyperlinks: true\|false\|"auto"` |
| 行内图像 | `PI_IMAGE_PROTOCOL=kitty\|iterm2\|none\|auto` | `terminal.images: "kitty"\|"iterm2"\|false\|"auto"` |
| 真彩色 | `PI_TRUE_COLOR=1\|0\|auto` | `terminal.trueColor: true\|false\|"auto"` |

设置优先于环境变量。不设值或使用 `auto` 会保留自动检测。

只有在终端路径上的每一环都支持某项功能时，才强制启用它。不受支持的转义序列可能导致显示错乱。取值定义见[环境变量](environment-variables.md#pi-process-configuration)和[设置](settings.md)。

<a id="program-status"></a>

## 程序状态

Pi 使用[程序状态协议（OSC 7501）](https://www.superlogical.com/rex/docs/build/program-status)报告状态，让终端和智能体仪表板能够显示 Pi 正在工作、等待用户、已完成或已失败：

| 状态 | 何时报告 |
|---|---|
| `working` | 智能体正在运行或正在压缩上下文。消息内容为会话名称。 |
| `blocked` | 扩展对话框或登录流程正在等待用户。消息内容为对话框标题。 |
| `done` | 一次运行已结束。消息内容为会话名称。 |
| `error` | 一次运行以错误结束，且不会重试。消息内容为错误的第一行。 |
| `idle` | Pi 已启动，或用户取消了本次运行。 |

报告不会包含提示词或模型输出。只有终端答复支持该协议的查询后，Pi 才会发送报告；tmux 和 screen 不会转发这些报告。设置 `PI_PROGRAM_STATUS=1` 可跳过查询直接报告，设置 `PI_PROGRAM_STATUS=0` 可关闭报告。

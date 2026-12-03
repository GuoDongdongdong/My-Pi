# 在 tmux 中运行 Pi

Pi 可以在 tmux 中运行。tmux 可能把 `Shift+Enter`、`Ctrl+Enter` 和普通的 `Enter` 报告为同一个按键。启用扩展按键后，Pi 就能区分它们。

## 检查 tmux 版本

```bash
tmux -V
```

tmux 3.5 或更新版本请用下面推荐的 CSI-u 配置。tmux 3.2 至 3.4 请使用对应的旧版配置。

## 在 tmux 3.5 或更新版本中启用扩展按键

在 `~/.tmux.conf` 中添加：

```tmux
set -g extended-keys on
set -g extended-keys-format csi-u
```

终端无法直接提供 Kitty 键盘协议时，Pi 会请求报告扩展按键。CSI-u 是通过 tmux 转发带修饰键组合时最可靠的格式。

## 重启 tmux

配置应用于 tmux 服务器。要确保配置生效，关闭会话并重新启动服务器。

如果选择通过命令行停止服务器，请先保存工作。以下命令会终止该服务器管理的所有会话：

```bash
tmux kill-server
tmux
```

## 验证组合键

在新的 tmux 会话中启动 Pi，检查以下行为：

1. `Shift+Enter` 在编辑器中插入新行。
2. `Enter` 提交提示词。
3. macOS 和 Linux 上，`Alt+Enter` 将后续消息加入队列。Windows 和 WSL 默认使用 `Ctrl+Q`。

如果这些组合键仍表现得像普通的 `Enter`，检查 tmux 外部的终端能否报告组合键。参阅[配置终端](terminal-setup.md)。

## 使用 tmux 3.2 至 3.4

这些版本支持扩展按键，但不支持 `extended-keys-format csi-u`。只添加下面这条：

```tmux
set -g extended-keys on
```

Pi 支持这些版本使用的 xterm `modifyOtherKeys` 格式。重启 tmux 并重新验证按键。

对于更旧的版本，请升级 tmux，或者在 tmux 外使用 Pi，以便使用 Enter 组合键。

## 已知问题

| 问题 | 受影响版本 | 解决方法 |
|---|---|---|
| 启动时编辑器里出现 `c0c/0c0c/0c0c` 等文本（[tmux#4749](https://github.com/tmux/tmux/issues/4749)） | tmux 3.6 | 升级 tmux。更换 Pi 主题无法解决此问题。 |

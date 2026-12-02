# 在 tmux 中运行 Pi

Pi 可以在 tmux 中运行，但 tmux 可能把 `Shift+Enter`、`Ctrl+Enter` 和普通的 `Enter` 都报告成同一个键。启用扩展按键后，Pi 才能区分它们。

## 检查 tmux 版本

```bash
tmux -V
```

如果使用 tmux 3.5 或更新版本，请使用下文推荐的 CSI-u 配置。如果使用 tmux 3.2 至 3.4，请采用旧版本配置。

## 在 tmux 3.5 或更新版本中启用扩展按键

将以下内容添加到 `~/.tmux.conf`：

```tmux
set -g extended-keys on
set -g extended-keys-format csi-u
```

如果终端没有直接提供 Kitty 键盘协议，Pi 会请求报告扩展按键。CSI-u 是通过 tmux 转发带修饰键的按键时最可靠的格式。

## 重启 tmux

配置应用于 tmux 服务器。要确保配置生效，请关闭 tmux 会话，再启动新的服务器。

如果要通过命令行停止服务器，请先保存工作。以下命令会终止该服务器管理的所有会话：

```bash
tmux kill-server
tmux
```

## 验证带修饰键的按键

在新的 tmux 会话中启动 Pi，并检查：

1. `Shift+Enter` 在编辑器中插入换行。
2. `Enter` 发送提示词。
3. 在 macOS 和 Linux 上，`Alt+Enter` 将后续消息加入队列。Windows 和 WSL 默认使用 `Ctrl+Q`。

如果这些按键的表现仍与普通的 `Enter` 相同，请确认 tmux 外部的终端能够报告带修饰键的按键。参阅[配置终端](terminal-setup.md)。

## 使用 tmux 3.2 至 3.4

这些版本支持扩展按键，但不支持 `extended-keys-format csi-u`。只需添加：

```tmux
set -g extended-keys on
```

Pi 支持这些版本使用的 xterm `modifyOtherKeys` 格式。重启 tmux 后，重复上述验证步骤。

如果版本更旧，请升级 tmux，或在 tmux 外部运行 Pi，而不要依赖带修饰键的 Enter 快捷键。

## 已知问题

| 问题 | 受影响版本 | 解决办法 |
|---|---|---|
| 启动时编辑器中出现 `c0c/0c0c/0c0c` 等文本（[tmux#4749](https://github.com/tmux/tmux/issues/4749)） | tmux 3.6 | 升级 tmux。更换 Pi 主题无效。 |

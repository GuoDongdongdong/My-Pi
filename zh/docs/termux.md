# 在 Android 上通过 Termux 运行 Pi

Pi 可以借助 [Termux](https://termux.dev/) 在 Android 上运行。Termux 是终端模拟器，也提供 Linux 环境。Pi 支持文本输入、文件工具和 shell 命令。借助 Termux:API，Pi 可以通过 Android 剪贴板复制和粘贴文本。不支持粘贴剪贴板中的图像。

## 开始前

从 [GitHub 或 F-Droid](https://github.com/termux/termux-app#installation) 安装 Termux。不要使用已弃用的 Google Play 版本。

[Termux:API](https://github.com/termux/termux-api#installation) 是可选的。只有需要让 Pi 复制或粘贴 Android 剪贴板文本，或让 shell 命令访问 Android 设备 API 时才需要安装。

## 安装 Pi

1. 更新 Termux 软件包：

   ```bash
   pkg update && pkg upgrade
   ```

2. 安装 Node.js 和 Git：

   ```bash
   pkg install nodejs git
   ```

3. 安装 Pi：

   ```bash
   npm install -g --ignore-scripts @earendil-works/pi-coding-agent
   ```

4. 验证安装：

   ```bash
   pi --version
   ```

5. 打开要工作的目录并启动 Pi：

   ```bash
   cd /path/to/working-folder
   pi
   ```

接着按照[快速入门](quickstart.md#3-choose-a-model)连接模型并执行第一个任务。

## 访问 Android 共享存储

Termux 需要获得授权才能访问 Android 共享存储。运行一次：

```bash
termux-setup-storage
```

授权后，可以通过 `/storage/emulated/0` 或 Termux 在 `~/storage/` 下创建的链接访问 Android 共享存储。

只有确实需要让 Pi 访问这些文件时，才授予该权限。在 Termux 中运行的命令和工具拥有与 Termux 进程相同的存储权限。

## 使用剪贴板命令

Pi 用 `termux-clipboard-set` 复制文本，在使用剪贴板粘贴快捷键时用 `termux-clipboard-get` 读取文本。Shell 命令也可以直接调用这两个命令。请安装 Termux:API 应用及其命令行软件包：

```bash
pkg install termux-api
```

验证集成：

```bash
printf 'Pi clipboard test' | termux-clipboard-set
termux-clipboard-get
```

第二条命令应输出 `Pi clipboard test`。

Termux 剪贴板 API 只支持文本。Pi 的剪贴板粘贴快捷键可以把这些文本插入编辑器，但无法附加剪贴板图像。

## 添加 Termux 专用指令

Pi 能检测到自己正运行在 Termux 中，但无法推断你希望它如何与 Android 交互。只把与你的工作有关的环境信息添加到 `~/.pi/agent/AGENTS.md`：

````markdown
# Termux 环境

- Pi 在 Android 上通过 Termux 运行。
- Android 共享存储位于 `/storage/emulated/0`。
- 用 `termux-open-url "https://example.com"` 打开网址。
- 用 `termux-open <path>` 打开文件。
- 如果任务不需要，请不要访问共享存储。
````

在活动会话中修改文件后，运行 `/reload`。

## 排查问题

### 剪贴板集成失败

确认已安装以下两个组件：

1. 与 Termux 来自同一来源的 Termux:API Android 应用
2. `termux-api` 命令行软件包

然后在 Pi 外运行上面的剪贴板验证命令。如果仍然失败，请先修复 Termux:API 安装，再重试 Pi 的复制命令。

### 访问共享存储时提示权限不足

运行 `termux-setup-storage`，批准 Android 权限请求，再重试 `~/storage/` 或 `/storage/emulated/0` 下的路径。

### 安装后找不到 Pi

打开新的 Termux shell 并运行：

```bash
npm prefix -g
command -v pi
```

确认 npm 的全局可执行文件目录在 `PATH` 中；如果缺少 Pi 软件包，请重新安装。

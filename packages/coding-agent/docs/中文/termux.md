# 在 Android 上通过 Termux 运行 Pi

Pi 可以通过 [Termux](https://termux.dev/) 在 Android 上运行。Termux 提供终端模拟器和 Linux 环境，支持文本输入、文件工具和 Shell 命令。借助 Termux:API，Pi 可以通过 Android 剪贴板复制和粘贴文本。剪贴板图片粘贴暂不支持。

## 开始前

从 [GitHub 或 F-Droid](https://github.com/termux/termux-app#installation) 安装 Termux。Google Play 上的旧版已弃用。

[Termux:API](https://github.com/termux/termux-api#installation) 可按需安装。只有在需要 Pi 复制或粘贴 Android 剪贴板文本，或者 Shell 命令需要设备 API 时才需要它。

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

4. 检查安装结果：

   ```bash
   pi --version
   ```

5. 进入要操作的目录并启动 Pi：

   ```bash
   cd /path/to/working-folder
   pi
   ```

参阅[快速入门](quickstart.md#3-choose-a-model)，接入模型并运行第一个任务。

## 访问 Android 共享存储

Termux 需要获得权限才能访问 Android 的共享存储。运行一次：

```bash
termux-setup-storage
```

授权后，可以从 `/storage/emulated/0` 访问 Android 共享存储，也可以通过 Termux 在 `~/storage/` 下创建的链接访问。

只在确实需要 Pi 访问这些文件时授予权限。Termux 中运行的命令和工具使用 Termux 进程的存储权限。

## 使用剪贴板命令

Pi 用 `termux-clipboard-set` 复制文本，剪贴板粘贴快捷键使用 `termux-clipboard-get`。Shell 命令可以直接调用两者。先安装 Termux:API 应用和对应的命令行软件包：

```bash
pkg install termux-api
```

验证集成：

```bash
printf 'Pi clipboard test' | termux-clipboard-set
termux-clipboard-get
```

第二条命令应输出 `Pi clipboard test`。

Termux 的剪贴板 API 仅支持文本。Pi 的粘贴快捷键会将这些文本插入编辑器，无法附上剪贴板里的图片。

## 添加 Termux 专用指令

Pi 能检测到自己在 Termux 中运行。若要指定它如何与 Android 交互，在 `~/.pi/agent/AGENTS.md` 中加入任务所需的环境信息：

````markdown
# Termux environment

- Pi runs in Termux on Android.
- Shared Android storage is under `/storage/emulated/0`.
- Open URLs with `termux-open-url "https://example.com"`.
- Open files with `termux-open <path>`.
- Do not access shared storage unless the task requires it.
````

在活动会话中修改文件后运行 `/reload`。

## 故障排查

### 剪贴板集成失败

确认两个组件均已安装：

1. 与 Termux 来自同一来源的 Termux:API Android 应用
2. `termux-api` 命令行软件包

然后在 Pi 之外执行前面的剪贴板验证命令。如果在 Pi 之外也失败，先修复 Termux:API，再尝试用 Pi 复制文本。

### 共享存储提示权限不足

运行 `termux-setup-storage` 并批准 Android 的权限请求，然后在 `~/storage/` 或 `/storage/emulated/0` 下检查访问是否正常。

### 安装后找不到 Pi

打开新的 Termux shell 并运行：

```bash
npm prefix -g
command -v pi
```

确认全局 npm 可执行文件目录在 `PATH` 中。如果软件包没有安装，再重新安装 Pi。

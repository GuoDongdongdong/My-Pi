# 使用 NVIDIA RTX 和 llama.cpp 运行 Pi

[NVIDIA 本地 AI 推理配方](https://nvidia.github.io/local-ai-inference-recipes/index.html)提供针对特定 NVIDIA 硬件和模型调优的 llama.cpp 设置。每份配方给出一条用于单模型的 `llama-server` 命令。Pi 使用可以提供和管理多个模型的 llama.cpp 路由器。本指南介绍如何把配方命令转换成路由器预设，并用 `llama serve` 启动。`llama serve` 接受与 `llama-server` 相同的选项。

以下示例使用 Windows PowerShell。关于路由器与模型管理的完整说明，参阅[使用 llama.cpp 运行本地模型](llama-cpp.md)。

## 开始前

1. 打开[配方目录](https://nvidia.github.io/local-ai-inference-recipes/index.html)，选择硬件、操作系统和模型，再选择 **llama.cpp**。检查先决条件和内存要求，保留配方的启动命令供后续转换。
2. 按照配方的说明安装 llama.cpp。配方设置依赖对应的构建版本，例如 CUDA 支持或推测解码选项。
3. 运行 `llama serve --help`，确认其中列出了 `--models-preset`。如果构建不包含 `llama` 程序或缺少此选项，就无法将配方作为路由器预设加载。请改用仍满足配方要求的更新版本。
4. 按照[快速入门](quickstart.md)安装 Pi。如果在 Windows 上原生运行，也请参阅[在 Windows 上运行 Pi](windows.md)。

## 将配方转换为预设

预设列出一个或多个模型的设置。每个节的名称都会成为 Pi 中显示的模型 ID。把预设保存在 llama.cpp 目录中，或在启动路由器时传入其完整路径。

将配方命令中的每个选项转换成一行预设设置：

- 去掉开头的短横线：`--ctx-size 65536` 变为 `ctx-size = 65536`。
- 不带值的选项写为 `true`：`--jinja` 变为 `jinja = true`。
- 去掉值外侧的引号及 PowerShell 用于续行的反引号。
- 省略 `--host` 和 `--port`。它们应放在路由器命令行中。
- 添加 `load-on-startup = true`，让路由器在启动时加载模型。
- 将控制模型文件的短选项替换成完整的预设键：

| 配方选项 | 预设键 |
|---|---|
| `-hf` | `hf-repo` |
| `-hff` | `hf-file` |
| `-hfrd` | `hf-repo-draft` |
| `--spec-draft-model` | `spec-draft-model` |

例如，以下配方命令：

```powershell
llama-server.exe -hf "unsloth/Qwen3.8-27B-GGUF" `
  -hff "Qwen3.8-27B-UD-Q4_K_M.gguf" `
  -hfrd "z-lab/Qwen3.8-27B-DFlash2-GGUF" `
  --spec-draft-model "Qwen3.8-27B-DFlash2-Q4_K_M.gguf" `
  --no-mmproj `
  --host 127.0.0.1 `
  --port 9931 `
  --batch-size 4096 `
  --ubatch-size 1024 `
  --ctx-size 65536 `
  --parallel 1 `
  -ngl 999 `
  --jinja `
  --chat-template-kwargs '{"preserve_thinking":true}' `
  --spec-type draft-dflash `
  --spec-draft-n-max 7 `
  --spec-draft-backend-sampling
```

会变成 `qwen3.8-27b.ini`：

```ini
version = 1

[qwen3.8-27b]
load-on-startup = true
hf-repo = unsloth/Qwen3.8-27B-GGUF
hf-file = Qwen3.8-27B-UD-Q4_K_M.gguf
hf-repo-draft = z-lab/Qwen3.8-27B-DFlash2-GGUF
spec-draft-model = Qwen3.8-27B-DFlash2-Q4_K_M.gguf
no-mmproj = true
batch-size = 4096
ubatch-size = 1024
ctx-size = 65536
parallel = 1
ngl = 999
jinja = true
chat-template-kwargs = {"preserve_thinking":true}
spec-type = draft-dflash
spec-draft-n-max = 7
spec-draft-backend-sampling = true
```

## 启动路由器

在 llama.cpp 目录中打开 PowerShell 并运行：

```powershell
.\llama.exe serve --models-preset qwen3.8-27b.ini --host 127.0.0.1
```

如果配方需要 Hugging Face 令牌，请在启动路由器前，在同一个 PowerShell 窗口设置 `$env:HF_TOKEN`。路由器首次启动时会下载模型文件。

使用[路由器健康检查](llama-cpp.md#troubleshooting)确认服务器已就绪。在 Windows PowerShell 中，请使用 `curl.exe` 而不是 `curl`，因为 `curl` 在其中会被映射到其他命令。如果 `/models` 中的 `qwen3.8-27b` 状态为 `loaded`，模型就已就绪。

## 在 Pi 中使用模型

按照[配置 Pi](llama-cpp.md#configure-pi)连接 `http://127.0.0.1:9931`。预设中的节名就是模型 ID，因此本例在 `/model` 中选择 `qwen3.8-27b`。

NVIDIA 配方的内存设置假定只有所选模型使用 GPU。如果 `/llama` 显示其他已加载的模型，请先卸载它们，再使用配方模型。

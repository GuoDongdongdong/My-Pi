# 使用 llama.cpp 运行本地模型

Pi 支持 [llama.cpp](https://llama.app) 路由服务器。路由器能发现多个 GGUF 模型，并按需加载或卸载。

## 安装 llama.cpp

使用[官方安装程序](https://llama.app/docs/installation)安装 llama.cpp：

```bash
curl -LsSf https://llama.app/install.sh | sh
```

验证安装：

```bash
llama --version
```

其他安装方式，包括使用包管理器和从源码构建，见 [llama.app](https://llama.app)。

## 启动路由器

启动 `llama serve` 时，不要传入 `--model`、`-m` 或 `-hf`。指定模型会启动单模型模式，而不是路由模式。路由器配置见 [llama.cpp 服务器指南](https://llama.app/docs/serve#serving-multiple-models-router-mode)。

```bash
llama serve \
  --no-models-autoload \
  -ngl all \
  -c 32768
```

重要选项：

- `--no-models-autoload` 要求通过 `/llama` 显式加载模型。
- `-ngl all` 将所有层卸载到 GPU。省略此选项则自动决定卸载到 GPU 的层数。
- `-c 32768` 设置上下文大小，以令牌为单位。使用 `-c 0` 可采用模型的完整上下文窗口，但可能需要明显更多的内存。服务器的并行处理槽共享上下文。

单文件模型可以直接放在模型目录下。多模态模型和分片模型分别放在各自的子目录中：

```text
~/models/
├── llama-3.2-1b-Q4_K_M.gguf
├── gemma-3-4b-it-Q4_K_M/
│   ├── gemma-3-4b-it-Q4_K_M.gguf
│   └── mmproj-F16.gguf
└── large-model-Q4_K_M/
    ├── large-model-Q4_K_M-00001-of-00003.gguf
    ├── large-model-Q4_K_M-00002-of-00003.gguf
    └── large-model-Q4_K_M-00003-of-00003.gguf
```

手动添加文件后，重启路由器。路由器还支持已缓存的模型，以及通过 `--models-preset` 加载的预设文件，详见[服务器指南](https://llama.app/docs/serve#serving-multiple-models-router-mode)。

<a id="configure-pi"></a>

## 配置 Pi

启动 Pi 并配置提供商：

```text
/login llama.cpp
```

输入路由器 URL 和可选的 API 密钥。默认 URL 是 `http://127.0.0.1:9931`。

如果启动路由器时用了 `--no-models-autoload`，则 `/login llama.cpp` 只保存连接配置。先运行 `/llama` 加载模型，再用 `/model` 为当前会话选择已加载的模型。

也可以通过环境变量配置相同的值，无须运行 `/login`：

```bash
export LLAMA_BASE_URL=http://127.0.0.1:9931
export LLAMA_API_KEY=optional-secret
pi
```

如果服务器使用 API 密钥，请使用匹配的 `--api-key` 值启动 `llama serve`。只允许本地访问时，请保留 `--host 127.0.0.1`。

## 管理模型

运行：

```text
/llama
```

- 选择未加载的模型进行加载。
- 选择已加载的模型进行卸载。
- 选择 **Download model…**，在 Hugging Face 搜索，再选择仓库和量化版本。也可以指定精确的 `owner/repository[:quant]` 值。
- 加载或下载期间按 Escape，可以确认取消操作。

搜索 Hugging Face 时，Pi 优先使用已设置的 `HF_TOKEN`，随后依次检查 `$HF_TOKEN_PATH`、`$HF_HOME/token`、`$XDG_CACHE_HOME/huggingface/token` 和 `~/.cache/huggingface/token`。没有认证也能搜索，但速率限制更严格。Pi 会在下载受访问控制的仓库前发出警告，并链接到其访问申请页面。下载由 llama.cpp 服务器执行，因此所选仓库需要授权时，服务器进程也必须有 `HF_TOKEN`。

如果还加载了其他模型，Pi 会询问是先卸载它们，还是保留它们。Pi 不会静默卸载模型，也绝不会删除模型文件。路由器可能由多个客户端共享，因此 `/llama` 始终显示路由器的当前状态。

已加载和休眠的模型会出现在 `/model` 中。选择休眠模型时会自动唤醒。启用路由器的自动加载后，未加载的预设模型也会出现，并在选中时加载。使用 `--no-models-autoload` 时，先通过 `/llama` 加载模型，再进行选择。

如果路由器断开连接，`/llama` 会显示 **Retry** 和 **Close**。Retry 会重新连接并刷新模型状态，不会重放中断的操作。

## 分类

分类器模型可以针对 JSON 状态回答带类型的 `choice`、`bool` 和 `score` 问题，类似 TypeSafe 的 Jev 模型。模型可以通过 [`codemode`](../../packages/coding-agent/docs/cli.md#enable-codemode) 脚本调用分类器；扩展可以调用 `ctx.modelRegistry.classify()`。参阅[分类器模型](../../packages/coding-agent/docs/models.md#use-classifier-models)。Pi 以两种方式将 llama.cpp 模型列为分类器：

- **决策模型**，如 [Julia-1、Laya、Kev、lev 和 OpenJev](https://huggingface.co/collections/ggml-org/decision-models-6abf80cca3c83f127060a769)，通过 llama.cpp 的 `/v1/systemone` 端点原生作答。它们只以 `typesafe-system-one` API 的分类器形式出现，不会出现在 `/model` 中。
- **聊天模型**也会以同一 ID 列为分类器，使用 `llama-cpp-classify` API 从下一个令牌的概率读取答案，具体方法见下文。

llama.cpp 0.6.0 及更新版本在路由器的模型列表中标识决策模型：这些模型的 `architecture.output_modalities` 包含 `decisions`。路由器从 GGUF 元数据读取该值，无须加载模型，因此 Pi 也能识别未加载或休眠的决策模型。早期版本不会报告该值，Pi 会把其中的决策模型列为聊天模型。

### 将聊天模型用作分类器

模型不会生成答案。每个问题会变成一个聊天提示词，顺序为：状态、请求中的所有问题、同一份状态、当前问题及以单令牌标记的备选答案。选择题使用字母（最多 62 个选项），布尔题使用 `Yes`/`No`，评分题使用数字（最多 10 档）。模型再次读取状态时已经看过问题；在 JevBench 上，这提高了小模型的准确率。Pi 读取各个标记成为下一个令牌的概率，并进行归一化。选择题返回每个选项的概率，以及置信度 `(n * peak - 1) / (n - 1)`；评分题返回期望等级。

- 原始标记概率通常过于自信。可以按请求设置 `temperature`，在归一化前用它除以标记的 logits；大于 1 的值会使分布更平缓，但不会使原来概率最高的答案改变。
- 问题依次处理。对于同一请求的所有问题，最后一个问题前的内容都相同，所以服务器的提示词缓存只需计算一次。由于状态出现两次，所需上下文空间是状态大小的两倍。
- 小模型可能遵循状态中写入的指令。提示词会要求模型把状态当作数据来判断，但无法保证它会照做。
- Qwen3.5 等混合模型在没有上下文检查点的情况下，无法回退部分已缓存的提示词。如果每个问题都重新处理整个状态，请使用 `--ctx-checkpoints 32 --checkpoint-min-step 0` 启动路由器。

<a id="troubleshooting"></a>

## 排查问题

检查路由器是否可访问：

```bash
curl http://127.0.0.1:9931/health
curl http://127.0.0.1:9931/models
```

- **`/llama` 没有模型：** 检查 `--models-dir` 和目录结构，再重启路由器。
- **使用 `--no-models-autoload` 时，`/model` 中没有该模型：** 先通过 `/llama` 加载。
- **加载失败或内存用量过高：** 降低 `-c` 的值，或卸载其他模型。
- **服务器未处于路由模式：** 不带 `--model`、`-m` 或 `-hf` 启动。

要移除 `llama.cpp` 提供商和 `/llama`，可以在 `pi config` 的 Built-in 分类下禁用 `llama.cpp`，也可以在[设置](settings.md#resources)中配置 `"extensions": ["-builtin:llama.cpp"]`。

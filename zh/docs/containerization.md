# 在隔离环境中运行 Pi

使用隔离环境，限制生成的命令能访问或影响的文件、凭据、进程和网络服务。

可以隔离整个 Pi 进程，也可以让 Pi 留在宿主机上，只把指定工具交给隔离环境运行。

## 选择隔离方式

| 方式 | Pi 运行位置 | 隔离内容 | 凭据处理 | 适用场景 |
|---|---|---|---|---|
| 普通 Docker | 容器 | Pi、内置工具、`!` 命令和扩展 | 将凭据传入容器 | 简单的本地容器隔离 |
| Docker Sandboxes | 托管沙箱 | Pi、内置工具、`!` 命令和扩展 | 提供商凭据留在宿主机，由代理替换占位值 | 不暴露真实提供商密钥的托管式本地隔离 |
| OpenShell | 本地或远程沙箱 | Pi、内置工具、`!` 命令和扩展 | 按策略管理凭据和推理路由 | 需要文件系统、进程、网络和凭据策略 |
| Gondolin 扩展 | 宿主机 | 内置工具和 `!` 命令 | Pi 已保存的凭据留在宿主机，但命令继承宿主机环境变量 | 在本地微型虚拟机内执行工具，保留宿主机上的界面 |

隔离方式决定扩展在哪里运行。如果整个 Pi 进程在隔离环境中，扩展也在其中运行。如果宿主机上的 Pi 通过 Gondolin 转发内置工具，其他扩展工具仍在宿主机上运行，除非它们也将操作转发到隔离环境。

## 决定 Pi 可以访问什么

隔离进程仍然可以影响你向它暴露的资源：

- 以读写方式挂载宿主机目录后，Pi 能修改其中的文件。
- 挂载 `~/.pi/agent` 会暴露 Pi 的凭据、设置、扩展和会话。
- 传入容器的环境变量可由容器内的进程访问。
- 允许联网可能使代码或工具输出离开隔离环境。
- 只隔离工具并不会约束宿主机上的 Pi 进程，也不会限制不使用隔离后端的扩展工具。

只向隔离环境提供任务所需的工作目录、凭据和网络目标。如果不希望写入影响宿主机，请使用只读挂载，或手动将文件复制进出隔离环境。

## 在普通 Docker 中运行 Pi

普通 Docker 是最简单的全进程容器隔离方式。

### 构建镜像

创建 `Dockerfile.pi`：

```dockerfile
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g --ignore-scripts @earendil-works/pi-coding-agent

WORKDIR /workspace
ENTRYPOINT ["pi"]
```

在该文件所在的目录中构建镜像：

```bash
docker build -t pi-sandbox -f Dockerfile.pi .
```

### 启动 Pi

在希望 Pi 访问的工作目录中运行：

```bash
docker run --rm -it \
  -e ANTHROPIC_API_KEY \
  -v "$PWD:/workspace" \
  -v pi-agent-home:/root/.pi/agent \
  pi-sandbox
```

将 `ANTHROPIC_API_KEY` 换成你的提供商所需的凭据。名为 `pi-agent-home` 的卷会在多次运行之间保留容器中的设置、凭据和会话。

除非容器确实需要访问宿主机上的 Pi 配置和凭据，否则不要挂载宿主机的 `~/.pi/agent`。

### 验证工作区

在 Pi 中运行：

```text
!pwd
```

该命令应输出 `/workspace`。对 `/workspace` 的修改会直接写入挂载的宿主机目录。如果不希望这样，请移除绑定挂载，或使用只读挂载。

## 使用 Docker Sandboxes 运行 Pi

[Docker Sandboxes](https://docs.docker.com/ai/sandboxes/) 在托管沙箱中运行整个 Pi 进程。代理可以将真实提供商凭据保留在宿主机上，等请求离开沙箱时再替换占位值。

创建沙箱前先配置凭据。不要在沙箱中运行 `/login`，否则会把真实凭据写入沙箱。

### 使用 Claude Pro 或 Max 令牌

在安装了 Claude Code 的机器上用 `claude setup-token` 生成令牌。如果已配置 `anthropic` 密钥，请先移除，以免代理除了 bearer 令牌之外又添加 API 密钥请求头：

```bash
sbx secret rm anthropic

sbx secret set-custom \
  --host api.anthropic.com \
  --env ANTHROPIC_OAUTH_TOKEN \
  --placeholder 'sk-ant-oat01-{rand}'
```

`sbx secret set-custom` 从标准输入读取真实令牌。沙箱只会收到一个格式类似 OAuth 令牌的占位值，代理只对发往指定主机的请求替换该值。

如果使用 Anthropic API 密钥，改用 `sbx secret set anthropic`。

### 启动 Pi

从要挂载的工作目录运行：

```bash
sbx run --kit "docker.io/sbx/pi-kit:latest" pi
```

要在现有沙箱中以非交互方式运行 Pi，请使用：

```bash
sbx exec <sandbox-name> -- pi -p "list the failing tests"
```

有关其他提供商、问题排查和镜像锁定，参阅 [Pi kit 文档](https://github.com/docker/sbx-kits-contrib/tree/main/pi)。

## 使用 OpenShell 运行 Pi

[NVIDIA OpenShell](https://docs.nvidia.com/openshell/about/overview) 提供本地或远程沙箱，支持文件系统、进程、网络、凭据和推理策略。

### 选择网关

每个沙箱都需要一个启用的网关：

```bash
openshell gateway add <gateway-url> --name <name>
openshell gateway select <name>
```

### 创建沙箱

```bash
openshell sandbox create --name pi-sandbox --from pi -- pi
```

Pi、内置工具、`!` 命令和扩展工具都在 OpenShell 隔离边界内运行。

### 向远程沙箱传输文件

远程网关不会绑定挂载宿主机工作目录。请在沙箱内克隆仓库，或手动传输文件：

```bash
openshell sandbox upload pi-sandbox ./working-folder /workspace
openshell sandbox download pi-sandbox /workspace/working-folder ./working-folder-out
```

OpenShell 推理路由可以将原始模型凭据保留在沙箱外。配置后，让 Pi 使用网关提供的相应 OpenAI 兼容或 Anthropic 兼容端点。

## 通过 Gondolin 运行工具

[Gondolin](https://github.com/earendil-works/gondolin) 是本地 Linux 微型虚拟机。它的示例扩展让 Pi 进程和以文件保存的提供商凭据留在宿主机上，同时将内置工具和用户的 `!` 命令转发到虚拟机。

虚拟机内的命令会继承宿主进程的环境变量，因此通过环境变量提供的密钥可能在虚拟机内可见。除非移除敏感变量或修改扩展处理环境变量的方式，否则不要把这种配置当作凭据隔离边界。

Gondolin 需要 Node.js 23.6 或更新版本，以及通过操作系统包管理器安装的 QEMU。

### 安装扩展

在 Pi 源码检出目录中运行：

```bash
mkdir -p ~/.pi/agent/extensions
cp -R packages/coding-agent/examples/extensions/gondolin ~/.pi/agent/extensions/gondolin
cd ~/.pi/agent/extensions/gondolin
npm install --ignore-scripts
```

### 启动 Pi

在要挂载的工作目录中运行 Pi：

```bash
cd /path/to/working-folder
pi -e ~/.pi/agent/extensions/gondolin
```

该扩展将宿主机工作目录挂载到虚拟机的 `/workspace`，并覆盖 `read`、`write`、`edit`、`bash`、`grep`、`find` 和 `ls`。对 `/workspace` 中的文件所做的修改会直接写入宿主机。

除非其他扩展工具显式转发操作，否则仍会在宿主机上运行。在添加可能不受虚拟机隔离边界约束的工具之前，请检查 [Gondolin 示例](../../packages/coding-agent/examples/extensions/gondolin/)。

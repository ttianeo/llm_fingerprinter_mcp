<div align="center">

# Model Fingerprint MCP

**基于本地 stdio 的大语言模型行为指纹 MCP 服务 — 在任意 MCP 客户端内直接检测当前调用模型，无需额外配置 API Key。**

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node.js >= 22" /></a>
  <a href="https://modelcontextprotocol.io/"><img src="https://img.shields.io/badge/MCP-stdio-4f46e5" alt="MCP stdio" /></a>
  <a href="https://github.com/Ikaleio/dubias"><img src="https://img.shields.io/badge/powered%20by-lmfpd--sdk-0ea5e9" alt="Powered by lmfpd-sdk" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-orange" alt="License: MITNC-1.1" /></a>
</p>

[English](README.md) · 简体中文

[核心特性](#核心特性) · [快速开始](#快速开始) · [工作原理](#工作原理) · [工具参考](#工具参考) · [参考数据与缓存](#参考数据与缓存) · [注意事项与局限](#注意事项与局限) · [上游项目与许可证](#上游项目与许可证)

</div>

---

Model Fingerprint MCP 将 [`lmfpd-sdk`](https://github.com/Ikaleio/dubias) 封装为轻量级的本地 `stdio` MCP（Model Context Protocol）服务。它会向调用服务的语言模型下发三道无语义整数生成挑战，随后在本地将模型的原始回答与语言模型参考库比对评分，输出封闭集合内的 Top-10 候选排名。

## 核心特性

- **无需额外 API Key** — 直接在 MCP 工具调用回路中检测*当前调用模型*，无需另行配置接口地址或密钥。
- **本地评分与自动缓存** — 首次评分时下载约 7.5 MB 压缩参考数据（内置中国大陆镜像回退）并缓存到本地，后续评分可在本机快速完成。
- **严格两步挑战协议** — 每次生成三道独立挑战（各自要求输出 292–332 个 `1..355` 范围内的整数），校验 30 分钟有效期的会话 ID，并以 `strict: true` 严格模式评分。
- **Markdown + 结构化输出** — 同时返回可直接展示的 Top-10 Markdown 表格与强类型 JSON（`structuredContent`），包含排名分、库内置信度及逐题解析诊断。
- **零安装即用** — 通过 `npx` 直接从 GitHub 拉起本地 `stdio` 服务。

## 快速开始

### 环境要求

- **Node.js 22** 或更新版本（可通过 `node -v` 检查）。
- **首次**评分时需要联网下载约 7.5 MB 的参考数据，之后自动复用本地缓存。

### 配置 MCP 客户端

将以下配置加入你的 MCP 客户端 JSON 配置文件（适用于 Cursor、Windsurf、Cline、Cherry Studio 等支持 `mcpServers` 格式的客户端）：

```json
{
  "mcpServers": {
    "model-fingerprint": {
      "command": "npx",
      "args": ["-y", "github:ttianeo/llm_fingerprinter_mcp"]
    }
  }
}
```

保存配置后，重启或重新加载 MCP 客户端。

<details>
<summary><strong>VS Code（<code>.vscode/mcp.json</code>）</strong></summary>

```json
{
  "servers": {
    "model-fingerprint": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "github:ttianeo/llm_fingerprinter_mcp"]
    }
  }
}
```

</details>

<details>
<summary><strong>从本地仓库克隆运行</strong></summary>

```bash
git clone https://github.com/ttianeo/llm_fingerprinter_mcp.git
cd llm_fingerprinter_mcp
npm install
npm start
```

或者将 MCP 客户端直接指向本地入口文件：

```json
{
  "mcpServers": {
    "model-fingerprint": {
      "command": "node",
      "args": ["/absolute/path/to/llm_fingerprinter_mcp/src/server.js"]
    }
  }
}
```

</details>

<details>
<summary><strong>通过 HTTP/HTTPS 代理下载参考数据</strong></summary>

Node.js 仅在设置 `NODE_USE_ENV_PROXY=1` 时才会读取 `HTTPS_PROXY`。如果你的网络环境需要代理才能下载首次参考数据，请在配置中添加 `env` 字段：

```json
{
  "mcpServers": {
    "model-fingerprint": {
      "command": "npx",
      "args": ["-y", "github:ttianeo/llm_fingerprinter_mcp"],
      "env": {
        "NODE_USE_ENV_PROXY": "1",
        "HTTPS_PROXY": "http://127.0.0.1:7890"
      }
    }
  }
}
```

</details>

### 运行指纹检查

在 MCP 客户端中直接向当前模型发送指令即可，例如：

> 请使用 `model-fingerprint` 工具执行一次模型指纹检查。请直接独立完成全部三道数字挑战，不要使用代码或外部工具，然后提交原始答案并展示工具返回的 Markdown 结果表格。

#### 输出示例

> [!NOTE]
> 以下模型名称与数值均为**格式示意**，并非真实检测记录。

```markdown
**Top-1: Example Model A** (`example-model-a`), in-bank confidence 84.2%.
Confidence is distributed only among reference-bank candidates and does not confirm model identity.

| Rank | Model | Family | Score | In-bank confidence |
| ---: | --- | --- | ---: | ---: |
| 1 | Example Model A (`example-model-a`) | Family A | 0.9124 | 84.2% |
| 2 | Example Model B (`example-model-b`) | Family A | 0.8407 | 11.6% |
| 3 | Example Model C (`example-model-c`) | Family B | 0.7831 | 4.2% |

Reference-bank candidates: 40. Valid answers: 3/3.
```

## 工作原理

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户
    participant Model as MCP 客户端 / 待检模型
    participant MCP as model-fingerprint-mcp
    participant SDK as lmfpd-sdk（本地缓存）

    User->>Model: 发起模型指纹检查请求
    Model->>MCP: start_fingerprint_check()
    MCP->>SDK: generateChallenges(3)
    MCP-->>Model: 返回 session_id 与 3 道挑战（30 分钟有效）
    Note over Model: 模型直接独立作答，禁止调用代码或外部工具
    Model->>MCP: submit_fingerprint_answers(session_id, answers[3])
    MCP->>SDK: detector.analyze(outputs, { strict: true })
    SDK-->>MCP: 返回候选排名与逐题诊断信息
    MCP-->>Model: 返回 Markdown 表格与 structuredContent
    Model-->>User: 展示封闭集合排名结果
```

1. **生成挑战（`start_fingerprint_check`）** — 在内存中创建一个有效期为 30 分钟的会话（UUID），并返回三道互不相同的挑战，每道题要求生成 292–332 个 `1..355` 之间的整数。
2. **模型直接作答** — 待检查的模型逐题独立生成回答，并保留每道题的 `challenge_id` 和原始文本。
3. **严格本地评分（`submit_fingerprint_answers`）** — 校验会话有效性与三个不重复的 `challenge_id`，加载本地缓存的检测器，并以 `detector.analyze(outputs, { strict: true })` 进行评分。
4. **会话生命周期** — 若参数校验未通过或 3 条回答未全部通过有效性检查，会话在过期前会继续保留以便重试；当 3 条回答全部被接受后，会话自动销毁。

## 工具参考

| 工具名称 | 功能说明 |
| --- | --- |
| `start_fingerprint_check` | 创建 30 分钟有效会话并返回 3 道互不相同的数字挑战。 |
| `submit_fingerprint_answers` | 校验并评分全部 3 条原始回答，返回 Markdown 排名表及结构化数据。 |

### `start_fingerprint_check`

- **输入参数**：`{}`（无参数）。
- **结构化输出（`structuredContent`）**：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | `string` (UUID) | 会话标识，提交答案时传入 `submit_fingerprint_answers`。 |
| `expires_at` | `string` (ISO 8601) | 会话过期时间（创建后 30 分钟）。 |
| `challenges` | `Challenge[3]` | 长度为 3 的挑战数组，每项包含 `challenge_id`、`prompt`、`expected_count`。 |

### `submit_fingerprint_answers`

- **输入参数**：

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `session_id` | `string` (UUID) | 是 | 由 `start_fingerprint_check` 返回的有效会话 ID。 |
| `answers` | `Answer[3]` | 是 | 恰好 3 条 `{ "challenge_id": string, "text": string }` 对象，且每道挑战 ID 必须恰好出现一次。 |

- **结构化输出（`structuredContent`）**：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `decision` | `'scored' \| 'partial' \| 'unscorable' \| 'not_model'` | 评分判定结果（在 `strict: true` 模式下需全部 3 条有效回答才会返回 `scored`）。 |
| `top1` | `Candidate \| null` | 排名第一的候选模型；未给出排名时为 `null`。 |
| `probability` | `number \| null` | `top1` 的参考库封闭集合置信度（`0..1`）；不可用时为 `null`。 |
| `probability_scope` | `'reference-bank-only'` | 标明置信度仅在参考库候选范围内归一化分配。 |
| `used_outputs` | `number` | 通过有效性检查的回答数量（`0..3`）。 |
| `candidate_total` | `number` | 参考库中参与本次评分的候选模型总数。 |
| `candidates` | `Candidate[]` | 最多返回前 10 个候选项，包含 `rank`、`model`、`display_name`、`family`、`score`、`probability`。 |
| `diagnostics` | `Diagnostic[]` | 逐题解析诊断信息：`index`、`parsed_numbers`、`minimum_numbers`、`accepted`。 |
| `markdown` | `string` | 已排版好的 Markdown 结论与候选排名表格。 |

<details>
<summary><strong><code>structuredContent</code> 返回 JSON 示例</strong></summary>

```json
{
  "decision": "scored",
  "top1": {
    "rank": 1,
    "model": "example-model-a",
    "display_name": "Example Model A",
    "family": "Family A",
    "score": 0.9124,
    "probability": 0.842
  },
  "probability": 0.842,
  "probability_scope": "reference-bank-only",
  "used_outputs": 3,
  "candidate_total": 40,
  "candidates": [
    {
      "rank": 1,
      "model": "example-model-a",
      "display_name": "Example Model A",
      "family": "Family A",
      "score": 0.9124,
      "probability": 0.842
    }
  ],
  "diagnostics": [
    { "index": 0, "parsed_numbers": 304, "minimum_numbers": 168, "accepted": true },
    { "index": 1, "parsed_numbers": 318, "minimum_numbers": 175, "accepted": true },
    { "index": 2, "parsed_numbers": 295, "minimum_numbers": 163, "accepted": true }
  ],
  "markdown": "..."
}
```

</details>

## 参考数据与缓存

本仓库不包含参考数据文件。首次评分时，`lmfpd-sdk` 会按顺序尝试从以下地址下载约 7.5 MB 的压缩检测数据：

1. `https://lm.ikale.io/data/`
2. `https://cdn.jsdmirror.com/npm/lmfpd-data@latest/`（中国大陆镜像回退）

参考数据会缓存在本地单个文件中，后续加载立即生效，并在缓存超过 24 小时（`ttl = 86400` 秒）后于后台自动刷新：

| 操作系统 | 默认缓存路径 |
| --- | --- |
| Linux | `$XDG_CACHE_HOME/lmfpd/data.bin` 或 `~/.cache/lmfpd/data.bin` |
| macOS | `$XDG_CACHE_HOME/lmfpd/data.bin` 或 `~/Library/Caches/lmfpd/data.bin` |
| Windows | `%LOCALAPPDATA%\lmfpd\data.bin`（若设置了 `XDG_CACHE_HOME` 则优先使用） |

> [!TIP]
> 本仓库通过定时 GitHub Actions 工作流（[`update-lmfpd-sdk.yml`](.github/workflows/update-lmfpd-sdk.yml)）自动跟进上游 `lmfpd-sdk` 的最新版本。

## 注意事项与局限

> [!IMPORTANT]
> **封闭集合排名，并非身份证明。** 置信度仅在参考库内的候选模型之间分配（`probability_scope: "reference-bank-only"`），不能据此确认模型真实身份。未收录在参考库中的模型，或经过量化、微调、特殊系统提示词干预的部署，仍会被映射到参考库中最接近的候选项。

- **作答期间禁止使用工具或代码** — 待检测模型必须直接生成数字序列。若调用 Python、计算器或外部随机数生成器，行为特征将失效，判定结果可能为 `not_model` 或 `unscorable`。
- **严格要求 3 条有效回答** — 服务以 `strict: true` 模式评分，需 3 道挑战均通过有效性检查才能给出完整校准排名。
- **内存会话限制** — 会话数据仅保存在进程内存中，超过 **30 分钟**或重启 stdio 服务后失效。

## 上游项目与许可证

### 上游 SDK 与第三方声明

本项目封装了上游 [`lmfpd-sdk`](https://github.com/Ikaleio/dubias)（[SDK 文档](https://lm.ikale.io/docs/en/sdk)），由该 SDK 提供挑战生成、参考数据加载和评分能力。上游 SDK 的源码**没有**复制到本仓库中。

第三方版权声明与许可证文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。重新分发本项目时，请保留该声明文件。

### 许可证

本项目采用 **MIT + No Capture License（`MITNC-1.1`）**，该源代码可用协议（非 OSI 开源协议）对许可证定义的 Excluded Party 保留相关权利。完整条款请见 [LICENSE](LICENSE)。

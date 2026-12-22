# Model Fingerprint MCP

[English](README.md) | 简体中文

这是一个本地 stdio MCP 服务。调用服务的模型需要完成三道数字挑战；服务会将答案与语言模型参考库进行比对并评分。

## 环境要求

- Node.js 22 或更新版本。
- 首次评分时会下载约 7.5 MB 的参考数据。SDK 会在本地缓存数据，之后的评分可在本机完成。

## 安装

将以下配置加入 MCP 客户端的 JSON 配置中：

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

更新配置后，重启或重新加载 MCP 客户端。

## 指纹检查流程

1. 调用 `start_fingerprint_check`。该工具会返回 session ID、过期时间和三道挑战。
2. 让待检查的模型分别回答每道挑战，并保留每个答案对应的 `challenge_id` 和原始答案文本。
3. 调用 `submit_fingerprint_answers`，提交 session ID 和全部三条 `{ "challenge_id", "text" }` 答案。每个挑战 ID 必须恰好出现一次，并在 30 分钟内提交。
4. 在最终答复中展示工具返回的 Markdown 结果。

结果是在参考库模型范围内进行的封闭集合排名，工具最多返回 10 个候选项。置信度只分配给参考库中的候选项，不能据此确认模型身份。

## SDK 与许可证

本项目采用 MIT + NO CLAUDE License (MITNC-1.0)，该许可证对 Anthropic, PBC 及其关联方保留权利，详见 [LICENSE](LICENSE)。

本项目封装了上游 [`lmfpd-sdk`](https://github.com/Ikaleio/dubias)，由该 SDK 提供挑战生成、参考数据加载和评分功能。SDK 源码没有复制到本仓库。其版权声明和许可证文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。重新分发本项目时，请保留该声明。

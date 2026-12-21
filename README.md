# Model fingerprint MCP

这是一个本地 stdio MCP 服务。调用服务的模型回答三道数字挑战，服务根据答案进行模型指纹评分。

## 环境

- Node.js 22 或更新版本。
- 首次评分需要联网下载约 7.5 MB 的参考数据。SDK 会在本地缓存数据，后续评分在本机完成。

## 安装与运行

将以下配置加入 MCP 客户端的 JSON 配置：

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

## 工具流程

1. 调用 `start_fingerprint_check`，获取 session ID 和三道挑战。
2. 回答三道挑战，并记录每题对应的 challenge ID。
3. 调用 `submit_fingerprint_answers`，提交 session ID 和三条答案文本。
4. 在最终答复中展示工具返回的 Markdown 表格。

## SDK 与许可证

本项目采用 MIT License，版权归 ttianeo 所有，详见 [LICENSE](./LICENSE)。

本项目将官方 `lmfpd-sdk` 0.2.0 封装为 MCP 服务。SDK 提供挑战生成、参考数据加载和评分功能；本项目通过 SDK 调用这些功能，不复制评分算法。SDK 源码位于[上游仓库](https://github.com/Ikaleio/dubias)，采用 MIT License。上游 SDK 的版权声明和许可证文本见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。重新分发本项目时，也应保留上游 SDK 的版权声明和许可证文本。

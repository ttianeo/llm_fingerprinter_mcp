# Model fingerprint MCP

这是一个本地 stdio MCP 服务。调用服务的模型回答三道数字挑战，服务根据答案进行模型指纹评分。评分时，服务不调用被测模型的 API。

本服务封装官方 `lmfpd-sdk`，由 SDK 负责生成挑战、加载参考库和评分。本项目通过 SDK 接口调用这些功能，不复制其评分算法。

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
      "args": ["-y", "@ttianeo/model-fingerprint-mcp"]
    }
  }
}
```

首次启动时，`npx` 会从 npm 下载服务包；首次评分时，SDK 会下载参考数据并缓存到本机。

## 工具流程

1. 调用 `start_fingerprint_check`，获取 session ID 和三道挑战。
2. 回答三道挑战，并记录每题对应的 challenge ID。
3. 调用 `submit_fingerprint_answers`，提交 session ID 和三条答案文本。
4. 在最终答复中展示工具返回的 Markdown 表格。

会话保存在内存中，有效期为 30 分钟。无效答案可以重试；评分完成后会话结束。

评分结果表示模型在参考库候选中的排名和库内置信度，不能用于确认模型身份。

## SDK 与许可证

本项目采用 MIT License，版权归 ttianeo 所有，详见 [LICENSE](./LICENSE)。

本项目将官方 `lmfpd-sdk` 0.2.0 封装为 MCP 服务。SDK 提供挑战生成、参考数据加载和评分功能；本项目通过 SDK 调用这些功能，不复制评分算法。SDK 源码位于[上游仓库](https://github.com/Ikaleio/dubias)，采用 MIT License。上游 SDK 的版权声明和许可证文本见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。重新分发本项目时，也应保留上游 SDK 的版权声明和许可证文本。

MCP SDK 及其核心依赖采用 Apache-2.0；Zod 采用 MIT。依赖版本和许可证信息记录在 `package-lock.json`，各依赖包附带其许可证文本。

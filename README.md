# Model Fingerprint MCP

English | [简体中文](README.zh-CN.md)

A local stdio MCP server that runs three number challenges through the calling model and scores its answers against a reference bank of language models.

## Requirements

- Node.js 22 or later.
- The first scoring request downloads about 7.5 MB of reference data. The SDK caches the data locally, so later scoring runs on your machine.

## Install

Add this server to your MCP client's JSON configuration:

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

Restart or reload the MCP client after updating its configuration.

## Run a fingerprint check

1. Call `start_fingerprint_check`. It returns a session ID, an expiration time, and exactly three challenges.
2. Have the model being checked answer each challenge independently. Keep each answer's `challenge_id` and raw answer text.
3. Call `submit_fingerprint_answers` with the session ID and all three `{ "challenge_id", "text" }` answer objects. Each challenge ID must appear exactly once. Submit the answers within 30 minutes.
4. Present the Markdown result returned by the tool.

The result is a closed-set ranking against the models in the reference bank. The tool returns up to 10 candidates. Its confidence values are distributed only among reference-bank candidates; they do not confirm a model's identity.

## SDK and license

This project is licensed under the MIT + NO CLAUDE License (MITNC-1.0), a source-available license that excludes Anthropic, PBC. See [LICENSE](LICENSE).

The project wraps the upstream [`lmfpd-sdk`](https://github.com/Ikaleio/dubias), which provides challenge generation, reference-data loading, and scoring. The SDK's source is not copied into this repository. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for its copyright and license notice. Preserve that notice when redistributing this project.

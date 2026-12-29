<div align="center">

# Model Fingerprint MCP

**A local stdio MCP server for behavioral LLM fingerprinting — check the calling model right inside your MCP client, with no extra API keys.**

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node.js >= 22" /></a>
  <a href="https://modelcontextprotocol.io/"><img src="https://img.shields.io/badge/MCP-stdio-4f46e5" alt="MCP stdio" /></a>
  <a href="https://github.com/Ikaleio/dubias"><img src="https://img.shields.io/badge/powered%20by-lmfpd--sdk-0ea5e9" alt="Powered by lmfpd-sdk" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-orange" alt="License: MITNC-1.1" /></a>
</p>

English · [简体中文](README.zh-CN.md)

[Features](#features) · [Quick Start](#quick-start) · [How It Works](#how-it-works) · [Tool Reference](#tool-reference) · [Reference Data](#reference-data-and-caching) · [Limitations](#limitations-and-caveats) · [License](#upstream-and-license)

</div>

---

Model Fingerprint MCP wraps [`lmfpd-sdk`](https://github.com/Ikaleio/dubias) as a lightweight Model Context Protocol (MCP) server over `stdio`. It issues three semantic-free integer challenges to the language model calling the server, then scores the model's raw replies locally against a reference bank to produce a closed-set Top-10 ranking.

## Features

- **No separate API keys required** — Fingerprints the *calling model* directly through your MCP client's tool loop, without configuring provider endpoints or credentials.
- **Local scoring with automatic caching** — Downloads ~7.5 MB of compressed reference data once (with automatic mainland China mirror fallback) and caches it locally for fast subsequent checks.
- **Strict two-step challenge protocol** — Generates three unique challenges (292–332 integers in `1..355`), validates session IDs with a 30-minute TTL, and scores in `strict: true` mode.
- **Markdown + structured output** — Returns a ready-to-display Markdown ranking table alongside typed JSON (`structuredContent`) containing candidate scores, probabilities, and per-challenge diagnostics.
- **Zero-install launch** — Run directly from GitHub via `npx` over local `stdio` transport.

## Quick Start

### Prerequisites

- **Node.js 22** or later (`node -v`).
- Network access on the **first** scoring request to fetch ~7.5 MB of reference data (cached locally afterward).

### Configure Your MCP Client

Add the server to your MCP client's JSON configuration (for example, Cursor, Windsurf, Cline, Cherry Studio, or any client supporting the `mcpServers` schema):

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

Restart or reload your MCP client after saving the configuration.

<details>
<summary><strong>VS Code (<code>.vscode/mcp.json</code>)</strong></summary>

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
<summary><strong>Run from a Local Clone</strong></summary>

```bash
git clone https://github.com/ttianeo/llm_fingerprinter_mcp.git
cd llm_fingerprinter_mcp
npm install
npm start
```

Or point your MCP client directly to the local entry point:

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
<summary><strong>Using an HTTP/HTTPS Proxy</strong></summary>

Node.js reads `HTTPS_PROXY` only when `NODE_USE_ENV_PROXY=1` is set. If your environment requires a proxy to download the initial reference data, pass both variables in the MCP server's `env` block:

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

### Run a Check

Ask the model in your MCP client to run the fingerprint workflow. For example:

> Run a model fingerprint check with `model-fingerprint`. Answer all three number challenges directly without using code or external tools, submit your raw answers, and display the returned Markdown table.

#### Sample Output

> [!NOTE]
> The values below are **illustrative only**. The tool returns this English Markdown summary table alongside language-neutral typed data in `structuredContent`.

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

## How It Works

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Model as MCP Client / Target LLM
    participant MCP as model-fingerprint-mcp
    participant SDK as lmfpd-sdk (Local Cache)

    User->>Model: Request a model fingerprint check
    Model->>MCP: start_fingerprint_check()
    MCP->>SDK: generateChallenges(3)
    MCP-->>Model: session_id + 3 unique challenges (30 min TTL)
    Note over Model: Model answers all 3 challenges directly without tools or code
    Model->>MCP: submit_fingerprint_answers(session_id, answers[3])
    MCP->>SDK: detector.analyze(outputs, { strict: true })
    SDK-->>MCP: Ranked candidates and per-challenge diagnostics
    MCP-->>Model: Markdown table + structuredContent
    Model-->>User: Present closed-set ranking result
```

1. **Challenge generation (`start_fingerprint_check`)** — Creates an in-memory session (UUID + 30-minute TTL) with three distinct challenges, each requesting a different count between 292 and 332 integers in `[1, 355]`.
2. **Direct model generation** — The calling model answers each challenge independently, preserving each `challenge_id` and raw reply text.
3. **Strict local scoring (`submit_fingerprint_answers`)** — Validates the session and all three unique `challenge_id` values, loads the cached reference detector, and runs `detector.analyze(outputs, { strict: true })`.
4. **Session cleanup** — If validation fails or fewer than 3 answers are accepted, the session stays open for retry until expiration. Once all 3 answers are accepted, the session is deleted.

## Tool Reference

| Tool | Purpose |
| --- | --- |
| `start_fingerprint_check` | Creates a 30-minute session and returns 3 unique number challenges. |
| `submit_fingerprint_answers` | Validates and scores all 3 raw answers, returning a Markdown table and structured results. |

### `start_fingerprint_check`

- **Input**: `{}` (no parameters).
- **Structured output (`structuredContent`)**:

| Field | Type | Description |
| --- | --- | --- |
| `session_id` | `string` (UUID) | Identifier passed to `submit_fingerprint_answers`. |
| `expires_at` | `string` (ISO 8601) | Session expiration timestamp (30 minutes from creation). |
| `challenges` | `Challenge[3]` | Array of 3 objects, each with `challenge_id`, `prompt`, and `expected_count`. |

### `submit_fingerprint_answers`

- **Input**:

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `session_id` | `string` (UUID) | Yes | Active session ID from `start_fingerprint_check`. |
| `answers` | `Answer[3]` | Yes | Exactly 3 `{ "challenge_id": string, "text": string }` items; each session `challenge_id` must appear once. |

- **Structured output (`structuredContent`)**:

| Field | Type | Description |
| --- | --- | --- |
| `decision` | `'scored' \| 'partial' \| 'unscorable' \| 'not_model'` | Overall scoring outcome (`strict: true` requires 3 accepted replies for `scored`). |
| `top1` | `Candidate \| null` | Top-ranked candidate, or `null` when unranked. |
| `probability` | `number \| null` | Closed-set probability (`0..1`) of `top1`, or `null` if unavailable. |
| `probability_scope` | `'reference-bank-only'` | Indicates probabilities are normalized strictly across reference-bank models. |
| `used_outputs` | `number` | Number of accepted challenge replies (`0..3`). |
| `candidate_total` | `number` | Total number of candidates scored in the reference bank. |
| `candidates` | `Candidate[]` | Top candidates (up to 10): `rank`, `model`, `display_name`, `family`, `score`, `probability`. |
| `diagnostics` | `Diagnostic[]` | Per-reply parser diagnostics: `index`, `parsed_numbers`, `minimum_numbers`, `accepted`. |
| `markdown` | `string` | Formatted Markdown summary and ranking table. |

<details>
<summary><strong>Example <code>structuredContent</code> JSON</strong></summary>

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

## Reference Data and Caching

The repository does not bundle reference data. On the first scoring request, `lmfpd-sdk` downloads ~7.5 MB of compressed detector data from the first reachable source:

1. `https://lm.ikale.io/data/`
2. `https://cdn.jsdmirror.com/npm/lmfpd-data@latest/` (mainland China mirror fallback)

The data is cached locally in a single file and refreshed automatically in the background after 24 hours (`ttl = 86400` s):

| Platform | Default Cache Path |
| --- | --- |
| Linux | `$XDG_CACHE_HOME/lmfpd/data.bin` or `~/.cache/lmfpd/data.bin` |
| macOS | `$XDG_CACHE_HOME/lmfpd/data.bin` or `~/Library/Caches/lmfpd/data.bin` |
| Windows | `%LOCALAPPDATA%\lmfpd\data.bin` (or `%XDG_CACHE_HOME%\lmfpd\data.bin`) |

> [!TIP]
> Upstream `lmfpd-sdk` releases are tracked automatically via a scheduled GitHub Actions workflow ([`update-lmfpd-sdk.yml`](.github/workflows/update-lmfpd-sdk.yml)).

## Limitations and Caveats

> [!IMPORTANT]
> **Closed-set ranking, not identity confirmation.** Confidence values are distributed exclusively among models present in the reference bank (`probability_scope: "reference-bank-only"`). A model outside the bank — or a quantized, fine-tuned, or heavily prompted deployment — will still be ranked against known reference candidates.

- **No tools or code during generation** — The calling model must produce the integer sequences directly. Using Python, calculators, or external random number generators invalidates the behavioral signal and may yield `not_model` or `unscorable`.
- **Strict 3-of-3 requirement** — All three answers must pass validity checks for a calibrated ranking (`strict: true`).
- **Session lifetime** — Sessions live in server memory and expire after **30 minutes** (or when the stdio server restarts).

## Upstream and License

### Upstream SDK & Third-Party Notices

This server wraps [`lmfpd-sdk`](https://github.com/Ikaleio/dubias) ([SDK documentation](https://lm.ikale.io/docs/en/sdk)), which provides challenge generation, reference-data loading, and scoring. Upstream SDK source code is **not** vendored into this repository.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for upstream copyright and license notices, and preserve that notice when redistributing this project.

### License

This project is licensed under the **MIT + No Capture License (`MITNC-1.1`)**, a source-available license (not OSI open source) that reserves rights against Excluded Parties as defined in the license. See [LICENSE](LICENSE) for full terms.

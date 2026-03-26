# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Cladexter** (Dexter CLI) is a zero-dependency AI-driven financial research tool. It has two parallel implementations:

- `dexter.mjs` — CLI version, invokes Claude Code via `claude -p` subprocess (requires Pro/Max subscription)
- `dexter-claude.html` — Browser-based single-page app using Anthropic API key directly

## Running the CLI

```bash
# Interactive REPL mode
npm start
# or
node dexter.mjs

# Direct query
node dexter.mjs "Analyze NVIDIA's Q3 2024 earnings and growth outlook"

# Global install (then use `dexter` command)
npm install -g .
dexter "Your research question"
```

**Requirements**: Node.js 18+, ES modules (`"type": "module"` in package.json)

## Running the HTML Version

The HTML file must be served over HTTP (not opened directly as `file://`):

```bash
python3 -m http.server 8080
# then open http://localhost:8080/dexter-claude.html
```

Requires an Anthropic API key entered at runtime (stored only in `sessionStorage`).

## Architecture

### Research Pipeline (4 Layers)

1. **Task Planner** — Claude decomposes the research question into 3–4 steps, each assigned a tool (`edgar_filings` or `web_search`). Returns structured JSON. Legacy plan output `quartr_search` is normalized to `edgar_filings`.
2. **Data Gatherer** — `edgar_filings` steps call **SEC EDGAR** in Node; `web_search` steps call Claude Code **`WebSearch`** via `claude -p ... --allowedTools WebSearch` (higher `maxTurns`, `outputFormat: text`). HTML uses Anthropic Messages **`web_search_20250305`** when enabled.
3. **Self-Validator** — Verifies data completeness and flags gaps.
4. **Report Generator** — Synthesizes all gathered data into a structured JSON report with `executive_summary`, `key_findings[]`, `risks`, `outlook`, and a `verdict` (bullish/bearish/neutral).

### CLI Internals (`dexter.mjs`)

- **`callClaude(prompt, opts)`** — Spawns `claude -p` via `spawn` (stdin ignored), `--output-format json`, default **no** `--bare` (subscription OAuth). Timeout: 120s.
- **`fetchEdgarFilings(query)`** — Real SEC filing index + `sec.gov` archive URLs; requires `SEC_EDGAR_USER_AGENT="App/1.0 (email@domain)"`.
- **`runResearch(query)`** — Orchestrates the full pipeline: plan → gather steps → validate → report.
- **`interactive()`** — readline REPL loop.
- **`makeSpinner()`** — Terminal UI with Braille animation frames and ANSI color output.

### Prompt Architecture

All AI behavior is driven by three prompt-building functions (hardcoded, no external config):

- `PLAN_PROMPT(query)` — Research plan decomposition
- `WEB_SEARCH_TASK_PROMPT(query)` — Instructions for real WebSearch tool (CLI)
- `REPORT_PROMPT(query, allData)` — Final report synthesis with JSON schema

### HTML Version

Single-page app (1265 lines), pure HTML/CSS/vanilla JS. Calls Anthropic Messages API v1 directly. Includes preset research templates and real-time step visualization.

## Known Limitations

- **SEC EDGAR** (CLI) = real links; **web_search** (CLI) = Claude Code `WebSearch` (uses subscription/tool quota). HTML web search = Anthropic API tool (billing per account).
- Output is for educational/research purposes only — not investment advice
- HTML version requires HTTP server due to browser CORS restrictions

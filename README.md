# Dexter 🤖

> 自主金融研究助理 — SEC EDGAR + Claude WebSearch

Dexter 是一個 AI 驅動的金融研究工具，靈感來自 [virattt/dexter](https://github.com/virattt/dexter)。它將複雜的金融問題自動分解為多個研究步驟：CLI 版向 **SEC EDGAR** 拉取真實申報連結，並透過 Claude Code 內建 **WebSearch** 工具即時搜尋新聞；最終生成結構化研究報告。

**提供兩種執行方式，按需求選擇：**

| | 🌐 HTML 版 | 💻 CLI 版 |
|---|---|---|
| **認證** | Anthropic API Key | Claude 訂閱 OAuth（Pro/Max） |
| **費用** | 每次約 $0.02 USD | 包含在月費內 |
| **環境** | 瀏覽器，零安裝 | 終端機，需 Node.js |
| **適合** | 輕量使用、分享給他人 | 已有 Pro/Max 訂閱 |
| **檔案** | `dexter-claude.html` | `dexter-cli/dexter.mjs` |

---

## ✨ 核心特色

- **自主任務規劃** — Claude 自動將問題拆解為 3~4 個研究步驟
- **雙資料來源** — SEC EDGAR 官方申報連結 + Claude **WebSearch**（CLI）／Anthropic **web_search**（HTML API）
- **自我驗證機制** — 執行後交叉比對資料完整性再輸出報告
- **結構化報告** — 執行摘要、核心發現、風險分析、投資觀點（bullish / bearish / neutral）

---

## 🏗️ 系統架構

兩個版本共用相同的五層研究流水線，差異僅在驅動方式：

```
使用者輸入
    │
    ▼
┌─────────────────────────────────────────────────────────────┐
│  Layer 1: Task Planner                                      │
│  Claude 分析問題 → 生成 JSON 研究計畫（3~4 步）              │
└───────────────────┬─────────────────────────────────────────┘
                    │
          ┌─────────┴──────────┐
          ▼                    ▼
┌──────────────────┐  ┌────────────────────┐
│  SEC EDGAR       │  │   Web Search       │
│  法說會逐字稿     │  │   即時新聞 / 分析   │
│  財報文件        │  │   市場動態          │
└────────┬─────────┘  └──────────┬─────────┘
         └──────────┬────────────┘
                    ▼
┌─────────────────────────────────────────────────────────────┐
│  Layer 3: Self-Validator  — 驗證資料充分性                   │
└───────────────────┬─────────────────────────────────────────┘
                    ▼
┌─────────────────────────────────────────────────────────────┐
│  Layer 4: Report Generator — 生成結構化 JSON 報告            │
│  摘要 / 核心發現 / 風險 / 展望 / 投資觀點                    │
└─────────────────────────────────────────────────────────────┘
```

---

## 🌐 方式一：HTML 版（Anthropic API Key）

### 前置需求

- Anthropic API Key — 前往 [console.anthropic.com/keys](https://console.anthropic.com/keys) 建立
- 瀏覽器（Chrome 90+ / Firefox 88+ / Safari 14+）

> 🔒 API Key 僅存於瀏覽器 `sessionStorage`，不會傳送至任何第三方伺服器。

### 啟動方式

直接點兩下 HTML 會被 CORS 攔截，需透過 HTTP server 開啟：

```bash
# 方法 A：Python（最簡單，無需安裝）
python -m http.server 8080
open http://localhost:8080/dexter-claude.html

# 方法 B：Node.js
npx serve .
```

或直接部署至靜態網站平台：

| 平台 | 方式 | 費用 |
|------|------|------|
| [Netlify Drop](https://app.netlify.com/drop) | 拖曳 HTML 上傳 | 免費 |
| [GitHub Pages](https://pages.github.com) | Push 至 gh-pages 分支 | 免費 |
| [Cloudflare Pages](https://pages.cloudflare.com) | 連接 GitHub Repo | 免費 |

### 使用流程

1. 開啟頁面，於對話框輸入 Anthropic API Key
2. 在輸入框輸入研究問題，或點選左側公司快速選股
3. 使用預設 Preset（NVDA 法說會展望、TSM vs INTC 比較等）
4. 點擊「執行研究」，觀察各步驟即時執行
5. 閱讀最終生成的結構化研究報告

### 費用估算

| 元件 | 費用 |
|------|------|
| SEC EDGAR 公開資料 | **免費**（須遵守 SEC 使用條款） |
| Claude Web Search | **免費**（Claude API 內建） |
| Claude Sonnet 4.6 | 按用量計費，每次研究約 **$0.01~0.05 USD** |

### 技術規格

| 項目 | 說明 |
|------|------|
| 語言 | 純 HTML + CSS + Vanilla JS |
| AI 模型 | Claude Sonnet 4.6 |
| API | Anthropic Messages API v1 |
| 外部依賴 | Google Fonts（CDN） |
| 檔案大小 | ~18KB（單一 HTML） |

---

## 💻 方式二：CLI 版（Claude 訂閱 OAuth）

透過 `claude -p` 指令驅動，直接消耗 **Pro / Max 訂閱額度**，無需另外申請 API Key。

### 前置需求

| 需求 | 版本 | 說明 |
|------|------|------|
| Node.js | 18+ | [nodejs.org](https://nodejs.org) |
| Claude Code | 最新版 | `npm i -g @anthropic-ai/claude-code` |
| Claude 訂閱 | Pro / Max | $20/月起，包含 Claude Code 使用權 |

### SEC EDGAR（CLI 必填）

SEC 要求請求須帶可辨識的 **User-Agent（含聯絡信箱）**：

```bash
# 將 yourname@email.com 換成你的真實信箱；勿用 example.com（程式會拒絕占位信箱）
export SEC_EDGAR_USER_AGENT="Dexter/1.0 (yourname@email.com)"

# 可選：只測 SEC 是否接受此 UA（應印出 200）
curl -sS -o /dev/null -w "%{http_code}\n" -A "$SEC_EDGAR_USER_AGENT" \
  "https://www.sec.gov/files/company_tickers.json"
```

### 安裝與設定

```bash
# 步驟 1：安裝 Claude Code
npm install -g @anthropic-ai/claude-code

# 步驟 2：登入 Claude 帳號
claude
# 瀏覽器彈出授權頁面，點 Authorize 完成

# 步驟 3：設定 SEC User-Agent（見上一節；信箱請改成你的）
export SEC_EDGAR_USER_AGENT="Dexter/1.0 (yourname@email.com)"

# 步驟 4：進入專案目錄
cd path/to/Cladexter
```

### 使用方式

```bash
# 互動模式（推薦）
node dexter.mjs

# 直接查詢模式（完成後自動退出）
node dexter.mjs "分析 NVIDIA 最新法說會 AI 晶片展望"
node dexter.mjs "比較 TSMC 和 Intel 近三季的毛利率趨勢"

# npm scripts
npm start
```

互動模式啟動後：

```
  DEXTER — 自主金融研究助理
  SEC EDGAR + Claude WebSearch | 消耗 Pro/Max 訂閱額度

  快速範例：
  • 分析 NVIDIA 最新法說會中 AI 晶片需求展望
  • 比較 TSMC 和 Intel 最近幾季的財報競爭態勢
  • Apple 服務業務成長趨勢及管理層指引

▶ 輸入研究問題 (或 exit 退出):
```

### 技術說明

CLI 版以 Node `spawn` 呼叫 `claude -p`；`edgar_filings` 由 Node 請求 SEC；`web_search` 步驟帶 `--allowedTools WebSearch` 與較高 `--max-turns`；規劃與報告仍走 Claude。

```
01 🧠 任務規劃      — 分解問題，生成 JSON 研究計畫
02 📄 SEC EDGAR     — 真實 10-K/10-Q/8-K 申報索引與官方連結
03 🌐 WebSearch     — Claude Code 內建網搜工具（即時）
04 ✓  自我驗證      — 確認資料來源充分
05 📋 報告生成      — 輸出結構化 JSON 研究報告
```

> **認證說明**：依據 Anthropic 2026/02 官方文件，Agent SDK 需要 API Key；但 `claude -p` CLI 本機使用走訂閱 OAuth，完全合規。

---

## 📁 專案結構

```
dexter/
├── dexter-claude.html       # HTML 版（Anthropic API Key）
├── README.md                # 本文件
└── dexter-cli/
    ├── dexter.mjs           # CLI 版主程式
    ├── package.json
    ├── CLAUDE.md            # Claude Code 專案記憶檔
    └── README.md            # CLI 版獨立說明
```

---

## ⚠️ 已知限制

- **SEC EDGAR**：CLI 為真實申報清單與連結（非全文自動解析）。**Web**：CLI 使用 **WebSearch**（依 Claude Code／訂閱額度）。HTML 使用 API **web_search** 工具；EDGAR 仍可能受 **CORS** 影響。
- **HTML 版 CORS**：需透過 HTTP server 或部署至網站，不可直接點兩下開啟。
- **非投資建議**：所有報告為 AI 生成的教育性內容，不構成投資建議。

---

## 🗺️ 未來規劃

- [ ] EDGAR：可選拉取主文件全文摘要（需節流與體積控制）
- [ ] 新增 FactSet / Morningstar MCP 支援
- [ ] HTML 版報告匯出為 PDF / Word
- [ ] 多公司比較分析模式
- [ ] CLI 版歷史研究記錄儲存（`~/.dexter/history`）

---

## 🔧 常見問題

**Q：HTML 版開啟後 API 呼叫失敗**
透過 HTTP server 開啟，不要直接點兩下 HTML 檔案。

**Q：CLI 版出現 `command not found: claude`**
```bash
npm install -g @anthropic-ai/claude-code && claude
```

**Q：CLI 版出現授權錯誤**
```bash
claude  # 重新執行，完成瀏覽器授權流程
```

**Q：我沒有 Claude 訂閱，也沒有 API Key，可以用嗎？**
Anthropic API 提供新帳號少量免費額度可以測試 HTML 版。CLI 版需要至少 Pro 訂閱（$20/月）。

---

## 📄 授權

MIT License — 自由使用、修改、分發。

---

> **免責聲明**：本工具生成的所有內容僅供教育與研究參考，不構成任何投資建議。投資有風險，請自行做足功課並諮詢專業財務顧問。

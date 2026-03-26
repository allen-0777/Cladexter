# Dexter — 自主金融研究助理

## 專案說明
Dexter 是一個使用 Claude Code CLI 驅動的自主金融研究工具。
它透過 `claude -p` 呼叫消耗 Pro/Max 訂閱額度，無需另外付費 API。

## 研究流程
1. **Task Planner** — Claude 將問題分解為 3~4 個研究步驟
2. **Quartr Search** — 模擬法說會逐字稿和財報資料查詢
3. **Web Search** — 搜尋即時財經新聞和分析師報告
4. **Self-Validator** — 確認資料充分性
5. **Report Generator** — 生成結構化 JSON 投資研究報告

## 資料來源
- Quartr Free：法說會逐字稿、財報（5,000+ 公司，免費）
- Claude Web Search：即時新聞和市場動態（Claude 內建）

## 技術架構
- 執行環境：Node.js 18+ CLI
- AI 驅動：Claude Code `claude -p` 指令（消耗訂閱額度）
- 輸出格式：`--output-format json` 結構化輸出
- 無後端、無資料庫、無額外 API Key

## 重要限制
- Quartr 資料目前為 Claude 基於公開資訊的模擬
- 所有報告僅供教育研究，不構成投資建議
- Agent SDK 需要 API Key，此 CLI 方案使用訂閱 OAuth 授權

## 使用方式
```bash
# 互動模式
node dexter.mjs

# 直接查詢模式
node dexter.mjs "分析 NVIDIA 最新法說會 AI 晶片展望"
```

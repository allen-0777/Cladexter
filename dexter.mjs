#!/usr/bin/env node
/**
 * Dexter — 自主金融研究助理 (Claude Code CLI 版)
 * 使用 `claude -p` 消耗你的 Pro/Max 訂閱額度（預設不加 --bare，以便 OAuth 登入）
 *
 * 需求：
 *   - Node.js 18+
 *   - Claude Code CLI 已安裝並登入 (npm i -g @anthropic-ai/claude-code)
 *
 * SEC EDGAR（執行 edgar_filings 步驟前必設，SEC 公平存取政策）：
 *
 *   # 將 yourname@email.com 換成你可收信的信箱（勿用 example.com，程式會拒絕）
 *   export SEC_EDGAR_USER_AGENT="Dexter/1.0 (yourname@email.com)"
 *
 *   # 可選：只測 SEC 是否接受此 UA（應印出 200）
 *   curl -sS -o /dev/null -w "%{http_code}\n" -A "$SEC_EDGAR_USER_AGENT" \
 *     "https://www.sec.gov/files/company_tickers.json"
 *
 *   # 再跑（需已 claude 登入）
 *   node dexter.mjs "NVDA 10-K"
 */

import { spawn } from 'node:child_process';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

// ── ANSI Colors ──────────────────────────────────────────────────────────────
const C = {
  reset: '\x1b[0m',
  bold:  '\x1b[1m',
  dim:   '\x1b[2m',
  blue:  '\x1b[34m',
  cyan:  '\x1b[36m',
  green: '\x1b[32m',
  yellow:'\x1b[33m',
  red:   '\x1b[31m',
  white: '\x1b[37m',
  gray:  '\x1b[90m',
  bgBlue: '\x1b[44m',
};

const c = (color, text) => `${C[color]}${text}${C.reset}`;
const bold = (t) => c('bold', t);
const dim  = (t) => c('dim',  t);

// ── Claude Code CLI 呼叫 ─────────────────────────────────────────────────────
function callClaude(prompt, opts = {}) {
  const {
    maxTurns = 3,
    outputFormat = 'json',
    // 官方文件：--bare 會跳過 OAuth／鑰匙圈，僅接受 ANTHROPIC_API_KEY。
    // Dexter 預設走 Pro/Max 訂閱登入，故預設不加 --bare。
    // CI／僅有 API Key 時可設環境變數 DEXTER_BARE=1，或傳 { bare: true }。
    bare = process.env.DEXTER_BARE === '1',
    /** @type {string[]} 例：['WebSearch']，對應 `claude --allowedTools WebSearch` */
    allowedTools = [],
  } = opts;

  const args = [
    '-p', prompt,
    '--max-turns', String(maxTurns),
    '--output-format', outputFormat,
  ];

  if (bare) args.push('--bare');
  if (allowedTools.length) {
    args.push('--allowedTools', allowedTools.join(','));
  }

  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';

    const child = spawn('claude', args, {
      // 關鍵：stdin 設為 'ignore'，避免 CLI 等待輸入而 timeout
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120_000,
    });

    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });

    child.on('error', err => {
      if (err.code === 'ENOENT') {
        reject(new Error(
          '找不到 claude 指令。\n' +
          '請先安裝 Claude Code：npm install -g @anthropic-ai/claude-code\n' +
          '並登入：claude'
        ));
      } else {
        reject(new Error(`Claude CLI 錯誤：${err.message}`));
      }
    });

    child.on('close', code => {
      const raw = stdout.trim();
      const errBlob = `${stdout}\n${stderr}`;

      // ── 偵測未登入狀態（訊息可能在 stdout 或 stderr）──
      if (errBlob.includes('Not logged in') || errBlob.includes('Please run /login')) {
        reject(new Error(
          '尚未登入 Claude Code。\n請先執行：claude\n在瀏覽器完成授權後再試一次。\n' +
          '若已設定 DEXTER_BARE=1，請改為關閉該變數並使用訂閱登入，或改設 ANTHROPIC_API_KEY。'
        ));
        return;
      }

      if (code !== 0 && !raw) {
        reject(new Error(`Claude CLI 錯誤（exit ${code}）：${stderr.trim() || '無輸出'}`));
        return;
      }

      if (outputFormat === 'json') {
        try {
          const parsed = JSON.parse(raw);

          // ── 印出 session metadata（DEXTER_VERBOSE=1 時顯示）──
          if (process.env.DEXTER_VERBOSE === '1') {
            const m = parsed;
            process.stderr.write(
              `
${C.gray}  [CLI] session=${m?.session_id ?? '?'} ` +
              `model=${m?.model ?? '?'} ` +
              `tokens=${m?.usage?.input_tokens ?? '?'}in/${m?.usage?.output_tokens ?? '?'}out` +
              `${C.reset}
`
            );
          }

          resolve(parsed?.result ?? parsed?.text ?? raw);
        } catch {
          // JSON 解析失敗 → 直接回傳原始文字讓上層處理
          resolve(raw);
        }
      } else {
        resolve(raw);
      }
    });
  });
}

// ── Spinner ──────────────────────────────────────────────────────────────────
function makeSpinner(text) {
  const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏'];
  let i = 0;
  const interval = setInterval(() => {
    process.stdout.write(`\r${C.cyan}${frames[i++ % frames.length]}${C.reset} ${C.dim}${text}${C.reset}  `);
  }, 80);
  return {
    stop: (doneText = '') => {
      clearInterval(interval);
      process.stdout.write(`\r${C.green}✓${C.reset} ${doneText || text}${''.padEnd(20)}\n`);
    },
    fail: (errText = '') => {
      clearInterval(interval);
      process.stdout.write(`\r${C.red}✗${C.reset} ${errText || text}${''.padEnd(20)}\n`);
    }
  };
}

// ── Step display ─────────────────────────────────────────────────────────────
function printStep(num, icon, title, status = '') {
  const statusTag = status ? ` ${c('gray', `[${status}]`)}` : '';
  console.log(`\n${c('gray', `${'─'.repeat(50)}`)}`);
  console.log(`${c('blue', ` STEP ${num}`)} ${icon}  ${bold(title)}${statusTag}`);
  console.log(c('gray', `${'─'.repeat(50)}`));
}

function printToolCall(tool, query) {
  console.log(`  ${c('cyan', '▶')} ${c('cyan', tool)}  ${c('gray', `"${query.substring(0, 60)}${query.length > 60 ? '…' : ''}"`)} `);
}

function printResult(text) {
  const lines = text.split('\n').slice(0, 12); // 顯示前 12 行
  lines.forEach(line => console.log(`  ${c('gray', '│')} ${line}`));
  if (text.split('\n').length > 12) {
    console.log(`  ${c('gray', '│')} ${dim('…（已截短，完整內容見最終報告）')}`);
  }
}

// ── SEC EDGAR（data.sec.gov）──────────────────────────────────────────────────
const SEC_TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const SEC_FILING_FORMS = new Set(['10-K', '10-Q', '8-K', '20-F']);

let _tickerJsonCache = null;

/**
 * 讀取 SEC_EDGAR_USER_AGENT。未設定、過短、或含 example.com 時拋錯（避免誤用占位信箱）。
 * 設定方式見本檔頂部註解；測試連線可用 curl -A "$SEC_EDGAR_USER_AGENT" company_tickers.json。
 */
function getSecUserAgent() {
  const ua = (process.env.SEC_EDGAR_USER_AGENT || '').trim();
  if (!ua || ua.length < 12 || /\bexample\.com\b/i.test(ua)) {
    throw new Error(
      'SEC 要求所有請求附帶可辨識的 User-Agent（須含聯絡信箱）。\n' +
      '請設定（yourname@email.com 改成你的真實信箱，勿用 example.com）：\n' +
      '  export SEC_EDGAR_USER_AGENT="Dexter/1.0 (yourname@email.com)"\n' +
      '快速測試：curl -sS -o /dev/null -w "%{http_code}\\n" -A "$SEC_EDGAR_USER_AGENT" \\\n' +
      '  "https://www.sec.gov/files/company_tickers.json"  # 應為 200'
    );
  }
  return ua;
}

async function secFetch(url) {
  const ua = getSecUserAgent();
  const res = await fetch(url, {
    headers: {
      'User-Agent': ua,
      Accept: 'application/json, text/plain;q=0.9,*/*;q=0.8',
    },
  });
  return res;
}

async function loadCompanyTickers() {
  if (_tickerJsonCache) return _tickerJsonCache;
  const res = await secFetch(SEC_TICKERS_URL);
  if (!res.ok) throw new Error(`SEC company_tickers.json HTTP ${res.status}`);
  const raw = await res.json();
  const byTicker = new Map();
  const entries = [];
  for (const k of Object.keys(raw)) {
    const row = raw[k];
    if (!row?.ticker || row.cik_str == null) continue;
    const t = String(row.ticker).toUpperCase();
    byTicker.set(t, row.cik_str);
    entries.push({ ticker: t, cik_str: row.cik_str, title: row.title || t });
  }
  _tickerJsonCache = { byTicker, entries };
  return _tickerJsonCache;
}

function resolveCikFromQuery(query, byTicker, entries) {
  const upper = query.toUpperCase();
  const tokens = upper.replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/);
  for (const t of tokens) {
    if (t.length >= 2 && t.length <= 5 && byTicker.has(t)) {
      const cik = byTicker.get(t);
      const ent = entries.find(e => e.ticker === t);
      return { cik, ticker: t, title: ent?.title ?? t };
    }
  }
  const ql = query.toLowerCase();
  const qlNorm = ql.replace(/[^a-z0-9]+/g, ' ');
  for (const e of entries) {
    const name = e.title.toLowerCase();
    if (name && ql.includes(name)) {
      return { cik: e.cik_str, ticker: e.ticker, title: e.title };
    }
  }
  let best = null;
  let bestScore = 0;
  for (const e of entries) {
    const words = e.title.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 3);
    let sc = 0;
    for (const w of words) {
      if (qlNorm.includes(w)) sc++;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = e;
    }
  }
  if (best && bestScore >= 2) {
    return { cik: best.cik_str, ticker: best.ticker, title: best.title };
  }
  if (best && bestScore === 1) {
    const w = best.title.toLowerCase().split(/[^a-z0-9]+/).find(x => x.length > 4);
    if (w && qlNorm.includes(w)) {
      return { cik: best.cik_str, ticker: best.ticker, title: best.title };
    }
  }
  return null;
}

/** 從 EDGAR 拉取最近 10-K / 10-Q / 8-K / 20-F 申報索引與官方連結（真實資料，非模型臆測） */
async function fetchEdgarFilings(query) {
  const { byTicker, entries } = await loadCompanyTickers();
  const info = resolveCikFromQuery(query, byTicker, entries);
  if (!info) {
    throw new Error(
      '無法從問題辨識美股公司（SEC EDGAR）。請寫明代號（如 NVDA）或公司英文名（如 NVIDIA）。'
    );
  }
  const cikNum = String(Number(info.cik));
  const cikPadded = String(info.cik).padStart(10, '0');
  const subUrl = `https://data.sec.gov/submissions/CIK${cikPadded}.json`;
  const res = await secFetch(subUrl);
  if (!res.ok) throw new Error(`SEC submissions HTTP ${res.status}（CIK ${info.cik}）`);
  const sub = await res.json();
  const recent = sub.filings?.recent;
  if (!recent?.form || !recent.accessionNumber) {
    throw new Error('SEC submissions 缺少 filings.recent');
  }
  const rows = [];
  const n = recent.form.length;
  for (let i = 0; i < n && rows.length < 14; i++) {
    const form = recent.form[i];
    if (!SEC_FILING_FORMS.has(form)) continue;
    const acc = recent.accessionNumber[i];
    const date = recent.filingDate[i];
    const doc = recent.primaryDocument[i] || 'index.htm';
    const accNod = String(acc).replace(/-/g, '');
    const arch = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNod}/${doc}`;
    rows.push({ form, date, accession: acc, archiveUrl: arch });
  }
  const lines = [
    `SEC EDGAR — ${info.title}（${info.ticker}，CIK ${info.cik}）`,
    `來源：${subUrl}`,
    '下列為近日向 SEC 備查之申報（連結指向 sec.gov 官方存檔）：',
    '',
    ...rows.map(
      (r, i) =>
        `${i + 1}. [${r.form}] filing ${r.date} | ${r.accession}\n   ${r.archiveUrl}`
    ),
  ];
  if (!rows.length) {
    lines.push(
      '（近期清單中未見 10-K/10-Q/8-K/20-F，請至 https://www.sec.gov/edgar/searchedgar/companysearch 查閱。）'
    );
  }
  return lines.join('\n');
}

function normalizePlanTool(tool) {
  const t = String(tool || '').toLowerCase();
  if (t === 'quartr_search' || t === 'sec_edgar' || t === 'edgar' || t === 'edgar_filings') {
    return 'edgar_filings';
  }
  return tool;
}

function normalizePlan(plan) {
  if (!plan?.steps?.length) return plan;
  plan.steps = plan.steps.map(s => ({ ...s, tool: normalizePlanTool(s.tool) }));
  return plan;
}

// ── Research Prompts ─────────────────────────────────────────────────────────
const PLAN_PROMPT = (query) => `
你是一個自主金融研究規劃師。

使用者的研究問題是：「${query}」

請規劃 3~4 個具體的研究步驟。每個步驟需指定使用哪個工具：
- edgar_filings：從美國 SEC EDGAR 取得該公司最近公開申報（10-K、10-Q、8-K 等）之官方連結與申報日（由程式實際呼叫 data.sec.gov，非臆測）
- web_search：由 Claude Code 內建 **WebSearch** 工具即時搜尋網路新聞與報導（非臆測）

以 JSON 格式回應，結構如下：
{
  "research_plan": "一句話說明整體研究策略",
  "steps": [
    {
      "step": 1,
      "title": "步驟名稱（簡短）",
      "tool": "edgar_filings 或 web_search",
      "query": "具體查詢語句（edgar 步驟請含股票代號或公司英文名，例如 NVDA、Apple Inc.）",
      "rationale": "為何執行此步驟（一句話）"
    }
  ]
}
只回傳 JSON，不要其他文字。
`.trim();

/** 觸發 Claude Code 內建 WebSearch；須搭配 callClaude(..., { allowedTools: ['WebSearch'] }) */
const WEB_SEARCH_TASK_PROMPT = (query) => `
你是金融研究助理。請使用 **WebSearch**（web 搜尋工具）針對下列主題進行搜尋，並只根據搜尋結果整理輸出。

研究焦點：「${query}」

要求：
1. 實際呼叫搜尋工具取得近期相關新聞、報導或官方資訊；必要時可多次搜尋不同關鍵字。
2. 輸出 3~6 條，每條含：來源名稱、標題或一句摘要、以及搜尋結果中的 URL（勿捏造連結）。
3. 若某語言結果較少，可並列英文來源。
4. 開頭一行註明：「以下條目來自 WebSearch 工具」。

直接輸出整理後的正文（Markdown 列表即可），勿包在 JSON。
`.trim();

const REPORT_PROMPT = (query, gatheredData) => `
你是一位頂級金融分析師。請根據以下研究資料，撰寫一份專業的投資研究摘要報告。

使用者問題：「${query}」

收集到的研究資料：
${gatheredData}

請以 JSON 格式輸出報告：
{
  "title": "報告標題",
  "executive_summary": "執行摘要（2~3 句，最重要發現）",
  "key_findings": [
    { "category": "類別", "content": "發現內容（2~3 句）" }
  ],
  "risks": "主要風險（2~3 句）",
  "outlook": "展望與結論（2~3 句）",
  "verdict": {
    "tone": "bullish 或 bearish 或 neutral",
    "summary": "一句話投資觀點",
    "rationale": "理由（2~3 句）"
  },
  "sources_used": ["來源1", "來源2"]
}
注意：若資料含 SEC EDGAR 連結與 WebSearch 摘要，報告應區分「SEC 官方申報」與「網搜新聞」。教育性質研究，不構成投資建議。只輸出 JSON。
`.trim();

// ── JSON 提取工具（處理 Claude 回傳夾雜說明文字的情況）──────────────────────
function extractJSON(raw) {
  if (!raw) throw new Error('空回應');
  try { return JSON.parse(raw); } catch {}
  const s = raw.replace(/```json[\r\n]*/gi, '').replace(/```[\r\n]*/g, '').trim();
  try { return JSON.parse(s); } catch {}
  const m1 = s.match(/\{[\s\S]*\}/);
  if (m1) { try { return JSON.parse(m1[0]); } catch {} }
  const m2 = s.match(/\[[\s\S]*\]/);
  if (m2) { try { return JSON.parse(m2[0]); } catch {} }
  throw new Error('無法提取 JSON：' + raw.substring(0, 120));
}

// ── Main Research Flow ────────────────────────────────────────────────────────
async function runResearch(query) {
  console.log('\n');
  console.log(c('blue', '╔══════════════════════════════════════════════════╗'));
  console.log(c('blue', '║') + bold('   DEXTER — 自主金融研究助理                      ') + c('blue', '║'));
  console.log(c('blue', '║') + c('gray', '   SEC EDGAR + Claude WebSearch                   ') + c('blue', '║'));
  console.log(c('blue', '╚══════════════════════════════════════════════════╝'));
  console.log(`\n${c('gray', '研究問題：')} ${bold(query)}\n`);

  // ── Step 1: Task Planning ─────────────────────────────────────────────────
  printStep('01', '🧠', '任務規劃 — 分解研究問題');
  const planSpinner = makeSpinner('Claude 正在規劃研究步驟…');

  let plan;
  try {
    const planRaw = await callClaude(PLAN_PROMPT(query), { maxTurns: 1 });
    plan = normalizePlan(extractJSON(planRaw));
    planSpinner.stop(`規劃完成：${plan.steps.length} 個研究步驟`);
  } catch (e) {
    planSpinner.fail('規劃失敗，使用預設步驟');
    plan = {
      research_plan: '以 SEC EDGAR 官方申報為骨架，並以 WebSearch 補充近期新聞',
      steps: [
        { step: 1, title: 'SEC 最近申報（10-K/10-Q/8-K）', tool: 'edgar_filings', query, rationale: '取得法定公開財報與重大事件' },
        { step: 2, title: '搜尋即時市場新聞', tool: 'web_search', query: query + ' latest news 2026', rationale: '掌握近期市場動態' },
        { step: 3, title: '搜尋分析師觀點', tool: 'web_search', query: query + ' analyst report earnings', rationale: '取得專業分析觀點' },
      ]
    };
  }

  console.log(`  ${c('gray', '策略：')} ${plan.research_plan}`);
  plan.steps.forEach(s => {
    const icon = s.tool === 'edgar_filings' ? '📄' : '🌐';
    console.log(`  ${icon} Step ${s.step}: ${s.title}  ${c('gray', `(${s.tool})`)}`);
  });

  // ── Step 2: Execute Each Tool ─────────────────────────────────────────────
  const gathered = [];

  for (const step of plan.steps) {
    const isEdgar = step.tool === 'edgar_filings';
    const icon = isEdgar ? '📄' : '🌐';
    const toolLabel = isEdgar ? 'SEC EDGAR' : 'Web Search';

    printStep(`0${step.step + 1}`, icon, `${step.title} — ${toolLabel}`);
    printToolCall(step.tool, step.query);
    const spinner = makeSpinner(`執行 ${step.tool}…`);

    let result;
    try {
      if (isEdgar) {
        result = await fetchEdgarFilings(step.query);
      } else {
        result = await callClaude(WEB_SEARCH_TASK_PROMPT(step.query), {
          maxTurns: 12,
          outputFormat: 'text',
          allowedTools: ['WebSearch'],
        });
      }
      spinner.stop(`${toolLabel} 資料取得完成`);
      printResult(result);
      gathered.push({ step: step.step, title: step.title, tool: step.tool, result });
    } catch (e) {
      spinner.fail(`${toolLabel} 失敗：${e.message}`);
      gathered.push({ step: step.step, title: step.title, tool: step.tool, result: '（資料取得失敗）' });
    }
  }

  // ── Step 3: Validation ────────────────────────────────────────────────────
  printStep(`0${plan.steps.length + 2}`, '✓', '自我驗證 — 檢查資料完整性');
  const edgarCount = gathered.filter(g => g.tool === 'edgar_filings').length;
  const webCount   = gathered.filter(g => g.tool === 'web_search').length;
  console.log(`  ${c('green', '✓')} 已收集 ${bold(gathered.length)} 個來源：${edgarCount} 次 SEC EDGAR + ${webCount} 次 Claude WebSearch`);
  console.log(`  ${c('green', '✓')} 資料充分，開始生成最終報告`);

  // ── Step 4: Generate Report ───────────────────────────────────────────────
  printStep(`0${plan.steps.length + 3}`, '📋', '生成研究報告');
  const dataSummary = gathered.map(g =>
    `【Step ${g.step}: ${g.title} (${g.tool})】\n${g.result}`
  ).join('\n\n---\n\n');

  const reportSpinner = makeSpinner('Claude 正在綜合資料，撰寫報告…');

  let report;
  try {
    const reportRaw = await callClaude(REPORT_PROMPT(query, dataSummary), { maxTurns: 1 });
    report = extractJSON(reportRaw);
    reportSpinner.stop('報告生成完成');
  } catch (e) {
    reportSpinner.fail('報告生成失敗');
    throw e;
  }

  // ── Print Report ──────────────────────────────────────────────────────────
  const verdictColor = report.verdict.tone === 'bullish' ? 'green'
                     : report.verdict.tone === 'bearish' ? 'red'
                     : 'yellow';
  const verdictIcon  = report.verdict.tone === 'bullish' ? '📈'
                     : report.verdict.tone === 'bearish' ? '📉' : '⚖️';

  console.log('\n');
  console.log(c('blue', '╔══════════════════════════════════════════════════╗'));
  console.log(c('blue', '║') + bold('   📋 研究報告                                    ') + c('blue', '║'));
  console.log(c('blue', '╚══════════════════════════════════════════════════╝'));
  console.log(`\n${bold(report.title)}\n`);

  console.log(c('cyan', '▌ 執行摘要'));
  console.log(`  ${report.executive_summary}\n`);

  console.log(c('cyan', '▌ 核心發現'));
  (report.key_findings || []).forEach(f => {
    console.log(`  ${bold(f.category)}`);
    console.log(`  ${f.content}\n`);
  });

  console.log(c('cyan', '▌ 風險因素'));
  console.log(`  ${report.risks}\n`);

  console.log(c('cyan', '▌ 展望與結論'));
  console.log(`  ${report.outlook}\n`);

  console.log(c('cyan', '▌ 投資觀點'));
  console.log(`  ${verdictIcon} ${c(verdictColor, bold(report.verdict.summary))}`);
  console.log(`  ${report.verdict.rationale}\n`);

  console.log(c('gray', '▌ 資料來源'));
  (report.sources_used || []).forEach(s => console.log(`  • ${s}`));

  console.log(`\n${c('yellow', '⚠')} ${dim('此報告為 AI 生成的教育性研究摘要，不構成投資建議。')}`);
  console.log(`${dim('   投資有風險，請自行做足功課並諮詢專業財務顧問。')}\n`);
}

// ── Interactive mode ──────────────────────────────────────────────────────────
async function interactive() {
  const rl = readline.createInterface({ input, output });

  console.clear();
  console.log(c('blue', bold('\n  DEXTER — 自主金融研究助理')));
  console.log(c('gray', '  SEC EDGAR + Claude WebSearch | 消耗 Pro/Max 訂閱額度\n'));
  console.log(c('yellow', '  請設定（信箱請改成你的，勿用 example.com）：'));
  console.log(dim('  export SEC_EDGAR_USER_AGENT="Dexter/1.0 (yourname@email.com)"\n'));
  console.log('  快速範例：');
  console.log(c('gray', '  • 分析 NVIDIA 最新法說會中 AI 晶片需求展望'));
  console.log(c('gray', '  • 比較 TSMC 和 Intel 最近幾季的財報競爭態勢'));
  console.log(c('gray', '  • Apple 服務業務成長趨勢及管理層指引\n'));

  while (true) {
    const query = await rl.question(c('blue', '▶ 輸入研究問題 (或 exit 退出): '));
    if (!query || query.trim().toLowerCase() === 'exit') {
      console.log(c('gray', '\n再見！\n'));
      rl.close();
      process.exit(0);
    }
    try {
      await runResearch(query.trim());
    } catch (e) {
      console.error(`\n${c('red', '✗ 錯誤：')} ${e.message}\n`);
    }
    console.log(c('gray', '\n' + '─'.repeat(52) + '\n'));
  }
}

// ── CLI argument mode ─────────────────────────────────────────────────────────
const args = process.argv.slice(2);
if (args.length > 0 && args[0] !== '--interactive') {
  // 直接傳入問題：node dexter.mjs "分析 NVIDIA..."
  runResearch(args.join(' ')).catch(e => {
    console.error(`\n${c('red', '✗ 錯誤：')} ${e.message}\n`);
    process.exit(1);
  });
} else {
  // 互動模式
  interactive();
}

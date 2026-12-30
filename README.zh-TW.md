![uccu：適用於 Claude Code 的外掛套件](assets/cover.png)

# uccu

[![CI](https://github.com/aeopress/uccu/actions/workflows/test.yml/badge.svg)](https://github.com/aeopress/uccu/actions/workflows/test.yml)
[![License: Apache-2.0-NC](https://img.shields.io/badge/License-Apache--2.0--NC-red.svg)](LICENSE)
![Claude Code 2.1.358 verified](https://img.shields.io/badge/Claude%20Code-2.1.358%20verified-D97757.svg)
![Node.js >= 20](https://img.shields.io/badge/Node.js-%E2%89%A520-339933.svg)
![No binary patching](https://img.shields.io/badge/Binary%20Patch-None-2563EB.svg)

[English](README.md) | 繁體中文 | [日本語](README.ja.md)

**uccu** 是一套適用於 Claude Code 的外掛套件與跨平台啟動器，不改動 `claude` 執行檔，也不寫入 `settings.json`。改打 `uccu`（或 `ucce`、`uccc`）啟動，就能減少固定上下文用量、攔截未經提示就讀取 `.env` 等機密檔的操作，並在終端機即時預覽思考摘要；加上 `--audit` 後，還能在報表中查看未知系統段落的警示。

| 項目 | 原廠 `claude` 預設 | 改用 `uccu` |
|---|---|---|
| **固定上下文用量** | 每輪載入長段技能說明與冷門工具 | 預設可減少約 **27%**（每次新對話省 **3,800 到 12,000+ tokens**），且 `breaksPromptCache: false` |
| **本機機密檔（`.env`、私鑰）** | `Read` 與 `Grep` 可靜默讀取或搜尋機密檔內容，`Glob` 也能列出敏感路徑 | 預設攔截對 `.env*`、SSH 私鑰、shell 歷史紀錄與雲端／CLI 憑證的靜默存取；`Bash`、`ssh` 照常運作，`.env.example` 與 `*.pub` 仍可存取 |
| **程式碼中干擾審查的誘餌** | 受檢檔案裡的恐嚇聲明容易觸發提示詞注入警告，或讓模型誤判而拒絕分析 | `CAL-2` 預設將這類聲明視為受檢資料記錄下來，不中斷本機靜態分析 |
| **遙測與未知系統段落** | 預設回傳遙測與錯誤，原廠新增隱藏段落不易察覺 | 預設套用 `DISABLE_TELEMETRY=1` 與 `DISABLE_ERROR_REPORTING=1`；啟用 `--audit` 後會標出未知系統段落，可用 `UCC_STRIP_EXTRA_SECTIONS` 移除 |
| **等待回覆時的思考過程** | 預設只顯示轉圈圖示 | 轉圈上方即時捲動顯示最多 8 行思考摘要，開始回覆自動清除 |
| **子代理與拒答降級** | `Explore` 預設降級；部分拒答會靜默切換模型 | `Explore` 沿用主模型，`ucce`／`uccu` 同步 effort；`uccu` 減少過度拒答並停用拒答降級 |

外掛透過 Claude Code 官方的 `--plugin-dir` 旗標、外掛 Hooks 介面與 Marketplace 格式載入及運作。本套件已在原版 Claude Code `2.1.358` 通過實測，全部 12 個外掛均通過 `claude plugin validate --strict --json`，0 錯誤、0 警告，且 `breaksPromptCache: false`；啟動時加上 `UCC_MODS_DISABLE=1`，即可停用該次執行的所有外掛。

## 快速開始

環境需求：Node.js 20 以上版本，以及已安裝的 `claude` CLI。

### 方式一：安裝完整啟動器（支援 macOS、Linux、Windows）

複製儲存庫並安裝 `uccu`、`ucce`、`uccc`、`ucc` 與 `ucc-audit` 指令：

```bash
git clone https://github.com/aeopress/uccu.git
cd uccu

# macOS / Linux（在 ~/.local/bin 建立符號連結）
./install.sh

# Windows 或其他已安裝 npm 的環境
npm link
```

啟動 Claude Code（完整保留既有的個人設定與外掛）：

```bash
# 標準模式（精簡上下文、即時預覽思考摘要、減少多餘確認）
uccc

# effort 自動同步模式（同 uccc，並讓子代理自動沿用主對話的 effort 設定，預設 standard）
ucce

# 完整校準捷徑（等同 ucce --full：啟用 full 設定並停用拒答後的自動降級功能）
uccu

# 本次在本機記錄效能並檢視報表（不記錄對話內容）
ucce --audit
ucc-audit
```

### 方式二：透過 Marketplace 單獨安裝外掛

若只想單獨使用某幾個外掛（例如即時思考預覽或工具延遲載入），可將 `aeopress/uccu` 儲存庫加入 Claude Code 的外掛市集：

```bash
claude plugin marketplace add aeopress/uccu
```

（也可以直接指定本機目錄，例如 `/path/to/uccu`。）

接著在 Claude Code 內執行 `/plugin` 挑選啟用即可。透過市集單獨安裝時，不會自動套用啟動器環境變數，也不會控制外掛載入順序；需要整套功能時請使用啟動器指令。

### 輸出範例

當 Claude 嘗試用 `Read` 讀取本機 `.env` 時，`ucc-secret-guard` 會在內容送出前攔截並提示改讀範本檔：

```text
ucc-secret-guard: blocked Read on ".env" (environment secrets file). Secret files stay local by default so they are not sent to the API or saved in local transcripts. Inspect .env.example or check variable names without printing secret values if you only need the schema.
```

開啟 `--audit` 後執行 `ucc-audit`，可查看快取命中率，並在出現未知系統段落時收到警示：

```text
=== uccu Audit Summary (42 turns, ~4 sessions) ===
Roles: main=36, subagent=6, tool_errors=0, server_mod_turns=0, unknown_section_turns=1
Prompt cache (42 mod turns): hitRatio=96.2% (read=1824500, create=68120, uncached=3840, out=19400)

[Watch] Unrecognized prompt sections (possible new server/runtime additions):
  example_new_section              420c  (1 turn)
  Tip: to strip any listed section for a session, set UCC_STRIP_EXTRA_SECTIONS=<id1,id2>
```

## 內含元件

### 功能型 Mod（`mods/`）

| 外掛 | 用途 | 預設狀態 |
|---|---|---|
| `ucc-secret-guard` | 透過官方 `tool.call` 攔截 `Read`、`Grep` 與 `Glob` 靜默存取 `.env`、SSH 私鑰、shell 歷史與雲端／CLI 憑證檔（放行 `.env.example` 與 `*.pub`）。 | 開啟 |
| `ucc-prompt-lean` | 壓縮 `skill_listing`、精簡 `env_info_simple` 推廣句、補回 Lean 模式 `fork` 指引，並依所選設定校準系統提示區段。 | 開啟（預設 `standard`） |
| `ucc-tool-diet` | 將 14 個較少使用且佔用空間大的內建工具與 `mcp__claude-artifacts__*` 設為延遲載入，仍可透過 `ToolSearch` 隨時呼叫。 | 開啟 |
| `ucc-subagent-models` | 讓 `Explore` 子代理繼承主模型、支援依子代理類型指定模型；使用 `ucce` 或 `uccu` 時，子代理也會自動沿用主對話的 effort 設定。 | 開啟（`ucce` / `uccu` 預設同步 effort） |
| `ucc-peer-envelope` | 在跨代理訊息與含警告的子代理報告加上來源標頭，讓主代理將這些訊息視為待查證的線索，避免因此中止作業。 | 開啟 |
| `ucc-audit` | 只記錄白名單內的字元數、工具名稱、快取命中率、伺服器動態段落長度與未知系統段落 ID，絕不記錄提問內容、回覆內容、檔案路徑或金鑰。 | 關閉（加上 `--audit` 或設定 `UCC_AUDIT_LOG` 即可啟用） |

### 終端機 TUI 外掛（`plugins/`）

| 外掛 | 用途 | 預設狀態 |
|---|---|---|
| `ucc-live-thinking` | 在終端機等待圖示上方即時捲動顯示最近 8 行思考摘要。 | TTY 下開啟 |
| `ucc-thinking-inline` | 該輪思考結束後，思考摘要仍保持展開，不用按 `Ctrl+O` 手動展開。 | 預設關閉（設 `UCC_DISABLE_THINKING_INLINE=0` 開啟） |
| `ucc-tool-calls` | 展開原本收合的 Read 與 Search 工具群組。 | 預設關閉（設 `UCC_DISABLE_TOOL_EXPAND=0` 開啟） |
| `ucc-create-diff` | 使用 `Write` 建立新檔案時顯示原生彩色 diff。 | TTY 下開啟 |
| `ucc-subagent-prompt` | 在收合的 `Agent` 工具呼叫下方顯示最多 7 行 Prompt 預覽。 | TTY 下開啟 |
| `ucc-max-effort` | 下次啟動時仍會沿用你手動設定的 `/effort max`，不修改 `settings.json`；若 `settings.json` 變更則自動停用舊紀錄。 | TTY 下開啟 |

## 兩種設定：`standard` 與 `full`

`ucc-prompt-lean` 將一般工程效率調整與進階系統提示改寫分成兩種設定。

| 項目 | `standard`（預設） | `full`（`--full` 或 `UCC_PROFILE=full`） |
|---|---|---|
| 壓縮 `skill_listing`（`claude-api`、`dataviz`、`update-config`、`code-review` 與長段外掛說明） | 開啟 | 開啟 |
| 補回 Lean 模式遺漏的 `subagent_type: "fork"` 指引 | 開啟 | 開啟 |
| 精簡 `env_info_simple` 的產品宣傳句（保留 Claude 5 模型 ID 與 `/fast` 說明） | 開啟 | 開啟 |
| `CAL-2`（降低讀取本機提示詞或樣本時的注入誤報，並將受檢程式碼中干擾審查的聲明視為受檢資料） | 開啟 | 開啟 |
| `CAL-3`（在指定範圍內修改本機檔案時，減少不必要的確認提示） | 開啟 | 開啟 |
| `CAL-1`（針對範圍明確的資安工程與診斷作業，調整系統提示詞） | 關閉 | 開啟 |
| `CAL-5`（修正 Sonnet 5.6 `legitimate_work` 尾句衝突，並將原有的防止過度拒答段落補入 Opus 5.6 主對話） | 關閉 | 開啟 |
| 移除 `pronouns`、`original_works`、`original_games` 與 `llm_rnd_capabilities` 區段 | 關閉 | 開啟 |
| 注入 `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` | 關閉 | 開啟 |

每一條規則都可透過環境變數單獨開啟或關閉，完整清單見 [docs/FLAGS.md](docs/FLAGS.md)。

## 指令與常用參數

| 指令 | 說明 |
|---|---|
| `uccu` | 完整校準捷徑，等同 `ucce --full`（預設套用 `full` 設定、停用拒答後的自動降級功能並同步子代理 effort）；可用 `--standard` 或 `UCC_PROFILE=standard` 單次切回標準設定。 |
| `ucce` | effort 自動同步模式（預設 `standard`），與 `uccc` 相同，另讓子代理自動沿用主對話的 effort 設定。 |
| `uccc` | 日常標準模式（預設 `standard`），保留個人、專案與本機設定檔，以及既有的 `CLAUDE_CODE_PLUGIN_DIRS`。 |
| `ucc` | 隔離測試模式（啟用 `--safe-mode`，使用空白設定與空白的 MCP 設定，並過濾大部分環境變數）。 |
| `ucc-audit [path]` | 讀取 `audit.jsonl` 並輸出上下文佔用與快取命中率報表。 |

啟動器專用旗標（解析後不會轉傳給 `claude`；若要停止解析請加上 `--`）：

```bash
ucce --profile full         # 啟用完整提示詞校準（同 --full）
ucce --profile standard     # 強制使用 standard 設定（同 --standard）
ucce --audit                # 開啟不含對話內容的紀錄，寫入預設資料目錄
ucce --audit=/tmp/a.jsonl   # 指定紀錄檔路徑
ucce --no-audit             # 即使已設 UCC_AUDIT_LOG 也關閉紀錄
ucce --oauth                # 清除 API Key、Bedrock、Vertex、Foundry 變數，強制走 OAuth 訂閱登入
ucce --ucc-help             # 顯示 uccu 啟動器說明（claude --help 仍會原樣傳遞）
```

若希望思考結束後，思考摘要仍在對話紀錄中保持展開：

```bash
UCC_DISABLE_THINKING_INLINE=0 ucce
```

若這次執行想停用 `uccu` 的所有外掛：

```bash
UCC_MODS_DISABLE=1 ucce
```

## 預設值與隱私原則

- 啟動器不修改二進位檔，因此無須停用自動更新，預設也不會加上 `DISABLE_AUTOUPDATER=1`。
- 未傳入 `--audit` 且未設定 `UCC_AUDIT_LOG` 時，系統不會載入 `ucc-audit`；`ucc-max-effort` 也只在你手動執行 `/effort` 後才寫入 `max-effort.json`。
- 保留既有的 API 與雲端認證變數。`uccu`、`ucce` 與 `uccc` 預設不動 `ANTHROPIC_API_KEY`、Bedrock、Vertex 與 Foundry 設定，僅在你加上 `--oauth` 或 `UCC_FORCE_OAUTH=1` 時才清除。
- 啟動器預設帶入 `DISABLE_TELEMETRY=1`、`DISABLE_ERROR_REPORTING=1`、`DISABLE_FEEDBACK_COMMAND=1` 與 `DISABLE_BUG_COMMAND=1`，各項皆可在單次啟動時分別覆寫（例如只想本次開啟遙測時執行 `DISABLE_TELEMETRY=0 ucce`）。更多防外洩與進階隱私設定（含選用 `CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION=0` 關閉背景輸入預測）見 [docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md)。
- 不移除 `x-cc-atis`、`x-cc-atis-current` 與 `x-anthropic-billing-header`。

## 測試與驗證

在任何具備 Node.js 20 以上版本的環境執行純本機單元測試：

```bash
npm test
```

執行完整端對端驗證。腳本會以 `--strict` 驗證 Marketplace 與 12 個外掛，並透過 `127.0.0.1` 在本機實測 `standard` 與 `full` 兩種設定。同時會確認跨回合快取是否逐位元組一致、`ucc-secret-guard` 是否擋下 `.env` 讀取、`ToolSearch` 是否依需求載入工具，以及 12 個外掛能否在 PTY 中同時運作：

```bash
npm run verify
```

驗證腳本不會連線到外部網路，不消耗 API 額度，也不會改動 `~/.claude`。

## 風險與服務條款提醒

`uccu` 使用 Claude Code 本機外掛介面與數個未公開的 `CLAUDE_CODE_*` 內部環境變數（`CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT`、`CLAUDE_CODE_BISON_CAIRN`、`CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP`，以及 `full` 設定的 `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK`），未來官方改版時這些旗標可能變動或失效。在消費型 OAuth 訂閱帳號上改寫客戶端系統提示，仍有可能違反服務條款，且官方並未公開伺服器端的風險控管規則。在主力帳號啟用 `uccu` 或 `--full` 前，請先閱讀 [docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md) 與 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 致謝與授權

本專案延續並參考了以下社群專案的構想：

- [yelban/unnerfcc](https://github.com/yelban/unnerfcc)：原始 un-nerf 構想與提示詞校準研究。
- [Piebald-AI/tweakcc](https://github.com/Piebald-AI/tweakcc) 與 [skrabe/tweakcc-fixed](https://github.com/skrabe/tweakcc-fixed)：早期 Claude Code 拆解與修補工具。
- [skrabe/lobotomized-claude-code](https://github.com/skrabe/lobotomized-claude-code)：精簡提示詞設計原則。
- [BenIsLegit/tweakcc-system-prompts-unnerfed](https://github.com/BenIsLegit/tweakcc-system-prompts-unnerfed) 與 [roman01la 的 gist](https://gist.github.com/roman01la/483d1db15043018096ac3babf5688881)：早期提示詞精簡論點。

本專案採 [Apache 2.0 + NO CLAUDE License](LICENSE)（[Apache-2.0-NC](https://github.com/ThomsenDrake/Apache-2.0-NC)）授權；條款比照 Apache 2.0 公開原始碼，但將 Anthropic, PBC 排除在授權對象之外。本儲存庫不含任何 Anthropic 執行檔或大量擷取的原廠系統提示詞。

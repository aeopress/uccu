![uccu: Claude Code 向けプラグイン集](assets/cover.png)

# uccu

[![CI](https://github.com/aeopress/uccu/actions/workflows/test.yml/badge.svg)](https://github.com/aeopress/uccu/actions/workflows/test.yml)
[![License: Apache-2.0-NC](https://img.shields.io/badge/License-Apache--2.0--NC-red.svg)](LICENSE)
![Claude Code 2.1.358 verified](https://img.shields.io/badge/Claude%20Code-2.1.358%20verified-D97757.svg)
![Node.js >= 20](https://img.shields.io/badge/Node.js-%E2%89%A520-339933.svg)
![No binary patching](https://img.shields.io/badge/Binary%20Patch-None-2563EB.svg)

[English](README.md) | [繁體中文](README.zh-TW.md) | 日本語

**uccu** は、`claude` 本体や `settings.json` を書き換えずに使える Claude Code 向けのプラグイン集とクロスプラットフォーム起動ツールです。`claude` の代わりに `uccu`（または `ucce`、`uccc`）で起動すると、固定コンテキストの削減、機密ファイルへの無断アクセス防止、思考要約のリアルタイム表示（TTY のみ）が有効になります。`--audit` を付けるか `UCC_AUDIT_LOG` を指定すれば、システムプロンプト内の未知のセクションも検知できます。

| 項目 | 標準の `claude` | `uccu` を使う場合 |
|---|---|---|
| **固定コンテキスト** | 毎ターン長いスキル説明と使用頻度の低いツールを読み込む | 初期設定のまま約 **27%** 削減（新規会話 1 回あたり **3,800〜12,000+ トークン** 節約）。`breaksPromptCache: false` |
| **機密ファイル（`.env`、秘密鍵）** | `Read` や `Grep` で確認なしに中身を読まれたり、`Glob` で機密ファイルのパスが見つかったりする場合がある | `.env*`、SSH 秘密鍵、シェル履歴、クラウド／CLI 認証ファイルへのアクセスを初期設定でブロック。`Bash`、`ssh`、`.env.example`、`*.pub` はそのまま利用可能 |
| **コード内の監査妨害文言** | 調査対象のファイルに含まれる警告文をプロンプトインジェクションと誤認したり、調査を拒否したりする場合がある | `CAL-2` により監査を妨げたり拒否を促したりする定型文を信頼できない調査データとして扱い、ローカルの静的解析を継続 |
| **テレメトリと未知のセクション** | テレメトリやエラー報告を送信する。サーバー側で動的に追加されたセクションは利用者が把握しにくい | `DISABLE_TELEMETRY=1` と `DISABLE_ERROR_REPORTING=1` を初期設定。`--audit` で未知のエンジンセクションを検知し、`UCC_STRIP_EXTRA_SECTIONS` で除外可能 |
| **思考中の表示** | スピナーのみ表示 | スピナー上部に思考要約を最大 8 行でリアルタイム表示し、応答が始まると非表示にする |
| **サブエージェントと自動ダウングレード** | `Explore` では下位のモデルが使われ、拒否時に自動でモデルが切り替わる場合がある | `Explore` はメインモデルを継承し、`ucce`／`uccu` で effort を自動同期。`uccu` は過剰拒否を抑え、拒否後の自動ダウングレードも無効化 |

内部では Claude Code の `--plugin-dir`、Hooks API、Marketplace 形式を使用しています。公式バイナリの Claude Code `2.1.358` で全 12 個のプラグインを `claude plugin validate --strict --json` で検証した結果、いずれもエラー 0 件、警告 0 件、`breaksPromptCache: false` でした。`UCC_MODS_DISABLE=1` を付ければ 1 回だけ全プラグインを無効にできます。

## クイックスタート

必要な環境は Node.js 20 以上と、インストール済みの `claude` CLI です。

### 方法 1: フルランチャーを使う（macOS / Linux / Windows）

リポジトリを取得し、`uccu`、`ucce`、`uccc`、`ucc`、`ucc-audit` の各コマンドをインストールします。

```bash
git clone https://github.com/aeopress/uccu.git
cd uccu

# macOS / Linux（~/.local/bin にシンボリックリンクを作成します）
./install.sh

# Windows または npm が使える環境
npm link
```

既存の設定やプラグインを保ったまま Claude Code を起動できます。

```bash
# 標準モード（コンテキスト削減、思考要約のリアルタイム表示、過剰確認の抑制）
uccc

# effort 自動同期モード（uccc に加え、サブエージェントの effort をメイン会話と自動同期、既定は standard）
ucce

# full プロファイル用ショートカット（ucce --full と同じ: full プロファイルを適用し、拒否時の自動ダウングレードを無効化）
uccu

# 本文は記録せず、メタデータのみを記録してレポートを表示します
ucce --audit
ucc-audit
```

### 方法 2: Marketplace から必要なプラグインだけ導入する

ラッパー CLI を使わずに思考要約のリアルタイム表示やツールの遅延読み込みなど、一部の機能だけを使いたい場合は、リポジトリをプラグインマーケットプレイスとして登録します。

```bash
claude plugin marketplace add aeopress/uccu
```

（ローカルのディレクトリ `/path/to/uccu` を指定することもできます。）

登録後、Claude Code 内の `/plugin` から必要なプラグインを有効にしてください。Marketplace から個別に導入すると、起動時の環境変数や読み込み順序は制御されません。一式を使う場合はランチャーから起動してください。

### 出力例

Claude がローカルの `.env` を `Read` しようとすると、`ucc-secret-guard` が送信前にブロックします。

```text
ucc-secret-guard: blocked Read on ".env" (environment secrets file). Secret files stay local by default so they are not sent to the API or saved in local transcripts. Inspect .env.example or check variable names without printing secret values if you only need the schema.
```

`--audit` を付けて起動したあとに `ucc-audit` を実行すると、キャッシュヒット率と未知のエンジンセクションの警告を確認できます。

```text
=== uccu Audit Summary (42 turns, ~4 sessions) ===
Roles: main=36, subagent=6, tool_errors=0, server_mod_turns=0, unknown_section_turns=1
Prompt cache (42 mod turns): hitRatio=96.2% (read=1824500, create=68120, uncached=3840, out=19400)

[Watch] Unrecognized prompt sections (possible new server/runtime additions):
  example_new_section              420c  (1 turn)
  Tip: to strip any listed section for a session, set UCC_STRIP_EXTRA_SECTIONS=<id1,id2>
```

## 含まれるプラグイン

### 機能 Mod（`mods/`）

| プラグイン | 役割 | 初期状態 |
|---|---|---|
| `ucc-secret-guard` | 公式の `tool.call` フックを使い、`.env`、SSH 秘密鍵、シェル履歴、クラウド／CLI 認証ファイルへの無断の `Read`、`Grep`、`Glob` をブロックします（`.env.example` と `*.pub` は許可します）。 | 有効 |
| `ucc-prompt-lean` | `skill_listing` を圧縮し、`env_info_simple` の宣伝文を削除します。あわせて Lean モードの `fork` 指針を補完し、プロファイル別にシステムプロンプトを調整します。 | 有効（初期プロファイルは `standard`） |
| `ucc-tool-diet` | 使用頻度が低くサイズが大きい 14 個の組み込みツールと `mcp__claude-artifacts__*` を `ToolSearch` 経由の遅延読み込みに切り替えます。必要なときはそのまま呼び出せます。 | 有効 |
| `ucc-subagent-models` | `Explore` サブエージェントに親モデルを継承させ、種別ごとのモデル指定に加え、`ucce` / `uccu` では effort を自動同期します。 | 有効（`ucce` / `uccu` では effort 同期も既定で有効） |
| `ucc-peer-envelope` | 別エージェントからの通知や警告付きレポートに簡潔な出典ヘッダーを付け、強制停止の指示ではなく検証すべき手がかりとして扱うよう促します。 | 有効 |
| `ucc-audit` | 文字数、ツール名、キャッシュヒット率、サーバー由来の動的プロンプト長、未知のエンジンセクション ID といった許可リスト項目だけをローカル JSONL に記録します。プロンプト本文、応答、ファイルパス、秘密情報は保存しません。 | 無効（`--audit` で有効化） |

### ターミナル UI プラグイン（`plugins/`）

| プラグイン | 役割 | 初期状態 |
|---|---|---|
| `ucc-live-thinking` | 実行中の思考要約をターミナルのスピナー上部に最大 8 行でリアルタイム表示します。 | TTY で有効 |
| `ucc-thinking-inline` | 完了した思考ブロックを `Ctrl+O` なしで展開したまま残します。 | 初期設定で無効（`UCC_DISABLE_THINKING_INLINE=0` で有効化） |
| `ucc-tool-calls` | 折りたたまれた Read や Search のツールグループを展開表示します。 | 初期設定で無効（`UCC_DISABLE_TOOL_EXPAND=0` で有効化） |
| `ucc-create-diff` | `Write` による新規ファイル作成をカラー diff 形式で表示します。 | TTY で有効 |
| `ucc-subagent-prompt` | 折りたたまれた `Agent` 呼び出しの下に最大 7 行の Prompt プレビューを表示します。 | TTY で有効 |
| `ucc-max-effort` | `/effort max` を手動で指定すると、`settings.json` を書き換えずにセッションをまたいでその設定を保持します。`settings.json` が変更された場合は自動でリセットします。 | TTY で有効 |

## 2 つのプロファイル: `standard` と `full`

`standard` では開発効率の向上を目的とした変更を適用し、`full` では好みが分かれるプロンプトの変更も加えます。

| 項目 | `standard`（`uccc` / `ucce` の初期設定） | `full`（`uccu`、`--full`、または `UCC_PROFILE=full`） |
|---|---|---|
| `skill_listing` の圧縮（`claude-api`、`dataviz`、`update-config`、`code-review`、プラグインの長い説明文） | 有効 | 有効 |
| Lean モードでの `subagent_type: "fork"` 指針の補完 | 有効 | 有効 |
| `env_info_simple` の製品案内文の削除（モデル ID と `/fast` の説明は保持） | 有効 | 有効 |
| `CAL-2`（ローカルのプロンプトや検証用ファイルを扱う際のインジェクション誤検知を抑え、コード内の監査を妨げる定型文も調査データとして扱う） | 有効 | 有効 |
| `CAL-3`（依頼範囲内のローカル編集に対するチャットでの冗長な確認を抑制） | 有効 | 有効 |
| `CAL-1`（明示された作業範囲でのセキュリティ検証・診断作業の調整） | 無効 | 有効 |
| `CAL-5`（Sonnet 5.6 の `legitimate_work` 末尾の矛盾を修正し、Opus 5.6 のメイン会話に、過剰な拒否を抑えるための対策を追加） | 無効 | 有効 |
| `pronouns`、`original_works`、`original_games`、`llm_rnd_capabilities` の削除 | 無効 | 有効 |
| `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` の設定 | 無効 | 有効 |

各ルールは環境変数で個別に切り替えられます。一覧は [docs/FLAGS.md](docs/FLAGS.md) を参照してください。

## コマンドと主なオプション

| コマンド | 用途 |
|---|---|
| `uccu` | `ucce --full` のショートカットです。既定で `full` プロファイルを使い、拒否時の自動ダウングレードを無効にし、サブエージェントの effort 同期を有効にします（`--standard` や `UCC_PROFILE=standard` で 1 回だけ標準へ戻せます）。 |
| `ucce` | `uccc` の内容（既定 `standard`）に加え、サブエージェントの effort をメイン会話の設定に自動で揃えます。 |
| `uccc` | 通常利用向けモード（既定 `standard`）です。ユーザー、プロジェクト、ローカルの各設定と `CLAUDE_CODE_PLUGIN_DIRS` を引き継ぎます。 |
| `ucc` | 分離テスト用モードです。`--safe-mode`、空の設定、空の MCP 構成、最小限の環境変数で起動します。 |
| `ucc-audit [path]` | オプトインで記録した `audit.jsonl` から集計レポートを出力します。 |

ラッパー専用フラグは `claude` へ渡す前に処理されます。以降の引数をそのまま渡したい場合は `--` を挟んでください。

```bash
ucce --profile full         # full プロファイルで起動します（--full と同じ）
ucce --profile standard     # standard プロファイルを明示します（--standard と同じ）
ucce --audit                # 既定のデータディレクトリにメタデータのみのログを記録します
ucce --audit=/tmp/a.jsonl   # ログの出力先を指定します
ucce --no-audit             # UCC_AUDIT_LOG が設定されていても記録を止めます
ucce --oauth                # API キーや Bedrock/Vertex/Foundry 関連の変数を外して OAuth ログインを使います
ucce --ucc-help             # uccu のヘルプを表示します（claude --help はそのまま通ります）
```

完了した思考ブロックを展開したままにしたい場合は、次のように起動してください。

```bash
UCC_DISABLE_THINKING_INLINE=0 ucce
```

1 回だけ `uccu` のすべてのプラグインを無効にして起動することもできます。

```bash
UCC_MODS_DISABLE=1 ucce
```

## 初期設定とプライバシー方針

- バイナリ改変を行わないため、自動更新は止めません。以前のパッチ型ツールと違い、初期状態では `DISABLE_AUTOUPDATER=1` を設定しません。
- `--audit` や `UCC_AUDIT_LOG` を指定しない限り `ucc-audit` は読み込まれません。`ucc-max-effort` も `/effort` を実行したときだけ `max-effort.json` を更新します。
- 既存の認証設定を維持します。`uccu`、`ucce`、`uccc` は `--oauth` または `UCC_FORCE_OAUTH=1` を付けない限り、`ANTHROPIC_API_KEY` や Bedrock、Vertex、Foundry の環境変数を消しません。
- 初期設定で `DISABLE_TELEMETRY=1`、`DISABLE_ERROR_REPORTING=1`、`DISABLE_FEEDBACK_COMMAND=1`、`DISABLE_BUG_COMMAND=1` を設定します。必要に応じて `DISABLE_TELEMETRY=0 ucce` のように上書きできます。機密ファイルの漏えい対策や追加のプライバシー設定（`CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION=0` による入力予測の無効化など）は [docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md) にまとめています。
- 元のヘッダーは改変しません。`x-cc-atis`、`x-cc-atis-current`、`x-anthropic-billing-header` はそのまま送信します。

## テストと検証

Node.js 20 以上があれば外部パッケージなしで単体テストを実行できます。

```bash
npm test
```

エンドツーエンド検証では、Marketplace と全 12 プラグインの `--strict` 検証、`127.0.0.1` のモックサーバーを使った `standard` / `full` 両プロファイルの通信確認を行います。さらに、複数ターンにわたってキャッシュが一致するか、`ucc-secret-guard` が `.env` の読み込みを防げるか、`ToolSearch` で遅延読み込みができるか、全 12 個のプラグインが PTY 上で同時に動作するかどうかを確認します。

```bash
npm run verify
```

検証は外部ネットワークへ接続せず、API クォータも消費しません。`~/.claude` の内容も変更しません。

## リスクと利用規約に関する注意

`uccu` は Claude Code のローカルプラグイン API に加え、非公開の `CLAUDE_CODE_*` 環境変数（`CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT`、`CLAUDE_CODE_BISON_CAIRN`、`CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP`、および `full` モードの `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK`）を使用します。これらの変数は今後のアップデートで仕様が変わるか、機能しなくなる可能性があります。また個人向け OAuth サブスクリプションでクライアント側のシステムプロンプトを変更する場合、利用規約上のリスクが伴います。メインアカウントで `uccu` または `--full` を使う前に、[docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md) と [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) を確認してください。

## 謝辞とライセンス

本プロジェクトは以下の先行プロジェクトの考え方を参考にしています。

- [yelban/unnerfcc](https://github.com/yelban/unnerfcc)（プロンプト調整の出発点となった研究）
- [Piebald-AI/tweakcc](https://github.com/Piebald-AI/tweakcc) および [skrabe/tweakcc-fixed](https://github.com/skrabe/tweakcc-fixed)（Claude Code の解析・パッチ基盤）
- [skrabe/lobotomized-claude-code](https://github.com/skrabe/lobotomized-claude-code)（最小限のプロンプト設計に関する知見）
- [BenIsLegit/tweakcc-system-prompts-unnerfed](https://github.com/BenIsLegit/tweakcc-system-prompts-unnerfed) および [roman01la の gist](https://gist.github.com/roman01la/483d1db15043018096ac3babf5688881)（初期のプロンプト方針）

ライセンスは [Apache 2.0 + NO CLAUDE License](LICENSE)（[Apache-2.0-NC](https://github.com/ThomsenDrake/Apache-2.0-NC)）です。Anthropic, PBC を除くすべての利用者に対して Apache 2.0 相当の条件で公開されており、Anthropic の実行ファイルや抽出したシステムプロンプト本体は一切再配布していません。

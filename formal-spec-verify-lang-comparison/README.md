# 形式仕様記述・検証ツール比較（証券会社 特定口座チェック業務）

同じドメイン（**証券会社の特定口座チェック業務**）を **17 種類の形式仕様記述言語・検証ツール** で実装し、パラダイム・得意領域・書き味・CLI での検証ワークフローを比較するためのサンプル集です。

共通のドメインモデル・口座ステータス判定ルール・不変条件・ツール別の省略範囲は **[`SPEC.md`](./SPEC.md)** にまとめています。

## 共通題材の概要

証券会社のバックオフィスにおける特定口座チェック業務として、入力値・口座状態から優先度順に口座ステータス（`AccountStatus`）を判定し、業務不変条件を検証します。

- **主なチェック項目**
  1. 重複開設の防止（1 金融機関 1 口座制限、`accountCount >= 1`） → `RejectedDuplicate`
  2. マイナンバー告知状況 → `PendingMyNumber`
  3. 源泉徴収区分の変更期限（年初最初の譲渡・配当受入れ前まで） → `RejectedChangeLocked`
  4. 源泉徴収なし口座での配当受入禁止 → `ErrorDividendWithoutWithholding`
  5. 源泉徴収あり・配当受入あり時の「株式数比例配分方式」必須 → `ErrorDividendMethodMismatch`
  6. 他社移管データの取得日・取得価額照合 → `ErrorTransferMismatch`
  7. 源泉徴収なしでの徴収禁止（`NoWithholding => taxWithheld == 0`）および年末損益通算・還付税額の整合性 → `ErrorTaxRefundInvalid`
  8. 年間取引報告書（顧客交付用／税務署提出用）の突合 → `ErrorAnnualReportMismatch`
  9. 全チェック通過 → `Active`

---

## 全 17 ツール一覧・比較

### A. メインの 5 ツール

| ツール | ディレクトリ | パラダイム | 検証内容 | ローカル CLI 検証 |
| :--- | :--- | :--- | :--- | :---: |
| **Z3** | [`z3/`](./z3/tokutei_account.py) | SMT ソルバ (`uv` / Python) | 矛盾・抜け穴・死にルール（全9ステータス）一括検証＋バグ反例生成 | 検証済 |
| **Quint** | [`quint/`](./quint/tokutei_account.qnt) | 状態遷移仕様 (`npm`) | ライフサイクル状態遷移・シナリオテスト・ランダムシミュレーション＋バグ反例探索 | 検証済 |
| **Alloy 6** | [`alloy/`](./alloy/tokutei_account.als) | 関係論理 + 時相論理 (JAR) | 顧客/金融機関/口座の関係制約・配当設定遷移＋取引後区分変更バグの反例発見（還付算術は省略） | 検証済 |
| **Lean 4** | [`lean4/`](./lean4/TokuteiAccount.lean) | 定理証明（依存型） | `Active => 全不変条件`、還付上限、取引後ロック定理と不変条件保存を無界証明 | 検証済 |
| **Veil** | [`veil/`](./veil/TokuteiAccountVeil.lean) | Lean 4 上の状態遷移 DSL | 全顧客に対する帰納的不変条件を SMT で自動検証（6アクション全通過） | 検証済 |

### B. 状態遷移・モデル検査系

| ツール | ディレクトリ | パラダイム | 検証内容 | ローカル CLI 検証 |
| :--- | :--- | :--- | :--- | :---: |
| **TLA+** | [`tla-plus/`](./tla-plus/TokuteiAccount.tla) | 時相論理・モデル検査 (TLC) | Quint と同じ全9種判定式・状態遷移を全状態探索（5,600状態、正常到達は2ステータス）＋バグ版反例検出 | 検証済 |
| **P** | [`p/`](./p/PSrc/TokuteiAccount.p) | 非同期イベント状態機械 (`.NET`) | `choose` による非決定的イベント送受信＋安全性モニターで 100 スケジュール・複数タイムライン検証 | 検証済 |
| **SPIN** | [`spin/`](./spin/tokutei_account.pml) | Promela / LTL モデル検査 | LTL 不変条件 2 種検証＋ `-DBUGGY` による反例トレース検出 | 検証済 |

### C. 仕様埋め込み + SMT 自動検証系

| ツール | ディレクトリ | パラダイム | 検証内容 | ローカル CLI 検証 |
| :--- | :--- | :--- | :--- | :---: |
| **Dafny** | [`dafny/`](./dafny/tokutei_account.dfy) | 仕様埋め込みプログラミング言語 | `Active <==> BusinessInvariants`・区分変更ロック契約の自動証明＋Python 実行 | 検証済 |
| **cvc5** | [`cvc5/`](./cvc5/tokutei_account.py) | SMT ソルバ (`uv` / Python) | Z3 と同じチェック票の矛盾・抜け穴・死にルール（全9ステータス）検証比較 | 検証済 |
| **Ivy** | [`ivy/`](./ivy/tokutei_account.ivy) | SMT 決定可能フラグメント | Veil の元ネタ。全顧客に対する帰納的不変条件の記述 | 要 `ms-ivy`/Docker |

### D. 業務ルール・構造・形式仕様系

| ツール | ディレクトリ | パラダイム | 検証内容 | ローカル CLI 検証 |
| :--- | :--- | :--- | :--- | :---: |
| **DMN** | [`dmn/`](./dmn/tokutei_account.dmn) | 決定表標準 (OMG DMN 1.3) | `FIRST` ヒットポリシーの決定表 XML＋自作軽量評価器による全 12 ケース（優先度テスト含む、`refundValid` は外部評価） | 検証済 |
| **VDM++** | [`vdm/`](./vdm/TokuteiAccount.vdmpp) | 契約ベース形式仕様 (`inv`/`pre`/`post`) | VDMJ による構文・型チェック＋ `-e` による `inv`/`pre`/`post` 契約の動的実行検証 | 検証済 |
| **B-Method** | [`b-method/`](./b-method/TokuteiAccount.mch) | Abstract Machine | `VARIABLES` / `INVARIANT` / `OPERATIONS` による状態機械仕様 | 要 `probcli` |

### E. 定理証明系

| ツール | ディレクトリ | パラダイム | 検証内容 | ローカル CLI 検証 |
| :--- | :--- | :--- | :--- | :---: |
| **Rocq (旧 Coq)** | [`rocq/`](./rocq/TokuteiAccount.v) | 定理証明支援系 | 還付額境界と `evaluateStatus a = Active -> BusinessInvariants a` の証明 | 検証済 |
| **Agda** | [`agda/`](./agda/TokuteiAccount.agda) | 依存型プログラミング・証明 | 不正な配当設定を型レベルで表現不能にする `ValidDividendConfig` と健全性証明（還付算術は省略） | 検証済 |
| **Isabelle/HOL** | [`isabelle/`](./isabelle/TokuteiAccount.thy) | 高階論理定理証明 | Lean 4 / Rocq と同じ題材での証明スタイル比較 | 要 Isabelle |

---

## CLI での実行・検証コマンド一覧

### 事前準備（前提ランタイム + macOS / Homebrew）

以下の基本ランタイムが導入されている前提です：
- **Python**: `uv`（Python 3.12+ を自動解決）
- **Node.js**: Node.js 20+ / `npm`
- **Java**: JDK 17+（Alloy 6 / TLA+ / VDMJ）
- **.NET**: .NET SDK 8+（Dafny / Microsoft P）

形式検証ツール（Homebrew）：
```bash
brew install elan-init dafny spin rocq agda
```

Java ベースの CLI ツール（Alloy 6 / TLA+ / VDMJ）は `tools/` に JAR を配置して実行します（`tools/` は `.gitignore` 対象）。

```bash
mkdir -p tools
curl -fsSL -o tools/org.alloytools.alloy.dist.jar https://github.com/AlloyTools/org.alloytools.alloy/releases/download/v6.2.0/org.alloytools.alloy.dist.jar
curl -fsSL -o tools/tla2tools.jar https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar
curl -fsSL -o tools/vdmj.jar https://repo1.maven.org/maven2/dk/au/ece/vdmj/vdmj/4.7.0/vdmj-4.7.0.jar
```

### 各ツールの検証コマンド

```bash
# 1. Z3 (uv + PEP 723)
uv run z3/tokutei_account.py

# 2. cvc5 (uv + PEP 723)
uv run cvc5/tokutei_account.py

# 3. Quint (ローカル npm。simulate はランダム探索。Apalache 連携による網羅検証は本サンプルでは未実施)
npm --prefix quint install
npm --prefix quint run typecheck
npm --prefix quint run test
npm --prefix quint run simulate
npm --prefix quint run simulate:buggy   # バグ版の反例検出を確認

# 4. Alloy 6 (CLI)
java -jar tools/org.alloytools.alloy.dist.jar exec -f alloy/tokutei_account.als

# 5. Lean 4
(cd lean4 && lake build && lake env lean --run Main.lean)

# 6. Veil (初回ビルド時は Lean v4.36.0 と依存を取得)
(cd veil && lake build)

# 7. TLA+ (TLC)
(cd tla-plus && java -cp ../tools/tla2tools.jar tlc2.TLC -config TokuteiAccount.cfg TokuteiAccount.tla)
(cd tla-plus && java -cp ../tools/tla2tools.jar tlc2.TLC -config TokuteiAccountBuggy.cfg TokuteiAccount.tla) # 反例検出

# 8. P (ローカル dotnet tool)
(cd p && dotnet tool restore && DOTNET_ROLL_FORWARD=Major dotnet p compile && DOTNET_ROLL_FORWARD=Major dotnet p check -tc tcTokuteiLifecycle -i 100)

# 9. SPIN (Promela) ※pan は反例検出時も終了コード 0 のため出力の errors 数で判定する
(cd spin && spin -a tokutei_account.pml && cc -o pan pan.c \
  && ./pan -a -N inv_dividend_consistency | grep "errors: 0" \
  && ./pan -a -N inv_no_change_after_activity | grep "errors: 0")
(cd spin && spin -a -DBUGGY tokutei_account.pml && cc -o pan pan.c \
  && ./pan -a -N inv_no_change_after_activity | grep "errors: 1") # 反例検出

# 10. Dafny
dafny verify dafny/tokutei_account.dfy
dafny run --target=py dafny/tokutei_account.dfy

# 11. DMN (自作軽量評価器による決定表テスト)
node dmn/run_dmn.mjs

# 12. VDM++ (VDMJ: 構文・型チェック + 契約の動的実行)
java -jar tools/vdmj.jar -vdmpp -strict vdm/TokuteiAccount.vdmpp
java -jar tools/vdmj.jar -vdmpp -strict -e "new TokuteiAccount().RunScenario()" vdm/TokuteiAccount.vdmpp

# 13. Rocq (旧 Coq)
(cd rocq && coqc TokuteiAccount.v)

# 14. Agda
(cd agda && agda TokuteiAccount.agda)

# 15. B-Method (ProB 導入時)
# probcli b-method/TokuteiAccount.mch -model_check

# 16. Isabelle/HOL (Isabelle 導入時)
# isabelle process -e 'use_thy "isabelle/TokuteiAccount"'

# 17. Ivy (ms-ivy / Docker 導入時)
# ivy_check ivy/tokutei_account.ivy
```

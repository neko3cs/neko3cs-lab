# 共通仕様：証券会社の特定口座チェック業務（Tokutei Account Check）

本ディレクトリの全ツール（17種）で共通して扱うドメイン仕様です。  
証券会社のバックオフィスにおける特定口座（租税特別措置法に基づく譲渡損益計算・源泉徴収）のチェック業務をモデル化し、**入力値および口座状態から口座ステータス（`AccountStatus`）を判定・検証**します。

## 1. ドメイン入力モデル

| フィールド | 型 | 説明 |
| :--- | :--- | :--- |
| `accountCount` | 整数 (`>= 1`) | 同一金融機関における当該顧客の特定口座数（1金融機関1口座制限。チェック対象は開設申請済みのため `>= 1`） |
| `hasMyNumber` | Bool | マイナンバー（個人番号）が告知・連携済みか |
| `withholding` | Enum (`Withholding` / `NoWithholding`) | 源泉徴収区分（あり / なし） |
| `dividendInAccount` | Bool | 特定口座での配当等受入れあり |
| `dividendMethod` | Enum (`Proportional` / `BankTransfer` / `Conventional`) | 配当金受取方式（`Proportional` = 株式数比例配分方式） |
| `changeRequested` | Bool | 当年の源泉徴収区分変更の申込があるか |
| `hasYtdTradeOrDividend` | Bool | 当年すでに最初の譲渡または配当等の受入れが発生済みか |
| `hasTransferIn` | Bool | 他社からの特定口座移管（入庫）があるか |
| `transferDataMatched` | Bool | 移管依頼書と振替データの取得日・取得価額が一致しているか |
| `realizedGain` | 整数 | 年間確定譲渡損益（受渡日ベース。負値は譲渡損失） |
| `dividendIncome` | 整数 (`>= 0`) | 年間配当所得（受渡日ベース） |
| `taxWithheld` | 整数 (`>= 0`) | 年間源泉徴収済み税額（`NoWithholding` の場合は常に `0`） |
| `refundAmount` | 整数 (`>= 0`) | 年末損益通算に基づく還付税額 |
| `reportMatched` | Bool | 年間取引報告書（顧客交付用）と税務署提出用データの突合一致 |

## 2. 損益通算・還付税額ルール

簡単のため税率は整数演算で `20%`（切り捨て）としてモデル化します。

- 源泉徴収なし制約：`withholding == NoWithholding` ならば `taxWithheld == 0`
- 通算課税所得：`netTaxable = max(0, realizedGain + dividendIncome)`
- 期待年税額：`expectedTax = (netTaxable * 20) / 100`
- 期待還付額：`expectedRefund = max(0, taxWithheld - expectedTax)`
- 整合性条件：`(withholding == NoWithholding => taxWithheld == 0)` かつ `refundAmount == expectedRefund`（したがって常に `0 <= refundAmount <= taxWithheld`）

## 3. 口座ステータス判定ルール（優先度順）

入力状態に対して、上から順に評価して最初に該当した `AccountStatus` を返します。

| 優先度 | ステータス (`AccountStatus`) | 条件 | 業務上の意味 |
| :---: | :--- | :--- | :--- |
| 1 | `RejectedDuplicate` | `accountCount > 1` | 重複開設の防止（1金融機関1口座制限違反） |
| 2 | `PendingMyNumber` | `!hasMyNumber` | マイナンバー未告知（開設・法定調書提出保留） |
| 3 | `RejectedChangeLocked` | `changeRequested && hasYtdTradeOrDividend` | 年初取引・配当受入済みのため源泉徴収区分の変更期限切れ |
| 4 | `ErrorDividendWithoutWithholding` | `withholding == NoWithholding && dividendInAccount` | 源泉徴収なし口座なのに配当受入ありになっている不整合 |
| 5 | `ErrorDividendMethodMismatch` | `withholding == Withholding && dividendInAccount && dividendMethod != Proportional` | 源泉徴収あり・配当受入ありなのに株式数比例配分方式でない |
| 6 | `ErrorTransferMismatch` | `hasTransferIn && !transferDataMatched` | 他社移管データの取得日・取得価額不一致 |
| 7 | `ErrorTaxRefundInvalid` | `withholding == NoWithholding && taxWithheld > 0` または `refundAmount != expectedRefund` | 源泉徴収なしでの徴収発生、または年末損益通算・還付税額の計算不整合 |
| 8 | `ErrorAnnualReportMismatch` | `!reportMatched` | 年間取引報告書（顧客用／税務署提出用）の突合不一致 |
| 9 | `Active` | 上記すべてに該当しない | 全チェック通過・正常稼働 |

## 4. 状態遷移モデル（状態遷移系ツール共通）

状態遷移を扱うツール（Quint / TLA+ / P / SPIN / Veil / Ivy / B-Method / Alloy）では、口座ライフサイクルの操作と不変条件を検証します。

- **主な操作（Actions / Events）**
  - `openAccount`: 特定口座を開設（Veil / Ivy 等の多顧客モデルで 1 顧客 1 口座を表現）
  - `registerMyNumber`: マイナンバーを登録
  - `changeWithholding`: 源泉徴収区分を変更（`!hasYtdTradeOrDividend` がガード条件。正常版でも遷移時に `changedAfterActivity' = changedAfterActivity || (hasYtdTradeOrDividend && newType != withholding)` を更新し、ガード欠落時に不変条件違反を検出できるようにする）
  - `changeDividendMethod`: 配当金受取方式を変更（`Proportional` 以外へ変更する場合は `dividendInAccount := false` とするか、配当受入中は変更不可とする）
  - `enableDividendInAccount`: 配当受入れを有効化（`Withholding` かつ `Proportional` がガード条件）
  - `recordTrade` / `receiveDividend`: 譲渡または配当受入れを記録（`NoWithholding` 時は `withheld == 0`、`hasYtdTradeOrDividend := true` に遷移し以後の区分変更をロック）
  - `buggyChangeWithholding`（反例探索用）: ガード条件（`!hasYtdTradeOrDividend`）を忘れたバグ遷移
- **検証すべき不変条件（Invariants）**
  1. `Active` な口座は常に `accountCount == 1` かつ `hasMyNumber == true`
  2. `dividendInAccount == true` ならば `withholding == Withholding` かつ `dividendMethod == Proportional`
  3. `hasYtdTradeOrDividend == true` の状態で源泉徴収区分が変更されない（`!changedAfterActivity`）
  4. `withholding == NoWithholding` ならば `taxWithheld == 0`、かつ `0 <= refundAmount <= taxWithheld`

## 5. 各ツールでの検証フォーカスと省略範囲

ツールのパラダイムや決定可能性に合わせて、以下の通り焦点を絞っています（省略している項目は明記）。

| カテゴリ | ツール | 全9ステータス判定 | 還付算術計算 | 状態遷移・ロック検証 | バグ遷移の反例 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **SMTソルバ** | Z3 / cvc5 | 全9種 | あり | 静的ルール（矛盾・抜け穴・死にルール） | あり（Z3） |
| **状態遷移・モデル検査** | Quint / TLA+ | 判定式は全9種（正常遷移での到達は2種） | あり | あり（`changeDividendMethod` / `receiveDividend` 含む） | あり |
| **並行・イベント検証** | SPIN / P | SPIN: 登録直後に1回 / P: なし（不変条件のみ） | 省略（状態爆発回避） | あり（`changeDividendMethod` 含む、`receiveDividend` 省略） | あり（SPIN） |
| **関係モデリング** | Alloy 6 | 8種（還付算術省略） | 省略（SATのビット幅制約） | あり（`enableDividendInAccount` / `changeDividendMethod` 含む、`receiveDividend` 省略） | あり |
| **帰納的不変条件 + SMT** | Veil / Ivy | 状態変数で表現 | 省略（決定可能フラグメント） | あり（多顧客 `openAccount` 含む、`receiveDividend` 省略） | — |
| **契約・形式仕様** | VDM++ / B-Method | 全9種 (VDM) / 主要 (B) | あり (VDM) / 省略 (B) | あり（`pre`/`post`/`inv`） | — |
| **決定表** | DMN | 全9種 | `refundValid` として外部評価 | 静的決定表（優先度テスト含む） | — |
| **定理証明・仕様埋込** | Lean 4 / Dafny / Rocq / Isabelle | 全9種 | あり（無界証明） | あり（Lean 4 / Dafny でロック定理・契約） | — |
| **依存型証明** | Agda | 8種（還付算術省略） | 省略（依存型エンコードに集中） | 型レベル制約 `ValidDividendConfig` と健全性証明 | — |

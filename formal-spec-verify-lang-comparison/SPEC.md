# 共通仕様：証券会社の特定口座チェック業務（Tokutei Account Check）

本ディレクトリの全ツール（17種）で共通して扱うドメイン仕様です。  
証券会社のバックオフィスにおける特定口座（租税特別措置法に基づく譲渡損益計算・源泉徴収）のチェック業務をモデル化し、**入力値および口座状態から口座ステータス（`AccountStatus`）を判定・検証**します。

## 1. ドメイン入力モデル

| フィールド | 型 | 説明 |
| :--- | :--- | :--- |
| `accountCount` | 整数 (`>= 0`) | 同一金融機関における当該顧客の特定口座数（1金融機関1口座制限） |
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
| `taxWithheld` | 整数 (`>= 0`) | 年間源泉徴収済み税額 |
| `refundAmount` | 整数 (`>= 0`) | 年末損益通算に基づく還付税額 |
| `reportMatched` | Bool | 年間取引報告書（顧客交付用）と税務署提出用データの突合一致 |

## 2. 損益通算・還付税額ルール

簡単のため税率は整数演算で `20%`（切り捨て）としてモデル化します。

- 通算課税所得：`netTaxable = max(0, realizedGain + dividendIncome)`
- 期待年税額：`expectedTax = (netTaxable * 20) / 100`
- 期待還付額：`expectedRefund = max(0, taxWithheld - expectedTax)`
- 整合性条件：`refundAmount == expectedRefund`（したがって常に `0 <= refundAmount <= taxWithheld`）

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
| 7 | `ErrorTaxRefundInvalid` | `refundAmount != expectedRefund` | 年末損益通算・還付税額の計算不整合 |
| 8 | `ErrorAnnualReportMismatch` | `!reportMatched` | 年間取引報告書（顧客用／税務署提出用）の突合不一致 |
| 9 | `Active` | 上記すべてに該当しない | 全チェック通過・正常稼働 |

## 4. 状態遷移モデル（状態遷移系ツール共通）

状態遷移を扱うツール（Quint / TLA+ / P / SPIN / Veil / Ivy / B-Method / Alloy）では、口座ライフサイクルの操作と不変条件を検証します。

- **主な操作（Actions / Events）**
  - `openAccount`: 特定口座を開設（1口座制限・マイナンバー確認）
  - `registerMyNumber`: マイナンバーを登録
  - `changeWithholding`: 源泉徴収区分を変更（`!hasYtdTradeOrDividend` がガード条件）
  - `enableDividendInAccount`: 配当受入れを有効化（`Withholding` かつ `Proportional` がガード条件）
  - `recordTrade` / `receiveDividend`: 譲渡または配当受入れを記録（`hasYtdTradeOrDividend := true` に遷移し、以後の区分変更をロック）
  - `yearEndSettle`: 年末損益通算・還付額確定と報告書突合
  - `buggyChangeWithholding`（反例探索用）: ガード条件（`!hasYtdTradeOrDividend`）を忘れたバグ遷移
- **検証すべき不変条件（Invariants）**
  1. `Active` な口座は常に `accountCount <= 1` かつ `hasMyNumber == true`
  2. `dividendInAccount == true` ならば `withholding == Withholding` かつ `dividendMethod == Proportional`
  3. `hasYtdTradeOrDividend == true` の状態で源泉徴収区分が変更されない
  4. `0 <= refundAmount <= taxWithheld`

## 5. 各カテゴリでの検証フォーカス

- **SMTソルバ（Z3 / cvc5）**: ルールの矛盾（`unsat`）、抜け穴（`Active` かつ不変条件違反が `sat` か）、死にルール（各エラーに到達可能か）の一括検証と具体反例（テストデータ）生成
- **状態遷移・モデル検査（Quint / TLA+ / P / SPIN）**: ライフサイクル遷移での不変条件維持と、バグ入り遷移による反例トレース発見
- **関係モデリング（Alloy）**: 顧客・金融機関・口座・配当方式・移管・報告書の構造制約と反例の自動発見
- **定理証明（Lean 4 / Rocq / Agda / Isabelle）**: ステータス判定の健全性（`evaluate(x) == Active -> AllInvariants(x)`）と還付計算の無界（任意金額）証明
- **仕様埋め込み・SMT連携（Dafny / Veil / Ivy）**: 事前/事後条件や帰納的不変条件の自動検証
- **業務ルール・形式仕様（DMN / VDM++ / B-Method）**: 決定表・契約（pre/post/inv）・段階的詳細化による仕様記述と検証

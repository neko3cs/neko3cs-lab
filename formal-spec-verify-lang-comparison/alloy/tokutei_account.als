// Alloy 6 による特定口座チェック業務の関係モデリング・時相検証サンプル
//
// 検証対象:
// - 顧客・金融機関・特定口座の関係制約 (1金融機関1口座)
// - 配当受入方式の整合性 (源泉徴収あり + 配当受入あり => 株式数比例配分方式)
// - 状態遷移 (年初取引後の源泉徴収区分変更の禁止) とバグ入り遷移の反例発見

sig Customer {}
sig Broker {}

enum WithholdingType { Withholding, NoWithholding }
enum DividendMethod { Proportional, BankTransfer, Conventional }

enum AccountStatus {
  RejectedDuplicate,
  PendingMyNumber,
  RejectedChangeLocked,
  ErrorDividendWithoutWithholding,
  ErrorDividendMethodMismatch,
  ErrorTransferMismatch,
  ErrorAnnualReportMismatch,
  Active
}

sig TokuteiAccount {
  owner: one Customer,
  broker: one Broker,
  var hasMyNumber: lone Bool,
  var withholding: one WithholdingType,
  var dividendInAccount: lone Bool,
  var dividendMethod: one DividendMethod,
  var changeRequested: lone Bool,
  var hasYtdTradeOrDividend: lone Bool,
  var hasTransferIn: lone Bool,
  var transferDataMatched: lone Bool,
  var reportMatched: lone Bool
}

enum Bool { True }

// 重複開設判定: 同じ (owner, broker) を持つ別口座が存在するか
pred isDuplicate[a: TokuteiAccount] {
  some b: TokuteiAccount - a | b.owner = a.owner and b.broker = a.broker
}

// 共通仕様 (SPEC.md) に基づく口座ステータス判定
fun evaluateStatus[a: TokuteiAccount]: one AccountStatus {
  isDuplicate[a] => RejectedDuplicate
  else no a.hasMyNumber => PendingMyNumber
  else (some a.changeRequested and some a.hasYtdTradeOrDividend) => RejectedChangeLocked
  else (a.withholding = NoWithholding and some a.dividendInAccount) => ErrorDividendWithoutWithholding
  else (a.withholding = Withholding and some a.dividendInAccount and a.dividendMethod != Proportional) => ErrorDividendMethodMismatch
  else (some a.hasTransferIn and no a.transferDataMatched) => ErrorTransferMismatch
  else no a.reportMatched => ErrorAnnualReportMismatch
  else Active
}

// 初期状態: 1金融機関1口座・正常設定
pred init {
  all a: TokuteiAccount | not isDuplicate[a]
  all a: TokuteiAccount {
    some a.hasMyNumber
    a.withholding = Withholding
    no a.dividendInAccount
    a.dividendMethod = Proportional
    no a.changeRequested
    no a.hasYtdTradeOrDividend
    no a.hasTransferIn
    some a.transferDataMatched
    some a.reportMatched
  }
}

pred unchanged[a: TokuteiAccount] {
  a.hasMyNumber' = a.hasMyNumber
  a.withholding' = a.withholding
  a.dividendInAccount' = a.dividendInAccount
  a.dividendMethod' = a.dividendMethod
  a.changeRequested' = a.changeRequested
  a.hasYtdTradeOrDividend' = a.hasYtdTradeOrDividend
  a.hasTransferIn' = a.hasTransferIn
  a.transferDataMatched' = a.transferDataMatched
  a.reportMatched' = a.reportMatched
}

// 正しい源泉徴収区分変更 (年初取引・配当受入れ前のみ許可)
pred changeWithholding[a: TokuteiAccount, nextType: WithholdingType] {
  no a.hasYtdTradeOrDividend
  a.withholding' = nextType
  nextType = NoWithholding implies no a.dividendInAccount' else a.dividendInAccount' = a.dividendInAccount
  a.hasMyNumber' = a.hasMyNumber
  a.dividendMethod' = a.dividendMethod
  a.changeRequested' = a.changeRequested
  a.hasYtdTradeOrDividend' = a.hasYtdTradeOrDividend
  a.hasTransferIn' = a.hasTransferIn
  a.transferDataMatched' = a.transferDataMatched
  a.reportMatched' = a.reportMatched
  all other: TokuteiAccount - a | unchanged[other]
}

// 取引発生 (以後の区分変更をロック)
pred recordTrade[a: TokuteiAccount] {
  some a.hasYtdTradeOrDividend'
  a.hasMyNumber' = a.hasMyNumber
  a.withholding' = a.withholding
  a.dividendInAccount' = a.dividendInAccount
  a.dividendMethod' = a.dividendMethod
  a.changeRequested' = a.changeRequested
  a.hasTransferIn' = a.hasTransferIn
  a.transferDataMatched' = a.transferDataMatched
  a.reportMatched' = a.reportMatched
  all other: TokuteiAccount - a | unchanged[other]
}

// バグ版: 年初取引済みチェックを忘れた区分変更
pred buggyChangeWithholding[a: TokuteiAccount, nextType: WithholdingType] {
  a.withholding' = nextType
  a.dividendInAccount' = a.dividendInAccount
  a.hasMyNumber' = a.hasMyNumber
  a.dividendMethod' = a.dividendMethod
  a.changeRequested' = a.changeRequested
  a.hasYtdTradeOrDividend' = a.hasYtdTradeOrDividend
  a.hasTransferIn' = a.hasTransferIn
  a.transferDataMatched' = a.transferDataMatched
  a.reportMatched' = a.reportMatched
  all other: TokuteiAccount - a | unchanged[other]
}

pred stutter {
  all a: TokuteiAccount | unchanged[a]
}

pred validTraces {
  init
  always (
    stutter
    or (some a: TokuteiAccount, t: WithholdingType | changeWithholding[a, t])
    or (some a: TokuteiAccount | recordTrade[a])
  )
}

pred buggyTraces {
  init
  always (
    stutter
    or (some a: TokuteiAccount, t: WithholdingType | buggyChangeWithholding[a, t])
    or (some a: TokuteiAccount | recordTrade[a])
  )
}

// アサーション1: 正しい仕様では常に Active を維持し、取引後に区分変更されない
assert ValidSpecPreservesInvariants {
  validTraces implies always (
    all a: TokuteiAccount |
      evaluateStatus[a] = Active
      and (some a.hasYtdTradeOrDividend implies a.withholding' = a.withholding)
  )
}

// アサーション2: バグ版では取引後に源泉徴収区分が書き換わる反例が見つかる
assert BuggySpecViolatesLock {
  buggyTraces implies always (
    all a: TokuteiAccount |
      some a.hasYtdTradeOrDividend implies a.withholding' = a.withholding
  )
}

check ValidSpecPreservesInvariants for 3 but 5 steps
check BuggySpecViolatesLock for 2 but 4 steps
run ShowValidExample { validTraces and eventually (some a: TokuteiAccount | some a.hasYtdTradeOrDividend) } for 2 but 4 steps

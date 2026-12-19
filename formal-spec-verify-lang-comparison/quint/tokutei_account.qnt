// Quint による特定口座チェック業務の状態遷移・不変条件検証サンプル
//
// 実行方法:
//   npm run typecheck
//   npm run test
//   npm run simulate        (ランダムシミュレーションによる不変条件チェック)
//   npm run simulate:buggy  (ガード漏れバグ版の反例トレース探索)

module tokutei_account {

  type WithholdingType =
    | Withholding
    | NoWithholding

  type DividendMethod =
    | Proportional
    | BankTransfer
    | Conventional

  type AccountStatus =
    | RejectedDuplicate
    | PendingMyNumber
    | RejectedChangeLocked
    | ErrorDividendWithoutWithholding
    | ErrorDividendMethodMismatch
    | ErrorTransferMismatch
    | ErrorTaxRefundInvalid
    | ErrorAnnualReportMismatch
    | Active

  type AccountState = {
    accountCount: int,
    hasMyNumber: bool,
    withholding: WithholdingType,
    dividendInAccount: bool,
    dividendMethod: DividendMethod,
    changeRequested: bool,
    hasYtdTradeOrDividend: bool,
    hasTransferIn: bool,
    transferDataMatched: bool,
    realizedGain: int,
    dividendIncome: int,
    taxWithheld: int,
    refundAmount: int,
    reportMatched: bool
  }

  // 状態変数
  var account: AccountState
  var withholdingChangedAfterTrade: bool

  // 損益通算・期待還付額 (税率20%整数切り捨て)
  pure def expectedRefund(a: AccountState): int = {
    val totalIncome = a.realizedGain + a.dividendIncome
    val netTaxable = if (totalIncome > 0) totalIncome else 0
    val expectedTax = (netTaxable * 20) / 100
    val diff = a.taxWithheld - expectedTax
    if (diff > 0) diff else 0
  }

  // 共通仕様 (SPEC.md) に基づく口座ステータス判定
  pure def evaluateStatus(a: AccountState): AccountStatus = {
    if (a.accountCount > 1) RejectedDuplicate
    else if (not(a.hasMyNumber)) PendingMyNumber
    else if (a.changeRequested and a.hasYtdTradeOrDividend) RejectedChangeLocked
    else if (a.withholding == NoWithholding and a.dividendInAccount) ErrorDividendWithoutWithholding
    else if (a.withholding == Withholding and a.dividendInAccount and a.dividendMethod != Proportional)
      ErrorDividendMethodMismatch
    else if (a.hasTransferIn and not(a.transferDataMatched)) ErrorTransferMismatch
    else if ((a.withholding == NoWithholding and a.taxWithheld > 0) or a.refundAmount != expectedRefund(a))
      ErrorTaxRefundInvalid
    else if (not(a.reportMatched)) ErrorAnnualReportMismatch
    else Active
  }

  // 初期状態: マイナンバー未登録で口座開設申請直後
  action init = all {
    account' = {
      accountCount: 1,
      hasMyNumber: false,
      withholding: Withholding,
      dividendInAccount: false,
      dividendMethod: Proportional,
      changeRequested: false,
      hasYtdTradeOrDividend: false,
      hasTransferIn: false,
      transferDataMatched: true,
      realizedGain: 0,
      dividendIncome: 0,
      taxWithheld: 0,
      refundAmount: 0,
      reportMatched: true
    },
    withholdingChangedAfterTrade' = false
  }

  // マイナンバー登録
  action registerMyNumber = all {
    not(account.hasMyNumber),
    account' = { ...account, hasMyNumber: true },
    withholdingChangedAfterTrade' = withholdingChangedAfterTrade
  }

  // 源泉徴収区分の変更 (年初最初の譲渡・配当受入れ前のみ許可)
  // ガードを外した際に不変条件違反を検出できるよう、正常版でもフラグを更新する
  action changeWithholding(newType: WithholdingType): bool = all {
    account.hasMyNumber,
    not(account.hasYtdTradeOrDividend),
    newType != account.withholding,
    account' = {
      ...account,
      withholding: newType,
      dividendInAccount: if (newType == NoWithholding) false else account.dividendInAccount
    },
    withholdingChangedAfterTrade' = (
      withholdingChangedAfterTrade or (account.hasYtdTradeOrDividend and newType != account.withholding)
    )
  }

  // 配当受取方式の変更 (株式数比例配分方式以外へ変更する場合は配当受入を無効化)
  action changeDividendMethod(newMethod: DividendMethod): bool = all {
    account.hasMyNumber,
    newMethod != account.dividendMethod,
    account' = {
      ...account,
      dividendMethod: newMethod,
      dividendInAccount: if (newMethod != Proportional) false else account.dividendInAccount
    },
    withholdingChangedAfterTrade' = withholdingChangedAfterTrade
  }

  // 配当受入れの有効化 (源泉徴収あり かつ 株式数比例配分方式が必須)
  action enableDividendInAccount = all {
    account.hasMyNumber,
    account.withholding == Withholding,
    account.dividendMethod == Proportional,
    account' = { ...account, dividendInAccount: true },
    withholdingChangedAfterTrade' = withholdingChangedAfterTrade
  }

  // 譲渡取引の記録 (NoWithholding 口座では源泉徴収額は常に 0)
  action recordTrade(gain: int, withheld: int): bool = all {
    account.hasMyNumber,
    withheld >= 0,
    account.withholding == NoWithholding implies withheld == 0,
    val nextGain = account.realizedGain + gain
    val nextWithheld = account.taxWithheld + withheld
    val nextAcc = {
      ...account,
      hasYtdTradeOrDividend: true,
      realizedGain: nextGain,
      taxWithheld: nextWithheld
    }
    account' = { ...nextAcc, refundAmount: expectedRefund(nextAcc) },
    withholdingChangedAfterTrade' = withholdingChangedAfterTrade
  }

  // 配当金受入れの記録 (以後の源泉徴収区分変更をロック)
  action receiveDividend(div: int, withheld: int): bool = all {
    account.hasMyNumber,
    account.dividendInAccount,
    div > 0,
    withheld >= 0,
    val nextDiv = account.dividendIncome + div
    val nextWithheld = account.taxWithheld + withheld
    val nextAcc = {
      ...account,
      hasYtdTradeOrDividend: true,
      dividendIncome: nextDiv,
      taxWithheld: nextWithheld
    }
    account' = { ...nextAcc, refundAmount: expectedRefund(nextAcc) },
    withholdingChangedAfterTrade' = withholdingChangedAfterTrade
  }

  // バグ版: 年初取引済みチェックを忘れた源泉徴収区分変更
  action buggyChangeWithholding = {
    val nextType = if (account.withholding == Withholding) NoWithholding else Withholding
    all {
      account.hasMyNumber,
      account' = {
        ...account,
        withholding: nextType,
        dividendInAccount: if (nextType == NoWithholding) false else account.dividendInAccount
      },
      withholdingChangedAfterTrade' = (
        withholdingChangedAfterTrade or (account.hasYtdTradeOrDividend and nextType != account.withholding)
      )
    }
  }

  // 正しい1ステップ
  action step = any {
    registerMyNumber,
    changeWithholding(NoWithholding),
    changeWithholding(Withholding),
    changeDividendMethod(Proportional),
    changeDividendMethod(BankTransfer),
    changeDividendMethod(Conventional),
    enableDividendInAccount,
    nondet gain = Set(-50000, 100000).oneOf()
    nondet wh = Set(0, 20000).oneOf()
    recordTrade(gain, wh),
    nondet div = Set(10000, 30000).oneOf()
    nondet wh = Set(2000, 6000).oneOf()
    receiveDividend(div, wh),
  }

  // バグ入り1ステップ (反例探索用)
  action buggyStep = any {
    step,
    buggyChangeWithholding,
  }

  // 不変条件
  val invSingleAccount = account.accountCount == 1
  val invDividendConsistency =
    account.dividendInAccount implies (
      account.withholding == Withholding and account.dividendMethod == Proportional
    )
  val invNoWithholdingZeroTax =
    account.withholding == NoWithholding implies account.taxWithheld == 0
  val invNoChangeAfterTrade = not(withholdingChangedAfterTrade)
  val invRefundBounds =
    account.refundAmount >= 0 and account.refundAmount <= account.taxWithheld
  val invActiveWhenMyNumberRegistered =
    account.hasMyNumber implies (evaluateStatus(account) == Active)

  val allInvariants = and {
    invSingleAccount,
    invDividendConsistency,
    invNoWithholdingZeroTax,
    invNoChangeAfterTrade,
    invRefundBounds,
    invActiveWhenMyNumberRegistered,
  }

  // シナリオテスト: 登録 → 配当有効化 → 利益確定＋損出し → 還付計算 & Active 維持
  run yearEndRefundTest = {
    init
      .expect(evaluateStatus(account) == PendingMyNumber)
      .then(registerMyNumber)
      .expect(evaluateStatus(account) == Active)
      .then(enableDividendInAccount)
      .then(receiveDividend(100000, 20000))
      .then(recordTrade(-50000, 0))
      .expect(account.refundAmount == 10000)
      .expect(evaluateStatus(account) == Active)
      .expect(allInvariants)
  }
}

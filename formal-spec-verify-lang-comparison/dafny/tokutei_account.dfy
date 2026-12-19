// Dafny による特定口座チェック業務の仕様埋め込み実装と自動検証 (Z3 バックエンド)
//
// 実行方法:
//   dafny verify tokutei_account.dfy
//   dafny run tokutei_account.dfy

datatype WithholdingType = Withholding | NoWithholding
datatype DividendMethod = Proportional | BankTransfer | Conventional

datatype AccountStatus =
  | RejectedDuplicate
  | PendingMyNumber
  | RejectedChangeLocked
  | ErrorDividendWithoutWithholding
  | ErrorDividendMethodMismatch
  | ErrorTransferMismatch
  | ErrorTaxRefundInvalid
  | ErrorAnnualReportMismatch
  | Active

datatype AccountInput = AccountInput(
  accountCount: nat,
  hasMyNumber: bool,
  withholding: WithholdingType,
  dividendInAccount: bool,
  dividendMethod: DividendMethod,
  changeRequested: bool,
  hasYtdTradeOrDividend: bool,
  hasTransferIn: bool,
  transferDataMatched: bool,
  realizedGain: int,
  dividendIncome: nat,
  taxWithheld: nat,
  refundAmount: nat,
  reportMatched: bool
)

function ExpectedRefund(realizedGain: int, dividendIncome: nat, taxWithheld: nat): nat
  ensures ExpectedRefund(realizedGain, dividendIncome, taxWithheld) <= taxWithheld
{
  var totalIncome: int := realizedGain + dividendIncome;
  var netTaxable: nat := if totalIncome > 0 then totalIncome else 0;
  var expectedTax: nat := (netTaxable * 20) / 100;
  if taxWithheld > expectedTax then taxWithheld - expectedTax else 0
}

predicate BusinessInvariants(a: AccountInput) {
  a.accountCount <= 1 &&
  a.hasMyNumber &&
  !(a.changeRequested && a.hasYtdTradeOrDividend) &&
  (a.dividendInAccount ==> a.withholding == Withholding && a.dividendMethod == Proportional) &&
  (a.hasTransferIn ==> a.transferDataMatched) &&
  a.refundAmount == ExpectedRefund(a.realizedGain, a.dividendIncome, a.taxWithheld) &&
  a.refundAmount <= a.taxWithheld &&
  a.reportMatched
}

function EvaluateStatus(a: AccountInput): AccountStatus
  ensures EvaluateStatus(a) == Active <==> BusinessInvariants(a)
{
  if a.accountCount > 1 then RejectedDuplicate
  else if !a.hasMyNumber then PendingMyNumber
  else if a.changeRequested && a.hasYtdTradeOrDividend then RejectedChangeLocked
  else if a.withholding == NoWithholding && a.dividendInAccount then ErrorDividendWithoutWithholding
  else if a.withholding == Withholding && a.dividendInAccount && a.dividendMethod != Proportional then
    ErrorDividendMethodMismatch
  else if a.hasTransferIn && !a.transferDataMatched then ErrorTransferMismatch
  else if a.refundAmount != ExpectedRefund(a.realizedGain, a.dividendIncome, a.taxWithheld) then
    ErrorTaxRefundInvalid
  else if !a.reportMatched then ErrorAnnualReportMismatch
  else Active
}

// 事前条件・事後条件つきの源泉徴収区分変更メソッド
method ChangeWithholding(a: AccountInput, newType: WithholdingType) returns (next: AccountInput)
  requires BusinessInvariants(a)
  requires !a.hasYtdTradeOrDividend
  ensures BusinessInvariants(next)
  ensures EvaluateStatus(next) == Active
  ensures next.withholding == newType
{
  next := a.(
    withholding := newType,
    dividendInAccount := if newType == NoWithholding then false else a.dividendInAccount
  );
}

method Main() {
  var base := AccountInput(
    1, true, Withholding, true, Proportional,
    false, false, false, true,
    -50000, 100000, 20000, 10000, true
  );

  print "正常 (損益通算・還付あり): ", EvaluateStatus(base), "\n";
  print "重複開設: ", EvaluateStatus(base.(accountCount := 2)), "\n";
  print "マイナンバー未告知: ", EvaluateStatus(base.(hasMyNumber := false)), "\n";
  print "年初取引後の区分変更: ", EvaluateStatus(base.(changeRequested := true, hasYtdTradeOrDividend := true)), "\n";
  print "配当受取方式不一致: ", EvaluateStatus(base.(dividendMethod := BankTransfer)), "\n";
  print "還付税額不整合: ", EvaluateStatus(base.(refundAmount := 15000)), "\n";

  var switched := ChangeWithholding(base, NoWithholding);
  print "区分変更後 (NoWithholding): ", EvaluateStatus(switched), ", dividendInAccount=", switched.dividendInAccount, "\n";
}

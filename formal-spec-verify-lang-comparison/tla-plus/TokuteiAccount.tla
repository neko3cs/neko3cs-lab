---------------------------- MODULE TokuteiAccount ----------------------------
EXTENDS Integers

\* TLA+ による特定口座チェック業務の状態遷移・不変条件モデル (Quint との比較用)
\* 実行方法:
\*   java -cp ../tools/tla2tools.jar tlc2.TLC -config TokuteiAccount.cfg TokuteiAccount.tla
\* バグ版 (反例検出):
\*   java -cp ../tools/tla2tools.jar tlc2.TLC -config TokuteiAccountBuggy.cfg TokuteiAccount.tla

VARIABLES
  accountCount,
  hasMyNumber,
  withholding,           \* "Withholding" | "NoWithholding"
  dividendInAccount,
  dividendMethod,        \* "Proportional" | "BankTransfer" | "Conventional"
  changeRequested,
  hasYtdActivity,
  hasTransferIn,
  transferDataMatched,
  realizedGain,
  dividendIncome,
  taxWithheld,
  refundAmount,
  reportMatched,
  changedAfterActivity

vars == <<
  accountCount, hasMyNumber, withholding, dividendInAccount, dividendMethod,
  changeRequested, hasYtdActivity, hasTransferIn, transferDataMatched,
  realizedGain, dividendIncome, taxWithheld, refundAmount,
  reportMatched, changedAfterActivity
>>

ExpectedRefund(gain, div, withheld) ==
  LET total == gain + div
      netTaxable == IF total > 0 THEN total ELSE 0
      expectedTax == (netTaxable * 20) \div 100
      diff == withheld - expectedTax
  IN IF diff > 0 THEN diff ELSE 0

EvaluateStatus ==
  IF accountCount > 1 THEN "RejectedDuplicate"
  ELSE IF ~hasMyNumber THEN "PendingMyNumber"
  ELSE IF changeRequested /\ hasYtdActivity THEN "RejectedChangeLocked"
  ELSE IF withholding = "NoWithholding" /\ dividendInAccount THEN "ErrorDividendWithoutWithholding"
  ELSE IF withholding = "Withholding" /\ dividendInAccount /\ dividendMethod # "Proportional" THEN
    "ErrorDividendMethodMismatch"
  ELSE IF hasTransferIn /\ ~transferDataMatched THEN "ErrorTransferMismatch"
  ELSE IF (withholding = "NoWithholding" /\ taxWithheld > 0)
          \/ refundAmount # ExpectedRefund(realizedGain, dividendIncome, taxWithheld) THEN
    "ErrorTaxRefundInvalid"
  ELSE IF ~reportMatched THEN "ErrorAnnualReportMismatch"
  ELSE "Active"

Init ==
  /\ accountCount = 1
  /\ hasMyNumber = FALSE
  /\ withholding = "Withholding"
  /\ dividendInAccount = FALSE
  /\ dividendMethod = "Proportional"
  /\ changeRequested = FALSE
  /\ hasYtdActivity = FALSE
  /\ hasTransferIn = FALSE
  /\ transferDataMatched = TRUE
  /\ realizedGain = 0
  /\ dividendIncome = 0
  /\ taxWithheld = 0
  /\ refundAmount = 0
  /\ reportMatched = TRUE
  /\ changedAfterActivity = FALSE

RegisterMyNumber ==
  /\ ~hasMyNumber
  /\ hasMyNumber' = TRUE
  /\ UNCHANGED <<accountCount, withholding, dividendInAccount, dividendMethod,
                 changeRequested, hasYtdActivity, hasTransferIn, transferDataMatched,
                 realizedGain, dividendIncome, taxWithheld, refundAmount,
                 reportMatched, changedAfterActivity>>

\* 正常版でも遷移時に changedAfterActivity' を計算し、ガード欠落時に違反を検出可能にする
ChangeWithholding(newType) ==
  /\ hasMyNumber
  /\ ~hasYtdActivity
  /\ newType # withholding
  /\ withholding' = newType
  /\ dividendInAccount' = IF newType = "NoWithholding" THEN FALSE ELSE dividendInAccount
  /\ changedAfterActivity' = (changedAfterActivity \/ (hasYtdActivity /\ newType # withholding))
  /\ UNCHANGED <<accountCount, hasMyNumber, dividendMethod, changeRequested, hasYtdActivity,
                 hasTransferIn, transferDataMatched, realizedGain, dividendIncome,
                 taxWithheld, refundAmount, reportMatched>>

\* バグ版: ~hasYtdActivity ガードを忘れた源泉徴収区分変更
BuggyChangeWithholding(newType) ==
  /\ hasMyNumber
  /\ newType # withholding
  /\ withholding' = newType
  /\ dividendInAccount' = IF newType = "NoWithholding" THEN FALSE ELSE dividendInAccount
  /\ changedAfterActivity' = (changedAfterActivity \/ (hasYtdActivity /\ newType # withholding))
  /\ UNCHANGED <<accountCount, hasMyNumber, dividendMethod, changeRequested, hasYtdActivity,
                 hasTransferIn, transferDataMatched, realizedGain, dividendIncome,
                 taxWithheld, refundAmount, reportMatched>>

ChangeDividendMethod(newMethod) ==
  /\ hasMyNumber
  /\ newMethod # dividendMethod
  /\ dividendMethod' = newMethod
  /\ dividendInAccount' = IF newMethod # "Proportional" THEN FALSE ELSE dividendInAccount
  /\ UNCHANGED <<accountCount, hasMyNumber, withholding, changeRequested, hasYtdActivity,
                 hasTransferIn, transferDataMatched, realizedGain, dividendIncome,
                 taxWithheld, refundAmount, reportMatched, changedAfterActivity>>

EnableDividendInAccount ==
  /\ hasMyNumber
  /\ withholding = "Withholding"
  /\ dividendMethod = "Proportional"
  /\ ~dividendInAccount
  /\ dividendInAccount' = TRUE
  /\ UNCHANGED <<accountCount, hasMyNumber, withholding, dividendMethod,
                 changeRequested, hasYtdActivity, hasTransferIn, transferDataMatched,
                 realizedGain, dividendIncome, taxWithheld, refundAmount,
                 reportMatched, changedAfterActivity>>

RecordTrade(gain, wh) ==
  /\ hasMyNumber
  /\ (withholding = "NoWithholding" => wh = 0)
  /\ realizedGain \in -100000..100000
  /\ taxWithheld <= 40000
  /\ hasYtdActivity' = TRUE
  /\ realizedGain' = realizedGain + gain
  /\ taxWithheld' = taxWithheld + wh
  /\ refundAmount' = ExpectedRefund(realizedGain + gain, dividendIncome, taxWithheld + wh)
  /\ UNCHANGED <<accountCount, hasMyNumber, withholding, dividendInAccount,
                 dividendMethod, changeRequested, hasTransferIn, transferDataMatched,
                 dividendIncome, reportMatched, changedAfterActivity>>

ReceiveDividend(div, wh) ==
  /\ hasMyNumber
  /\ dividendInAccount
  /\ dividendIncome <= 100000
  /\ taxWithheld <= 40000
  /\ hasYtdActivity' = TRUE
  /\ dividendIncome' = dividendIncome + div
  /\ taxWithheld' = taxWithheld + wh
  /\ refundAmount' = ExpectedRefund(realizedGain, dividendIncome + div, taxWithheld + wh)
  /\ UNCHANGED <<accountCount, hasMyNumber, withholding, dividendInAccount,
                 dividendMethod, changeRequested, hasTransferIn, transferDataMatched,
                 realizedGain, reportMatched, changedAfterActivity>>

Next ==
  \/ RegisterMyNumber
  \/ ChangeWithholding("Withholding")
  \/ ChangeWithholding("NoWithholding")
  \/ ChangeDividendMethod("Proportional")
  \/ ChangeDividendMethod("BankTransfer")
  \/ ChangeDividendMethod("Conventional")
  \/ EnableDividendInAccount
  \/ \E gain \in {-50000, 100000}, wh \in {0, 20000} : RecordTrade(gain, wh)
  \/ \E div \in {10000, 30000}, wh \in {2000, 6000} : ReceiveDividend(div, wh)
  \/ UNCHANGED vars

BuggyNext ==
  \/ Next
  \/ BuggyChangeWithholding("Withholding")
  \/ BuggyChangeWithholding("NoWithholding")

Spec == Init /\ [][Next]_vars
BuggySpec == Init /\ [][BuggyNext]_vars

\* 不変条件
InvSingleAccount == accountCount = 1
InvDividendConsistency ==
  dividendInAccount => (withholding = "Withholding" /\ dividendMethod = "Proportional")
InvNoWithholdingZeroTax ==
  withholding = "NoWithholding" => taxWithheld = 0
InvNoChangeAfterActivity == ~changedAfterActivity
InvRefundBounds == refundAmount >= 0 /\ refundAmount <= taxWithheld
InvActiveWhenMyNumber == hasMyNumber => EvaluateStatus = "Active"

AllInvariants ==
  /\ InvSingleAccount
  /\ InvDividendConsistency
  /\ InvNoWithholdingZeroTax
  /\ InvNoChangeAfterActivity
  /\ InvRefundBounds
  /\ InvActiveWhenMyNumber

=============================================================================

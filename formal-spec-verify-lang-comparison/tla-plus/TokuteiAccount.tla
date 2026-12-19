---------------------------- MODULE TokuteiAccount ----------------------------
EXTENDS Integers

\* TLA+ による特定口座チェック業務の状態遷移・不変条件モデル (Quint との比較用)
\* 実行方法:
\*   java -cp ../tools/tla2tools.jar tlc2.TLC -config TokuteiAccount.cfg TokuteiAccount.tla

VARIABLES
  accountCount,
  hasMyNumber,
  withholding,           \* "Withholding" | "NoWithholding"
  dividendInAccount,
  dividendMethod,        \* "Proportional" | "BankTransfer" | "Conventional"
  hasYtdActivity,
  realizedGain,
  dividendIncome,
  taxWithheld,
  refundAmount,
  reportMatched,
  changedAfterActivity

vars == <<
  accountCount, hasMyNumber, withholding, dividendInAccount, dividendMethod,
  hasYtdActivity, realizedGain, dividendIncome, taxWithheld, refundAmount,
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
  ELSE IF withholding = "NoWithholding" /\ dividendInAccount THEN "ErrorDividendWithoutWithholding"
  ELSE IF withholding = "Withholding" /\ dividendInAccount /\ dividendMethod # "Proportional" THEN
    "ErrorDividendMethodMismatch"
  ELSE IF refundAmount # ExpectedRefund(realizedGain, dividendIncome, taxWithheld) THEN
    "ErrorTaxRefundInvalid"
  ELSE IF ~reportMatched THEN "ErrorAnnualReportMismatch"
  ELSE "Active"

Init ==
  /\ accountCount = 1
  /\ hasMyNumber = FALSE
  /\ withholding = "Withholding"
  /\ dividendInAccount = FALSE
  /\ dividendMethod = "Proportional"
  /\ hasYtdActivity = FALSE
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
                 hasYtdActivity, realizedGain, dividendIncome, taxWithheld,
                 refundAmount, reportMatched, changedAfterActivity>>

ChangeWithholding(newType) ==
  /\ hasMyNumber
  /\ ~hasYtdActivity
  /\ newType # withholding
  /\ withholding' = newType
  /\ dividendInAccount' = IF newType = "NoWithholding" THEN FALSE ELSE dividendInAccount
  /\ UNCHANGED <<accountCount, hasMyNumber, dividendMethod, hasYtdActivity,
                 realizedGain, dividendIncome, taxWithheld, refundAmount,
                 reportMatched, changedAfterActivity>>

EnableDividendInAccount ==
  /\ hasMyNumber
  /\ withholding = "Withholding"
  /\ dividendMethod = "Proportional"
  /\ ~dividendInAccount
  /\ dividendInAccount' = TRUE
  /\ UNCHANGED <<accountCount, hasMyNumber, withholding, dividendMethod,
                 hasYtdActivity, realizedGain, dividendIncome, taxWithheld,
                 refundAmount, reportMatched, changedAfterActivity>>

RecordTrade(gain, wh) ==
  /\ hasMyNumber
  /\ realizedGain \in -100000..100000
  /\ taxWithheld <= 40000
  /\ hasYtdActivity' = TRUE
  /\ realizedGain' = realizedGain + gain
  /\ taxWithheld' = taxWithheld + wh
  /\ refundAmount' = ExpectedRefund(realizedGain + gain, dividendIncome, taxWithheld + wh)
  /\ UNCHANGED <<accountCount, hasMyNumber, withholding, dividendInAccount,
                 dividendMethod, dividendIncome, reportMatched, changedAfterActivity>>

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
                 dividendMethod, realizedGain, reportMatched, changedAfterActivity>>

Next ==
  \/ RegisterMyNumber
  \/ ChangeWithholding("Withholding")
  \/ ChangeWithholding("NoWithholding")
  \/ EnableDividendInAccount
  \/ \E gain \in {-50000, 100000}, wh \in {0, 20000} : RecordTrade(gain, wh)
  \/ \E div \in {10000, 30000}, wh \in {2000, 6000} : ReceiveDividend(div, wh)
  \/ UNCHANGED vars

Spec == Init /\ [][Next]_vars

\* 不変条件
InvSingleAccount == accountCount <= 1
InvDividendConsistency ==
  dividendInAccount => (withholding = "Withholding" /\ dividendMethod = "Proportional")
InvNoChangeAfterActivity == ~changedAfterActivity
InvRefundBounds == refundAmount >= 0 /\ refundAmount <= taxWithheld
InvActiveWhenMyNumber == hasMyNumber => EvaluateStatus = "Active"

AllInvariants ==
  /\ InvSingleAccount
  /\ InvDividendConsistency
  /\ InvNoChangeAfterActivity
  /\ InvRefundBounds
  /\ InvActiveWhenMyNumber

=============================================================================

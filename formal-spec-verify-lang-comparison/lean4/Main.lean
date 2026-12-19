import TokuteiAccount

open TokuteiAccount

def baseActiveAccount : AccountInput := {
  accountCount := 1
  hasMyNumber := true
  withholding := .Withholding
  dividendInAccount := true
  dividendMethod := .Proportional
  changeRequested := false
  hasYtdTradeOrDividend := false
  hasTransferIn := false
  transferDataMatched := true
  realizedGain := -50000
  dividendIncome := 100000
  taxWithheld := 20000
  refundAmount := 10000
  reportMatched := true
}

def main : IO Unit := do
  let cases : List (String × AccountInput) := [
    ("正常 (損益通算・還付あり)", baseActiveAccount),
    ("重複開設", { baseActiveAccount with accountCount := 2 }),
    ("マイナンバー未告知", { baseActiveAccount with hasMyNumber := false }),
    ("年初取引後の区分変更", { baseActiveAccount with changeRequested := true, hasYtdTradeOrDividend := true }),
    ("配当受取方式不一致", { baseActiveAccount with dividendMethod := .BankTransfer }),
    ("還付税額不整合", { baseActiveAccount with refundAmount := 15000 })
  ]
  for (label, acc) in cases do
    IO.println s!"{label}: {repr (evaluateStatus acc)}"

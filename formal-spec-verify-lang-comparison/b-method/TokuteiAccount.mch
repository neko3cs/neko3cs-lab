/*
 * B-Method (Abstract Machine) による特定口座チェック業務の仕様モデル
 *
 * 検証方法 (ProB CLI):
 *   probcli TokuteiAccount.mch -model_check
 */

MACHINE TokuteiAccount

SETS
  WITHHOLDING = {Withholding, NoWithholding};
  DIV_METHOD  = {Proportional, BankTransfer, Conventional};
  STATUS      = {Active, PendingMyNumber, RejectedDuplicate,
                 RejectedChangeLocked, ErrorDividendMethodMismatch}

VARIABLES
  accountCount,
  hasMyNumber,
  withholding,
  dividendInAccount,
  dividendMethod,
  hasYtdActivity,
  changedAfterActivity

INVARIANT
  accountCount : 1..1 &
  hasMyNumber : BOOL &
  withholding : WITHHOLDING &
  dividendInAccount : BOOL &
  dividendMethod : DIV_METHOD &
  hasYtdActivity : BOOL &
  changedAfterActivity : BOOL &
  (dividendInAccount = TRUE => (withholding = Withholding & dividendMethod = Proportional)) &
  changedAfterActivity = FALSE

INITIALISATION
  accountCount := 1 ||
  hasMyNumber := FALSE ||
  withholding := Withholding ||
  dividendInAccount := FALSE ||
  dividendMethod := Proportional ||
  hasYtdActivity := FALSE ||
  changedAfterActivity := FALSE

OPERATIONS
  RegisterMyNumber =
  PRE
    hasMyNumber = FALSE
  THEN
    hasMyNumber := TRUE
  END;

  ChangeDividendMethod(newMethod) =
  PRE
    newMethod : DIV_METHOD &
    hasMyNumber = TRUE
  THEN
    dividendMethod := newMethod ||
    IF newMethod /= Proportional THEN
      dividendInAccount := FALSE
    END
  END;

  EnableDividendInAccount =
  PRE
    hasMyNumber = TRUE &
    withholding = Withholding &
    dividendMethod = Proportional
  THEN
    dividendInAccount := TRUE
  END;

  /* ガード hasYtdActivity = FALSE を外すと changedAfterActivity = TRUE になり不変条件違反を検出 */
  ChangeWithholding(newType) =
  PRE
    newType : WITHHOLDING &
    hasMyNumber = TRUE &
    hasYtdActivity = FALSE
  THEN
    withholding := newType ||
    IF newType = NoWithholding THEN
      dividendInAccount := FALSE
    END ||
    IF hasYtdActivity = TRUE & newType /= withholding THEN
      changedAfterActivity := TRUE
    END
  END;

  RecordTrade =
  PRE
    hasMyNumber = TRUE
  THEN
    hasYtdActivity := TRUE
  END;

  st <-- EvaluateStatus =
  BEGIN
    IF hasMyNumber = FALSE THEN
      st := PendingMyNumber
    ELSIF dividendInAccount = TRUE & (withholding /= Withholding or dividendMethod /= Proportional) THEN
      st := ErrorDividendMethodMismatch
    ELSE
      st := Active
    END
  END

END

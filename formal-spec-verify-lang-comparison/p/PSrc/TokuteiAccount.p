// P による特定口座チェック業務の非同期イベント駆動モデル (PSrc)

enum WithholdingType {
  WITHHOLDING,
  NO_WITHHOLDING
}

enum DividendMethod {
  PROPORTIONAL,
  BANK_TRANSFER
}

enum AccountStatus {
  ACTIVE,
  PENDING_MY_NUMBER,
  REJECTED_CHANGE_LOCKED,
  ERR_DIVIDEND_METHOD
}

event eRegisterMyNumber;
event eEnableDividend;
event eChangeWithholding: WithholdingType;
event eRecordTrade: int;

// モニターへ通知する観測イベント
event eStatusObserved: (
  hasMyNumber: bool,
  withholding: WithholdingType,
  dividendInAccount: bool,
  dividendMethod: DividendMethod,
  changedAfterTrade: bool
);

machine TokuteiAccountMachine {
  var hasMyNumber: bool;
  var withholding: WithholdingType;
  var dividendInAccount: bool;
  var dividendMethod: DividendMethod;
  var hasYtdActivity: bool;

  start state PendingMyNumber {
    entry {
      hasMyNumber = false;
      withholding = WITHHOLDING;
      dividendInAccount = false;
      dividendMethod = PROPORTIONAL;
      hasYtdActivity = false;
    }

    on eRegisterMyNumber do {
      hasMyNumber = true;
      announce eStatusObserved, (
        hasMyNumber = hasMyNumber,
        withholding = withholding,
        dividendInAccount = dividendInAccount,
        dividendMethod = dividendMethod,
        changedAfterTrade = false
      );
      goto Active;
    }

    ignore eEnableDividend, eChangeWithholding, eRecordTrade;
  }

  state Active {
    on eEnableDividend do {
      if (withholding == WITHHOLDING && dividendMethod == PROPORTIONAL) {
        dividendInAccount = true;
      }
      announce eStatusObserved, (
        hasMyNumber = hasMyNumber,
        withholding = withholding,
        dividendInAccount = dividendInAccount,
        dividendMethod = dividendMethod,
        changedAfterTrade = false
      );
    }

    on eChangeWithholding do (newType: WithholdingType) {
      // 年初取引・配当受入れ前のみ変更許可
      if (!hasYtdActivity) {
        withholding = newType;
        if (newType == NO_WITHHOLDING) {
          dividendInAccount = false;
        }
      }
      announce eStatusObserved, (
        hasMyNumber = hasMyNumber,
        withholding = withholding,
        dividendInAccount = dividendInAccount,
        dividendMethod = dividendMethod,
        changedAfterTrade = false
      );
    }

    on eRecordTrade do (gain: int) {
      hasYtdActivity = true;
      announce eStatusObserved, (
        hasMyNumber = hasMyNumber,
        withholding = withholding,
        dividendInAccount = dividendInAccount,
        dividendMethod = dividendMethod,
        changedAfterTrade = false
      );
    }

    ignore eRegisterMyNumber;
  }
}

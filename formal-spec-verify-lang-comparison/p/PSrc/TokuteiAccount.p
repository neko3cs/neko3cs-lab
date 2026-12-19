// P による特定口座チェック業務の非同期イベント駆動モデル (PSrc)

enum WithholdingType {
  WITHHOLDING,
  NO_WITHHOLDING
}

enum DividendMethod {
  PROPORTIONAL,
  BANK_TRANSFER,
  CONVENTIONAL
}

event eRegisterMyNumber;
event eEnableDividend;
event eChangeDividendMethod: DividendMethod;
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
  var changedAfterTrade: bool;

  fun EmitStatus() {
    announce eStatusObserved, (
      hasMyNumber = hasMyNumber,
      withholding = withholding,
      dividendInAccount = dividendInAccount,
      dividendMethod = dividendMethod,
      changedAfterTrade = changedAfterTrade
    );
  }

  start state PendingMyNumber {
    entry {
      hasMyNumber = false;
      withholding = WITHHOLDING;
      dividendInAccount = false;
      dividendMethod = PROPORTIONAL;
      hasYtdActivity = false;
      changedAfterTrade = false;
    }

    on eRegisterMyNumber do {
      hasMyNumber = true;
      EmitStatus();
      goto Active;
    }

    ignore eEnableDividend, eChangeDividendMethod, eChangeWithholding, eRecordTrade;
  }

  state Active {
    on eEnableDividend do {
      if (withholding == WITHHOLDING && dividendMethod == PROPORTIONAL) {
        dividendInAccount = true;
      }
      EmitStatus();
    }

    on eChangeDividendMethod do (newMethod: DividendMethod) {
      dividendMethod = newMethod;
      if (newMethod != PROPORTIONAL) {
        dividendInAccount = false;
      }
      EmitStatus();
    }

    on eChangeWithholding do (newType: WithholdingType) {
      var prev: WithholdingType;
      prev = withholding;
      // 年初取引・配当受入れ前のみ変更許可
      if (!hasYtdActivity) {
        withholding = newType;
        if (newType == NO_WITHHOLDING) {
          dividendInAccount = false;
        }
      }
      // ガードが外れた場合にモニターで違反を検出できるよう、状態変数を実更新する
      if (hasYtdActivity && withholding != prev) {
        changedAfterTrade = true;
      }
      EmitStatus();
    }

    on eRecordTrade do (gain: int) {
      hasYtdActivity = true;
      EmitStatus();
    }

    ignore eRegisterMyNumber;
  }
}

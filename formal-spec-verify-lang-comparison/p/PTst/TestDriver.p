// 非決定的な操作列を生成するテストドライバ (PTst)

machine TestDriver {
  start state Init {
    entry {
      var acc: TokuteiAccountMachine;
      var i: int;
      var choice: int;
      acc = new TokuteiAccountMachine();
      send acc, eRegisterMyNumber;

      i = 0;
      while (i < 6) {
        choice = choose(6);
        if (choice == 0) {
          send acc, eEnableDividend;
        } else if (choice == 1) {
          send acc, eChangeDividendMethod, BANK_TRANSFER;
        } else if (choice == 2) {
          send acc, eChangeDividendMethod, PROPORTIONAL;
        } else if (choice == 3) {
          send acc, eChangeWithholding, NO_WITHHOLDING;
        } else if (choice == 4) {
          send acc, eChangeWithholding, WITHHOLDING;
        } else {
          send acc, eRecordTrade, -50000;
        }
        i = i + 1;
      }
    }
  }
}

test tcTokuteiLifecycle [main = TestDriver]:
  assert TokuteiInvariants in { TestDriver, TokuteiAccountMachine };

// テストドライバ (PTst)

machine TestDriver {
  start state Init {
    entry {
      var acc: TokuteiAccountMachine;
      acc = new TokuteiAccountMachine();
      send acc, eRegisterMyNumber;
      send acc, eEnableDividend;
      send acc, eChangeWithholding, NO_WITHHOLDING;
      send acc, eRecordTrade, -50000;
      send acc, eChangeWithholding, WITHHOLDING;
    }
  }
}

test tcTokuteiLifecycle [main = TestDriver]:
  assert TokuteiInvariants in { TestDriver, TokuteiAccountMachine };

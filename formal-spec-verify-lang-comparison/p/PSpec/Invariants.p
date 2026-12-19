// 安全性モニター (PSpec)

spec TokuteiInvariants observes eStatusObserved {
  start state Monitoring {
    on eStatusObserved do (s: (
      hasMyNumber: bool,
      withholding: WithholdingType,
      dividendInAccount: bool,
      dividendMethod: DividendMethod,
      changedAfterTrade: bool
    )) {
      assert s.hasMyNumber, "Active口座はマイナンバー登録済みである必要があります";
      assert !s.dividendInAccount || (s.withholding == WITHHOLDING && s.dividendMethod == PROPORTIONAL),
        "配当受入ありは源泉徴収あり・株式数比例配分方式が必須です";
      assert !s.changedAfterTrade, "年初取引後の源泉徴収区分変更は禁止です";
    }
  }
}

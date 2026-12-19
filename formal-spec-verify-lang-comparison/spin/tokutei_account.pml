/*
 * SPIN (Promela) による特定口座チェック業務の並行・状態遷移検証サンプル
 *
 * 正常系検証:
 *   spin -a tokutei_account.pml
 *   cc -o pan pan.c
 *   ./pan -a
 *
 * バグ版 (年初取引後の区分変更ガード漏れ) の反例検出:
 *   spin -a -DBUGGY tokutei_account.pml
 *   cc -o pan pan.c
 *   ./pan -a
 */

mtype = {
  WITHHOLDING, NO_WITHHOLDING,
  PROPORTIONAL, BANK_TRANSFER,
  ST_ACTIVE, ST_PENDING_MY_NUMBER, ST_REJECTED_CHANGE_LOCKED,
  ST_ERR_DIVIDEND_METHOD, ST_ERR_DIVIDEND_NO_WH
};

/* 口座状態 */
bool hasMyNumber = false;
mtype withholding = WITHHOLDING;
bool dividendInAccount = false;
mtype dividendMethod = PROPORTIONAL;
bool hasYtdActivity = false;
bool changedAfterActivity = false;

/* 現在のステータス判定 */
inline evaluate_status(res) {
  if
  :: !hasMyNumber -> res = ST_PENDING_MY_NUMBER
  :: hasMyNumber && withholding == NO_WITHHOLDING && dividendInAccount ->
       res = ST_ERR_DIVIDEND_NO_WH
  :: hasMyNumber && withholding == WITHHOLDING && dividendInAccount && dividendMethod != PROPORTIONAL ->
       res = ST_ERR_DIVIDEND_METHOD
  :: else -> res = ST_ACTIVE
  fi
}

/* 並行して口座操作を行うプロセス */
active proctype AccountLifecycle() {
  mtype st;
  /* 1. マイナンバー登録 */
  hasMyNumber = true;
  evaluate_status(st);
  assert(st == ST_ACTIVE);

  /* 2. 非決定的に操作を繰り返す */
  do
  :: atomic {
       /* 配当受入有効化 (源泉徴収あり かつ 株式数比例配分方式が前提) */
       (withholding == WITHHOLDING && dividendMethod == PROPORTIONAL && !dividendInAccount) ->
       dividendInAccount = true
     }
  :: atomic {
       /* 取引または配当受入の発生 (以後の区分変更をロック) */
       !hasYtdActivity ->
       hasYtdActivity = true
     }
  :: atomic {
       /* 源泉徴収区分の変更 */
#ifdef BUGGY
       /* バグ版: !hasYtdActivity ガードを忘れている */
       if
       :: withholding == WITHHOLDING ->
            withholding = NO_WITHHOLDING;
            dividendInAccount = false
       :: withholding == NO_WITHHOLDING ->
            withholding = WITHHOLDING
       fi;
       if
       :: hasYtdActivity -> changedAfterActivity = true
       :: else -> skip
       fi
#else
       !hasYtdActivity ->
       if
       :: withholding == WITHHOLDING ->
            withholding = NO_WITHHOLDING;
            dividendInAccount = false
       :: withholding == NO_WITHHOLDING ->
            withholding = WITHHOLDING
       fi
#endif
     }
  :: break
  od
}

/* LTL 不変条件 */
ltl inv_dividend_consistency {
  [](!dividendInAccount || (withholding == WITHHOLDING && dividendMethod == PROPORTIONAL))
}

ltl inv_no_change_after_activity {
  [](!changedAfterActivity)
}

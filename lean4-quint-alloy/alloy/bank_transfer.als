/*
 * Bank Transfer Specification in Alloy 6
 *
 * 同じ「銀行口座間の送金」仕様を Alloy 6（関係論理 + 時相論理）で記述し、
 * 有界モデル検査によって不変条件の成立確認および反例（Counterexample）の自動発見を行う。
 *
 * 注意: Alloy の Int は有限ビット幅（符号付き）のため、
 * 5 Int (-16..15) の範囲でオーバーフローしない初期残高（各口座 2、合計 6）を使用している。
 */

sig Account {
  var balance: one Int
}

/** 初期状態: すべての口座残高が 2 */
pred init {
  all a: Account | a.balance = 2
}

/** 送金イベント（正しい仕様） */
pred transfer[fromAcc, toAcc: Account, amount: Int] {
  // ガード条件（前提条件）
  fromAcc != toAcc
  amount > 0
  fromAcc.balance >= amount

  // 状態遷移（効果）
  fromAcc.balance' = minus[fromAcc.balance, amount]
  toAcc.balance'   = plus[toAcc.balance, amount]

  // フレーム条件（関係ない口座の残高は変化しない）
  all a: Account - fromAcc - toAcc | a.balance' = a.balance
}

/** 何も起きない遷移（Stuttering） */
pred stutter {
  all a: Account | a.balance' = a.balance
}

/** 正しいシステムの 1 ステップ遷移 */
pred step {
  stutter
  or
  some fromAcc, toAcc: Account, amount: Int | transfer[fromAcc, toAcc, amount]
}

/** 正しいシステムのトレース */
pred trace {
  init
  always step
}

// --- 検証したい性質（Assertions） ---

/** 不変条件 1: すべての口座残高は常に 0 以上 */
assert NonNegativeBalances {
  trace implies always (all a: Account | a.balance >= 0)
}

/** 不変条件 2: すべての遷移前後で全口座の残高合計が保存される */
assert TotalSupplyPreserved {
  trace implies always ((sum a: Account | a.balance') = (sum a: Account | a.balance))
}

// 3 口座、5 bit 整数 (-16..15)、最大 6 ステップの範囲で反例が存在しないことを検査
check NonNegativeBalances  for exactly 3 Account, 5 Int, 6 steps
check TotalSupplyPreserved for exactly 3 Account, 5 Int, 6 steps

// --- バグのある仕様（反例発見のデモ用） ---

/** 意図的なバグ: 残高不足チェック (`fromAcc.balance >= amount`) を忘れた送金 */
pred buggyTransfer[fromAcc, toAcc: Account, amount: Int] {
  fromAcc != toAcc
  amount > 0
  // fromAcc.balance >= amount を忘れた！

  fromAcc.balance' = minus[fromAcc.balance, amount]
  toAcc.balance'   = plus[toAcc.balance, amount]
  all a: Account - fromAcc - toAcc | a.balance' = a.balance
}

pred buggyTrace {
  init
  always (
    stutter
    or
    some fromAcc, toAcc: Account, amount: Int | buggyTransfer[fromAcc, toAcc, amount]
  )
}

/** バグのある仕様では残高が負になる反例（Counterexample）が自動発見される */
assert BuggyNonNegativeBalances {
  buggyTrace implies always (all a: Account | a.balance >= 0)
}

check BuggyNonNegativeBalances for exactly 3 Account, 5 Int, 4 steps

// 正常な送金が少なくとも 1 回起きる実行例を探索して可視化する
run ShowExample {
  trace
  eventually (some fromAcc, toAcc: Account, amount: Int | transfer[fromAcc, toAcc, amount])
} for exactly 3 Account, 5 Int, 4 steps

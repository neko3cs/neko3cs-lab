// Bank Transfer Specification in Quint
//
// 同じ「銀行口座間の送金」仕様を Quint (TLA+ ベース) で記述し、
// シミュレーション (`quint run`) やシナリオテスト (`quint test`)、
// モデル検査 (`quint verify`) で不変条件を検証する。

module bank_transfer {
  type Account = str

  pure val ACCOUNTS: Set[Account] = Set("alice", "bob", "charlie")
  pure val INITIAL_BALANCE: int = 100
  pure val TOTAL_SUPPLY: int = ACCOUNTS.size() * INITIAL_BALANCE

  /// 状態変数: 各口座の残高
  var balances: Account -> int

  /// 初期状態: 全口座の残高が 100
  action init = {
    balances' = ACCOUNTS.mapBy(_ => INITIAL_BALANCE)
  }

  /// 送金アクション（正しい仕様）
  action transfer(fromAcc: Account, toAcc: Account, amount: int): bool = all {
    fromAcc != toAcc,
    amount > 0,
    balances.get(fromAcc) >= amount,
    balances' = balances
      .set(fromAcc, balances.get(fromAcc) - amount)
      .set(toAcc, balances.get(toAcc) + amount),
  }

  /// 非決定的な 1 ステップ遷移
  action step = {
    val senders = ACCOUNTS.filter(acc => balances.get(acc) > 0)
    nondet fromAcc = senders.oneOf()
    nondet toAcc = ACCOUNTS.exclude(Set(fromAcc)).oneOf()
    nondet amount = 1.to(balances.get(fromAcc)).oneOf()
    transfer(fromAcc, toAcc, amount)
  }

  // --- 不変条件 (Invariants) ---

  /// 不変条件 1: すべての口座残高は 0 以上
  val nonNegativeBalances: bool =
    ACCOUNTS.forall(acc => balances.get(acc) >= 0)

  /// 全口座の残高合計
  val totalSupply: int =
    ACCOUNTS.fold(0, (sum, acc) => sum + balances.get(acc))

  /// 不変条件 2: 全口座の残高合計は常に一定
  val totalSupplyPreserved: bool =
    totalSupply == TOTAL_SUPPLY

  /// すべての不変条件
  val allInvariants: bool = all {
    nonNegativeBalances,
    totalSupplyPreserved,
  }

  // --- バグのある仕様（反例探索のデモ用） ---

  /// 意図的なバグ: 残高不足チェック (`balances.get(fromAcc) >= amount`) を忘れた送金
  action buggyTransfer(fromAcc: Account, toAcc: Account, amount: int): bool = all {
    fromAcc != toAcc,
    amount > 0,
    balances' = balances
      .set(fromAcc, balances.get(fromAcc) - amount)
      .set(toAcc, balances.get(toAcc) + amount),
  }

  /// バグのある遷移（`quint run --step=buggyStep --invariant=allInvariants` で反例を発見できる）
  action buggyStep = {
    nondet fromAcc = ACCOUNTS.oneOf()
    nondet toAcc = ACCOUNTS.exclude(Set(fromAcc)).oneOf()
    nondet amount = 1.to(200).oneOf()
    buggyTransfer(fromAcc, toAcc, amount)
  }

  // --- ユニット / シナリオテスト (`quint test` で実行) ---

  run transferScenarioTest = {
    init
      .then(transfer("alice", "bob", 30))
      .then(transfer("bob", "charlie", 50))
      .then(all {
        assert(balances.get("alice") == 70),
        assert(balances.get("bob") == 80),
        assert(balances.get("charlie") == 150),
        assert(allInvariants),
        balances' = balances,
      })
  }
}

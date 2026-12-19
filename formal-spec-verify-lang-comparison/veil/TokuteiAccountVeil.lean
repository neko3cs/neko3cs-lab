module

public import Veil

/-!
# Veil 2.0 による特定口座チェック業務の帰納的不変条件検証

Lean 4 上の Veil DSL で特定口座の状態遷移システムを定義し、
裏側の SMT ソルバ (Z3 / cvc5) によって全顧客に対する帰納的不変条件を自動検証します。

実行方法:
  cd veil
  lake build
-/

veil module TokuteiAccountVeil

type customer

relation opened (c : customer) : Bool
relation hasMyNumber (c : customer) : Bool
relation withholding (c : customer) : Bool
relation dividendInAccount (c : customer) : Bool
relation proportional (c : customer) : Bool
relation hasYtdActivity (c : customer) : Bool
relation changedAfterActivity (c : customer) : Bool

#gen_state

after_init {
  opened C := false
  hasMyNumber C := false
  withholding C := true
  dividendInAccount C := false
  proportional C := true
  hasYtdActivity C := false
  changedAfterActivity C := false
}

action openAccount (c : customer) {
  require ¬ opened c
  opened c := true
}

action registerMyNumber (c : customer) {
  require opened c
  hasMyNumber c := true
}

action changeDividendMethod (c : customer) (isProportional : Bool) {
  require opened c
  require hasMyNumber c
  proportional c := isProportional
  if ¬ isProportional then
    dividendInAccount c := false
}

action enableDividendInAccount (c : customer) {
  require opened c
  require hasMyNumber c
  require withholding c
  require proportional c
  dividendInAccount c := true
}

-- ガード `require ¬ hasYtdActivity c` を外すと changedAfterActivity が true になり
-- 不変条件 no_change_after_activity の反例が自動検出される
action changeWithholding (c : customer) (newWithholding : Bool) {
  require opened c
  require hasMyNumber c
  require ¬ hasYtdActivity c
  if hasYtdActivity c ∧ newWithholding ≠ withholding c then
    changedAfterActivity c := true
  withholding c := newWithholding
  if ¬ newWithholding then
    dividendInAccount c := false
}

action recordTrade (c : customer) {
  require opened c
  require hasMyNumber c
  hasYtdActivity c := true
}

-- 不変条件1: 配当受入ありならば、必ず源泉徴収あり かつ 株式数比例配分方式
safety [dividend_consistency]
  dividendInAccount C → (withholding C ∧ proportional C)

-- 不変条件2: 年初取引・配当受入後に源泉徴収区分が変更されない
safety [no_change_after_activity]
  ¬ changedAfterActivity C

#gen_spec
#check_invariants

end TokuteiAccountVeil

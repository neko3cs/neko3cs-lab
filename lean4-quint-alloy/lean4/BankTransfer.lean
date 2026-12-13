/-!
# Bank Transfer Specification & Proof in Lean 4

同じ「銀行口座間の送金」仕様を Lean 4 で定義し、
すべての到達可能状態（任意の回数の送金後）において以下が成立することを数学的に証明する。

1. 残高非負 (No Overdraft): すべての口座の残高は常に 0 以上
2. 総額保存 (Conservation of Money): 全口座の残高合計は初期状態から変化しない
-/

namespace BankTransfer

/-- 口座の識別子 -/
inductive Account where
  | alice
  | bob
  | charlie
  deriving DecidableEq, Repr

/-- 口座残高を保持する台帳（負数も表現できる Int を使うことで、非負性を意味のある定理にする） -/
structure Ledger where
  alice : Int
  bob : Int
  charlie : Int
  deriving DecidableEq, Repr

/-- 指定した口座の残高を取得する -/
def Ledger.get (l : Ledger) : Account → Int
  | .alice => l.alice
  | .bob => l.bob
  | .charlie => l.charlie

/-- 指定した口座の残高を更新する -/
def Ledger.set (l : Ledger) (acc : Account) (v : Int) : Ledger :=
  match acc with
  | .alice => { l with alice := v }
  | .bob => { l with bob := v }
  | .charlie => { l with charlie := v }

/-- 全口座の残高合計 -/
def Ledger.total (l : Ledger) : Int :=
  l.alice + l.bob + l.charlie

/-- 不変条件 1: すべての口座残高が 0 以上 -/
def Ledger.allNonNeg (l : Ledger) : Prop :=
  l.alice ≥ 0 ∧ l.bob ≥ 0 ∧ l.charlie ≥ 0

/-- 初期状態: 全口座の残高が 100 -/
def initialLedger : Ledger :=
  { alice := 100, bob := 100, charlie := 100 }

/--
送金操作の仕様。
前提条件（送金額 > 0、送金元 ≠ 送金先、送金元残高 ≥ 送金額）を満たす場合のみ
新しい台帳を `some` で返し、満たさない場合は `none` を返す。
-/
def transfer (l : Ledger) (fromAcc toAcc : Account) (amount : Int) : Option Ledger :=
  if amount > 0 ∧ fromAcc ≠ toAcc ∧ l.get fromAcc ≥ amount then
    let l1 := l.set fromAcc (l.get fromAcc - amount)
    let l2 := l1.set toAcc (l1.get toAcc + amount)
    some l2
  else
    none

/--
到達可能性（初期状態 `init` から 0 回以上の有効な `transfer` で到達できる状態）。
-/
inductive Reachable (init : Ledger) : Ledger → Prop where
  | refl : Reachable init init
  | step {s s' : Ledger} {fromAcc toAcc : Account} {amount : Int} :
      Reachable init s →
      transfer s fromAcc toAcc amount = some s' →
      Reachable init s'

/-! ## 定理と証明 -/

/-- 1 回の送金は「残高非負」を保存する -/
theorem transfer_preserves_nonNeg
    (l l' : Ledger) (fromAcc toAcc : Account) (amount : Int)
    (hNonNeg : l.allNonNeg)
    (hStep : transfer l fromAcc toAcc amount = some l') :
    l'.allNonNeg := by
  unfold transfer at hStep
  split at hStep
  · rename_i hGuard
    injection hStep with hEq
    subst hEq
    rcases hNonNeg with ⟨ha, hb, hc⟩
    cases fromAcc <;> cases toAcc <;>
      simp [Ledger.get, Ledger.set, Ledger.allNonNeg] at hGuard ⊢
    all_goals first | contradiction | exact ⟨by omega, by omega, by omega⟩
  · contradiction

/-- 1 回の送金は「総額保存」を保存する -/
theorem transfer_preserves_total
    (l l' : Ledger) (fromAcc toAcc : Account) (amount : Int)
    (hStep : transfer l fromAcc toAcc amount = some l') :
    l'.total = l.total := by
  unfold transfer at hStep
  split at hStep
  · rename_i hGuard
    injection hStep with hEq
    subst hEq
    cases fromAcc <;> cases toAcc <;>
      simp [Ledger.get, Ledger.set, Ledger.total] at hGuard ⊢
    all_goals first | contradiction | omega
  · contradiction

/--
任意の回数の送金を経たすべての到達可能状態において、
「残高非負」かつ「総額保存」が常に成り立つ（構造帰納法による証明）。
-/
theorem reachable_preserves_invariants
    (init s : Ledger)
    (hInit : init.allNonNeg)
    (hReach : Reachable init s) :
    s.allNonNeg ∧ s.total = init.total := by
  induction hReach with
  | refl =>
    exact ⟨hInit, rfl⟩
  | step _ hStep ih =>
    rcases ih with ⟨ihNonNeg, ihTotal⟩
    constructor
    · exact transfer_preserves_nonNeg _ _ _ _ _ ihNonNeg hStep
    · rw [transfer_preserves_total _ _ _ _ _ hStep, ihTotal]

/-- 初期状態 `initialLedger` から到達可能なすべての状態は安全である -/
theorem system_safe (s : Ledger) (hReach : Reachable initialLedger s) :
    s.allNonNeg ∧ s.total = 300 := by
  have hInit : initialLedger.allNonNeg := by
    simp [initialLedger, Ledger.allNonNeg]
  have h := reachable_preserves_invariants initialLedger s hInit hReach
  simpa [initialLedger, Ledger.total] using h

/-! ## 実行例（Lean 4 は仕様をそのまま評価・実行することもできる） -/

#eval do
  let s1 ← transfer initialLedger .alice .bob 30
  let s2 ← transfer s1 .bob .charlie 50
  pure (s2, s2.total)

end BankTransfer

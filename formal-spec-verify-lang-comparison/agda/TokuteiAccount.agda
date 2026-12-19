-- Agda による特定口座チェック業務の依存型モデリングと健全性証明
--
-- 注: 依存型による制約エンコード (ValidDividendConfig) に焦点を絞るため、
--     還付税額の算術計算と ErrorTaxRefundInvalid は省略しています (SPEC.md 参照)。
-- 標準ライブラリ非依存の単一ファイル構成
-- 実行方法:
--   agda TokuteiAccount.agda

module TokuteiAccount where

data Bool : Set where
  true  : Bool
  false : Bool

not : Bool → Bool
not true  = false
not false = true

infixr 6 _&&_
_&&_ : Bool → Bool → Bool
true  && b = b
false && _ = false

data ⊥ : Set where

data ⊤ : Set where
  tt : ⊤

data _≡_ {A : Set} (x : A) : A → Set where
  refl : x ≡ x

data _×_ (A B : Set) : Set where
  _,_ : A → B → A × B

data ℕ : Set where
  zero : ℕ
  suc  : ℕ → ℕ

_>_ : ℕ → ℕ → Bool
zero  > _     = false
suc _ > zero  = true
suc m > suc n = m > n

data _≤_ : ℕ → ℕ → Set where
  z≤n : {n : ℕ} → zero ≤ n
  s≤s : {m n : ℕ} → m ≤ n → suc m ≤ suc n

-- ドメイン列挙型
data WithholdingType : Set where
  Withholding   : WithholdingType
  NoWithholding : WithholdingType

data DividendMethod : Set where
  Proportional : DividendMethod
  BankTransfer : DividendMethod
  Conventional : DividendMethod

data AccountStatus : Set where
  RejectedDuplicate               : AccountStatus
  PendingMyNumber                 : AccountStatus
  RejectedChangeLocked            : AccountStatus
  ErrorDividendWithoutWithholding : AccountStatus
  ErrorDividendMethodMismatch     : AccountStatus
  ErrorTransferMismatch           : AccountStatus
  ErrorAnnualReportMismatch       : AccountStatus
  Active                          : AccountStatus

eqWithholding : WithholdingType → WithholdingType → Bool
eqWithholding Withholding   Withholding   = true
eqWithholding NoWithholding NoWithholding = true
eqWithholding _             _             = false

eqDividendMethod : DividendMethod → DividendMethod → Bool
eqDividendMethod Proportional Proportional = true
eqDividendMethod BankTransfer BankTransfer = true
eqDividendMethod Conventional Conventional = true
eqDividendMethod _            _            = false

if_then_else_ : {A : Set} → Bool → A → A → A
if true  then x else _ = x
if false then _ else y = y

-- 1. 依存型による「不正な配当設定を型レベルで表現不能にする」設計
data ValidDividendConfig : WithholdingType → Bool → DividendMethod → Set where
  noDividend  : {w : WithholdingType} {m : DividendMethod}
              → ValidDividendConfig w false m
  withDivProp : ValidDividendConfig Withholding true Proportional

-- 2. 正当性が型レベルで保証された Active 口座レコード (1口座 = suc zero を型で強制)
record VerifiedActiveAccount : Set where
  constructor mkVerified
  field
    accountCount      : ℕ
    singleAccount     : accountCount ≡ suc zero
    withholding       : WithholdingType
    dividendInAccount : Bool
    dividendMethod    : DividendMethod
    validDividend     : ValidDividendConfig withholding dividendInAccount dividendMethod

-- 正常な Active 口座の例（型検査を通過する）
exampleValidAccount : VerifiedActiveAccount
exampleValidAccount = mkVerified
  (suc zero)
  refl
  Withholding
  true
  Proportional
  withDivProp

-- 3. 共通仕様 (SPEC.md) に基づくステータス判定関数
record AccountInput : Set where
  constructor mkInput
  field
    accountCount          : ℕ
    hasMyNumber           : Bool
    withholding           : WithholdingType
    dividendInAccount     : Bool
    dividendMethod        : DividendMethod
    changeRequested       : Bool
    hasYtdTradeOrDividend : Bool
    hasTransferIn         : Bool
    transferDataMatched   : Bool
    reportMatched         : Bool

open AccountInput

-- 共通仕様 (SPEC.md) に基づくステータス判定関数 (accountCount >= 1 前提)
evaluateStatus : AccountInput → AccountStatus
evaluateStatus a =
  if (accountCount a > suc zero) then RejectedDuplicate
  else if not (hasMyNumber a) then PendingMyNumber
  else if (changeRequested a && hasYtdTradeOrDividend a) then RejectedChangeLocked
  else if (eqWithholding (withholding a) NoWithholding && dividendInAccount a) then
    ErrorDividendWithoutWithholding
  else if (eqWithholding (withholding a) Withholding && dividendInAccount a
           && not (eqDividendMethod (dividendMethod a) Proportional)) then
    ErrorDividendMethodMismatch
  else if (hasTransferIn a && not (transferDataMatched a)) then ErrorTransferMismatch
  else if not (reportMatched a) then ErrorAnnualReportMismatch
  else Active

-- 定理: evaluateStatus が Active を返す入力からは、必ず ValidDividendConfig を構成できる
activeImpliesValidDividend :
  (a : AccountInput) →
  evaluateStatus a ≡ Active →
  ValidDividendConfig (withholding a) (dividendInAccount a) (dividendMethod a)
activeImpliesValidDividend
  (mkInput zero _ Withholding true Proportional _ _ _ _ _) _ = withDivProp
activeImpliesValidDividend
  (mkInput (suc zero) _ Withholding true Proportional _ _ _ _ _) _ = withDivProp
activeImpliesValidDividend
  (mkInput zero _ _ false _ _ _ _ _ _) _ = noDividend
activeImpliesValidDividend
  (mkInput (suc zero) _ _ false _ _ _ _ _ _) _ = noDividend
activeImpliesValidDividend
  (mkInput (suc (suc _)) _ _ _ _ _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero false Withholding true BankTransfer _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true Withholding true BankTransfer false _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true Withholding true BankTransfer true false _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true Withholding true BankTransfer true true _ _ _) ()
activeImpliesValidDividend
  (mkInput zero false Withholding true Conventional _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true Withholding true Conventional false _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true Withholding true Conventional true false _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true Withholding true Conventional true true _ _ _) ()
activeImpliesValidDividend
  (mkInput zero false NoWithholding true _ _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true NoWithholding true _ false _ _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true NoWithholding true _ true false _ _ _) ()
activeImpliesValidDividend
  (mkInput zero true NoWithholding true _ true true _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) false Withholding true BankTransfer _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true Withholding true BankTransfer false _ _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true Withholding true BankTransfer true false _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true Withholding true BankTransfer true true _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) false Withholding true Conventional _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true Withholding true Conventional false _ _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true Withholding true Conventional true false _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true Withholding true Conventional true true _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) false NoWithholding true _ _ _ _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true NoWithholding true _ false _ _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true NoWithholding true _ true false _ _ _) ()
activeImpliesValidDividend
  (mkInput (suc zero) true NoWithholding true _ true true _ _ _) ()

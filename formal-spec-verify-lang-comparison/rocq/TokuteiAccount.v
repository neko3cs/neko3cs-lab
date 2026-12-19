(*
 * Rocq (旧 Coq) による特定口座チェック業務の仕様定義と数学的証明
 *
 * 実行方法:
 *   coqc TokuteiAccount.v
 *   (または rocq compile TokuteiAccount.v)
 *)

From Stdlib Require Import Bool ZArith Lia.
Open Scope Z_scope.

Inductive WithholdingType : Type :=
  | Withholding
  | NoWithholding.

Inductive DividendMethod : Type :=
  | Proportional
  | BankTransfer
  | Conventional.

Inductive AccountStatus : Type :=
  | RejectedDuplicate
  | PendingMyNumber
  | RejectedChangeLocked
  | ErrorDividendWithoutWithholding
  | ErrorDividendMethodMismatch
  | ErrorTransferMismatch
  | ErrorTaxRefundInvalid
  | ErrorAnnualReportMismatch
  | Active.

Definition eqb_withholding (a b : WithholdingType) : bool :=
  match a, b with
  | Withholding, Withholding => true
  | NoWithholding, NoWithholding => true
  | _, _ => false
  end.

Definition eqb_dividend_method (a b : DividendMethod) : bool :=
  match a, b with
  | Proportional, Proportional => true
  | BankTransfer, BankTransfer => true
  | Conventional, Conventional => true
  | _, _ => false
  end.

Record AccountInput : Type := mkAccount {
  accountCount          : Z;
  hasMyNumber           : bool;
  withholding           : WithholdingType;
  dividendInAccount     : bool;
  dividendMethod        : DividendMethod;
  changeRequested       : bool;
  hasYtdTradeOrDividend : bool;
  hasTransferIn         : bool;
  transferDataMatched   : bool;
  realizedGain          : Z;
  dividendIncome        : Z;
  taxWithheld           : Z;
  refundAmount          : Z;
  reportMatched         : bool;
}.

(* 損益通算・期待還付税額 (税率20%整数切り捨て) *)
Definition expectedRefund (gain div withheld : Z) : Z :=
  let total := gain + div in
  let netTaxable := Z.max 0 total in
  let expectedTax := (netTaxable * 20) / 100 in
  Z.max 0 (withheld - expectedTax).

(* 共通仕様 (SPEC.md) に基づく口座ステータス判定 *)
Definition evaluateStatus (a : AccountInput) : AccountStatus :=
  if 1 <? accountCount a then RejectedDuplicate
  else if negb (hasMyNumber a) then PendingMyNumber
  else if changeRequested a && hasYtdTradeOrDividend a then RejectedChangeLocked
  else if eqb_withholding (withholding a) NoWithholding && dividendInAccount a then
    ErrorDividendWithoutWithholding
  else if eqb_withholding (withholding a) Withholding && dividendInAccount a
          && negb (eqb_dividend_method (dividendMethod a) Proportional) then
    ErrorDividendMethodMismatch
  else if hasTransferIn a && negb (transferDataMatched a) then ErrorTransferMismatch
  else if (eqb_withholding (withholding a) NoWithholding && (0 <? taxWithheld a))
          || negb (refundAmount a =? expectedRefund (realizedGain a) (dividendIncome a) (taxWithheld a)) then
    ErrorTaxRefundInvalid
  else if negb (reportMatched a) then ErrorAnnualReportMismatch
  else Active.

(* Active な口座が満たすべき業務不変条件 *)
Definition BusinessInvariants (a : AccountInput) : Prop :=
  accountCount a = 1 /\
  hasMyNumber a = true /\
  ~(changeRequested a = true /\ hasYtdTradeOrDividend a = true) /\
  (dividendInAccount a = true ->
     withholding a = Withholding /\ dividendMethod a = Proportional) /\
  (hasTransferIn a = true -> transferDataMatched a = true) /\
  (withholding a = NoWithholding -> taxWithheld a = 0) /\
  refundAmount a = expectedRefund (realizedGain a) (dividendIncome a) (taxWithheld a) /\
  0 <= refundAmount a <= taxWithheld a /\
  reportMatched a = true.

(* 定理1: 任意の損益・配当・源泉徴収額 (>= 0) に対して 0 <= expectedRefund <= taxWithheld *)
Theorem expectedRefund_bounds :
  forall gain div withheld : Z,
    0 <= withheld ->
    0 <= expectedRefund gain div withheld <= withheld.
Proof.
  intros gain div withheld Hw.
  unfold expectedRefund.
  assert (Hnet : 0 <= Z.max 0 (gain + div)) by lia.
  assert (Htax : 0 <= (Z.max 0 (gain + div) * 20) / 100).
  { apply Z.div_pos; lia. }
  lia.
Qed.

(* 定理2: 1 <= accountCount かつ evaluateStatus が Active を返すなら、全業務不変条件が成り立つ *)
Theorem active_implies_invariants :
  forall a : AccountInput,
    1 <= accountCount a ->
    0 <= taxWithheld a ->
    evaluateStatus a = Active ->
    BusinessInvariants a.
Proof.
  intros a Hpos Hw Hact.
  unfold evaluateStatus in Hact.
  destruct (1 <? accountCount a) eqn:Edup; [discriminate|].
  destruct (hasMyNumber a) eqn:Emn; [|discriminate].
  simpl in Hact.
  destruct (changeRequested a && hasYtdTradeOrDividend a) eqn:Elock; [discriminate|].
  destruct (eqb_withholding (withholding a) NoWithholding && dividendInAccount a) eqn:Ednowh; [discriminate|].
  destruct (eqb_withholding (withholding a) Withholding && dividendInAccount a
            && negb (eqb_dividend_method (dividendMethod a) Proportional)) eqn:Edmeth; [discriminate|].
  destruct (hasTransferIn a && negb (transferDataMatched a)) eqn:Etr; [discriminate|].
  destruct (eqb_withholding (withholding a) NoWithholding && (0 <? taxWithheld a)) eqn:Enowhtax; [discriminate|].
  simpl in Hact.
  destruct (refundAmount a =? expectedRefund (realizedGain a) (dividendIncome a) (taxWithheld a)) eqn:Eref; [|discriminate].
  simpl in Hact.
  destruct (reportMatched a) eqn:Erep; [|discriminate].
  apply Z.ltb_ge in Edup.
  apply Z.eqb_eq in Eref.
  unfold BusinessInvariants.
  split; [lia|].
  split; [exact Emn|].
  split; [intros [Hc Hy]; rewrite Hc, Hy in Elock; discriminate|].
  split.
  - intro Hdiv. rewrite Hdiv in Ednowh, Edmeth.
    destruct (withholding a) eqn:Ewh; [split; [reflexivity|] | discriminate].
    destruct (dividendMethod a) eqn:Edm; [reflexivity | discriminate | discriminate].
  - split.
    + intro Htr. rewrite Htr in Etr.
      destruct (transferDataMatched a); [reflexivity | discriminate].
    + split.
      * intro Hwh. rewrite Hwh in Enowhtax. simpl in Enowhtax.
        apply Z.ltb_ge in Enowhtax. lia.
      * split; [exact Eref|].
        split; [rewrite Eref; apply (expectedRefund_bounds _ _ _ Hw)|].
        exact Erep.
Qed.

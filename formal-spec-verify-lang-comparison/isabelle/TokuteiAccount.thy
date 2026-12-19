(*
  Isabelle/HOL による特定口座チェック業務の仕様定義と定理証明

  検証方法 (Isabelle 導入後):
    isabelle process -e 'use_thy "TokuteiAccount"'
*)

theory TokuteiAccount
  imports Main
begin

datatype withholding_type = Withholding | NoWithholding
datatype dividend_method = Proportional | BankTransfer | Conventional

datatype account_status =
    RejectedDuplicate
  | PendingMyNumber
  | RejectedChangeLocked
  | ErrorDividendWithoutWithholding
  | ErrorDividendMethodMismatch
  | ErrorTransferMismatch
  | ErrorTaxRefundInvalid
  | ErrorAnnualReportMismatch
  | Active

record account_input =
  account_count          :: nat
  has_my_number          :: bool
  withholding            :: withholding_type
  dividend_in_account    :: bool
  dividend_method        :: dividend_method
  change_requested       :: bool
  has_ytd_activity       :: bool
  has_transfer_in        :: bool
  transfer_data_matched  :: bool
  realized_gain          :: int
  dividend_income        :: nat
  tax_withheld           :: nat
  refund_amount          :: nat
  report_matched         :: bool

definition expected_refund :: "int \<Rightarrow> nat \<Rightarrow> nat \<Rightarrow> nat" where
  "expected_refund gain div_inc withheld =
     (let total = gain + int div_inc;
          net_taxable = (if total > 0 then nat total else 0);
          expected_tax = (net_taxable * 20) div 100
      in withheld - expected_tax)"

definition evaluate_status :: "account_input \<Rightarrow> account_status" where
  "evaluate_status a =
     (if account_count a > 1 then RejectedDuplicate
      else if \<not> has_my_number a then PendingMyNumber
      else if change_requested a \<and> has_ytd_activity a then RejectedChangeLocked
      else if withholding a = NoWithholding \<and> dividend_in_account a then
        ErrorDividendWithoutWithholding
      else if withholding a = Withholding \<and> dividend_in_account a \<and> dividend_method a \<noteq> Proportional then
        ErrorDividendMethodMismatch
      else if has_transfer_in a \<and> \<not> transfer_data_matched a then ErrorTransferMismatch
      else if (withholding a = NoWithholding \<and> tax_withheld a > 0) \<or>
              refund_amount a \<noteq> expected_refund (realized_gain a) (dividend_income a) (tax_withheld a) then
        ErrorTaxRefundInvalid
      else if \<not> report_matched a then ErrorAnnualReportMismatch
      else Active)"

definition business_invariants :: "account_input \<Rightarrow> bool" where
  "business_invariants a \<longleftrightarrow>
     account_count a = 1 \<and>
     has_my_number a \<and>
     \<not>(change_requested a \<and> has_ytd_activity a) \<and>
     (dividend_in_account a \<longrightarrow> withholding a = Withholding \<and> dividend_method a = Proportional) \<and>
     (has_transfer_in a \<longrightarrow> transfer_data_matched a) \<and>
     (withholding a = NoWithholding \<longrightarrow> tax_withheld a = 0) \<and>
     refund_amount a = expected_refund (realized_gain a) (dividend_income a) (tax_withheld a) \<and>
     refund_amount a \<le> tax_withheld a \<and>
     report_matched a"

lemma expected_refund_le_tax_withheld:
  "expected_refund g d w \<le> w"
  unfolding expected_refund_def by simp

theorem active_implies_invariants:
  assumes "account_count a \<ge> 1"
  assumes "evaluate_status a = Active"
  shows "business_invariants a"
  using assms
  unfolding evaluate_status_def business_invariants_def
  by (cases "withholding a"; auto simp: expected_refund_le_tax_withheld split: if_splits)

end

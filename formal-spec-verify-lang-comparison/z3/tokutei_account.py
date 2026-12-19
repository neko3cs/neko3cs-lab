# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "z3-solver",
# ]
# ///
"""
Z3 (SMTソルバ) による特定口座チェック業務の検証サンプル

検証内容:
1. 矛盾チェック: Active ステータスに到達可能な入力が存在すること (sat)
2. 抜け穴チェック: Active かつ業務不変条件に違反する入力が存在しないこと (unsat)
3. 死にルールチェック: 全9ステータスに到達可能であること (sat) と完全なテストデータ生成
4. バグ検知デモ: 配当受入方式チェックを忘れたバグ仕様で抜け穴の反例を自動発見
"""

from z3 import And, Bool, Const, Datatype, If, Int, Not, Or, Solver, sat, unsat

# 列挙型の定義
WithholdingType = Datatype("WithholdingType")
WithholdingType.declare("Withholding")
WithholdingType.declare("NoWithholding")
WithholdingType = WithholdingType.create()

DividendMethod = Datatype("DividendMethod")
DividendMethod.declare("Proportional")
DividendMethod.declare("BankTransfer")
DividendMethod.declare("Conventional")
DividendMethod = DividendMethod.create()

AccountStatus = Datatype("AccountStatus")
STATUS_NAMES = [
    "RejectedDuplicate",
    "PendingMyNumber",
    "RejectedChangeLocked",
    "ErrorDividendWithoutWithholding",
    "ErrorDividendMethodMismatch",
    "ErrorTransferMismatch",
    "ErrorTaxRefundInvalid",
    "ErrorAnnualReportMismatch",
    "Active",
]
for name in STATUS_NAMES:
    AccountStatus.declare(name)
AccountStatus = AccountStatus.create()


def make_vars():
    """ドメイン入力変数と基本ドメイン制約を生成"""
    v = {
        "account_count": Int("account_count"),
        "has_my_number": Bool("has_my_number"),
        "withholding": Const("withholding", WithholdingType),
        "dividend_in_account": Bool("dividend_in_account"),
        "dividend_method": Const("dividend_method", DividendMethod),
        "change_requested": Bool("change_requested"),
        "has_ytd_trade_or_dividend": Bool("has_ytd_trade_or_dividend"),
        "has_transfer_in": Bool("has_transfer_in"),
        "transfer_data_matched": Bool("transfer_data_matched"),
        "realized_gain": Int("realized_gain"),
        "dividend_income": Int("dividend_income"),
        "tax_withheld": Int("tax_withheld"),
        "refund_amount": Int("refund_amount"),
        "report_matched": Bool("report_matched"),
    }

    domain_constraints = And(
        v["account_count"] >= 1,
        v["dividend_income"] >= 0,
        v["tax_withheld"] >= 0,
        v["refund_amount"] >= 0,
    )
    return v, domain_constraints


def expected_refund(v):
    """損益通算・期待還付額 (税率20%整数切り捨て)"""
    total_income = v["realized_gain"] + v["dividend_income"]
    net_taxable = If(total_income > 0, total_income, 0)
    expected_tax = (net_taxable * 20) / 100
    diff = v["tax_withheld"] - expected_tax
    return If(diff > 0, diff, 0)


def evaluate_status(v, *, buggy_skip_dividend_method: bool = False):
    """優先度付きステータス判定ロジック (SPEC.md 準拠)"""
    exp_refund = expected_refund(v)
    tax_invalid = Or(
        And(v["withholding"] == WithholdingType.NoWithholding, v["tax_withheld"] > 0),
        v["refund_amount"] != exp_refund,
    )

    s = AccountStatus.Active
    s = If(Not(v["report_matched"]), AccountStatus.ErrorAnnualReportMismatch, s)
    s = If(tax_invalid, AccountStatus.ErrorTaxRefundInvalid, s)
    s = If(
        And(v["has_transfer_in"], Not(v["transfer_data_matched"])),
        AccountStatus.ErrorTransferMismatch,
        s,
    )
    if not buggy_skip_dividend_method:
        s = If(
            And(
                v["withholding"] == WithholdingType.Withholding,
                v["dividend_in_account"],
                v["dividend_method"] != DividendMethod.Proportional,
            ),
            AccountStatus.ErrorDividendMethodMismatch,
            s,
        )
    s = If(
        And(v["withholding"] == WithholdingType.NoWithholding, v["dividend_in_account"]),
        AccountStatus.ErrorDividendWithoutWithholding,
        s,
    )
    s = If(
        And(v["change_requested"], v["has_ytd_trade_or_dividend"]),
        AccountStatus.RejectedChangeLocked,
        s,
    )
    s = If(Not(v["has_my_number"]), AccountStatus.PendingMyNumber, s)
    s = If(v["account_count"] > 1, AccountStatus.RejectedDuplicate, s)
    return s


def business_invariants(v):
    """Active な口座が必ず満たすべき業務不変条件"""
    return And(
        v["account_count"] == 1,
        v["has_my_number"],
        Not(And(v["change_requested"], v["has_ytd_trade_or_dividend"])),
        Or(
            Not(v["dividend_in_account"]),
            And(
                v["withholding"] == WithholdingType.Withholding,
                v["dividend_method"] == DividendMethod.Proportional,
            ),
        ),
        Or(Not(v["has_transfer_in"]), v["transfer_data_matched"]),
        Or(v["withholding"] != WithholdingType.NoWithholding, v["tax_withheld"] == 0),
        v["refund_amount"] >= 0,
        v["refund_amount"] <= v["tax_withheld"],
        v["refund_amount"] == expected_refund(v),
        v["report_matched"],
    )


def main():
    v, domain = make_vars()
    status = evaluate_status(v)

    print("=== 1. 矛盾チェック (Active 到達可能性) ===")
    s = Solver()
    s.add(domain, status == AccountStatus.Active)
    assert s.check() == sat, "Active に到達できません (ルールが矛盾しています)"
    print("OK: sat (Active な具体例が存在)")

    print("\n=== 2. 抜け穴チェック (Active なのに不変条件違反が存在しないか) ===")
    s = Solver()
    s.add(domain, status == AccountStatus.Active, Not(business_invariants(v)))
    res = s.check()
    assert res == unsat, f"抜け穴を発見しました: {s.model()}"
    print("OK: unsat (抜け穴なしを完全証明)")

    print("\n=== 3. 死にルールチェック (全9ステータスの到達可能性 + テストデータ生成) ===")
    for name in STATUS_NAMES:
        target = getattr(AccountStatus, name)
        s = Solver()
        s.add(domain, status == target)
        res = s.check()
        assert res == sat, f"死にルール検出: {name} に到達不能"
        m = s.model()
        ev = lambda key: m.eval(v[key], model_completion=True)
        print(
            f"  [REACHABLE] {name:<32} | "
            f"cnt={ev('account_count')}, myNum={ev('has_my_number')}, "
            f"wh={ev('withholding')}, divIn={ev('dividend_in_account')}, "
            f"divM={ev('dividend_method')}, tax={ev('tax_withheld')}, refund={ev('refund_amount')}"
        )

    print("\n=== 4. バグ検知デモ (配当受入方式チェックを忘れた場合) ===")
    buggy_status = evaluate_status(v, buggy_skip_dividend_method=True)
    s = Solver()
    s.add(domain, buggy_status == AccountStatus.Active, Not(business_invariants(v)))
    res = s.check()
    assert res == sat
    m = s.model()
    print(
        "EXPECTED COUNTEREXAMPLE FOUND (sat): "
        f"withholding={m.eval(v['withholding'], model_completion=True)}, "
        f"dividend_in_account={m.eval(v['dividend_in_account'], model_completion=True)}, "
        f"dividend_method={m.eval(v['dividend_method'], model_completion=True)}"
    )


if __name__ == "__main__":
    main()

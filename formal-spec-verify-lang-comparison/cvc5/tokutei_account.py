# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "cvc5",
# ]
# ///
"""
cvc5 (SMTソルバ) による特定口座チェック業務の検証サンプル (Z3との比較用)

Z3と同じ共通仕様 (SPEC.md) を cvc5 の Python API で記述し、
矛盾チェック・抜け穴チェック・死にルールチェック (全9ステータス) を検証します。
"""

import cvc5
from cvc5 import Kind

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


def build_context():
    tm = cvc5.TermManager()
    slv = cvc5.Solver(tm)
    slv.setOption("produce-models", "true")
    slv.setLogic("ALL")

    int_sort = tm.getIntegerSort()
    bool_sort = tm.getBooleanSort()

    # 列挙型を整数定数で表現 (0/1, 0/1/2, 0..8)
    # WithholdingType: 0=Withholding, 1=NoWithholding
    # DividendMethod:  0=Proportional, 1=BankTransfer, 2=Conventional
    v = {
        "account_count": tm.mkConst(int_sort, "account_count"),
        "has_my_number": tm.mkConst(bool_sort, "has_my_number"),
        "withholding": tm.mkConst(int_sort, "withholding"),
        "dividend_in_account": tm.mkConst(bool_sort, "dividend_in_account"),
        "dividend_method": tm.mkConst(int_sort, "dividend_method"),
        "change_requested": tm.mkConst(bool_sort, "change_requested"),
        "has_ytd_trade_or_dividend": tm.mkConst(bool_sort, "has_ytd_trade_or_dividend"),
        "has_transfer_in": tm.mkConst(bool_sort, "has_transfer_in"),
        "transfer_data_matched": tm.mkConst(bool_sort, "transfer_data_matched"),
        "realized_gain": tm.mkConst(int_sort, "realized_gain"),
        "dividend_income": tm.mkConst(int_sort, "dividend_income"),
        "tax_withheld": tm.mkConst(int_sort, "tax_withheld"),
        "refund_amount": tm.mkConst(int_sort, "refund_amount"),
        "report_matched": tm.mkConst(bool_sort, "report_matched"),
    }

    zero = tm.mkInteger(0)
    one = tm.mkInteger(1)
    two = tm.mkInteger(2)

    domain = tm.mkTerm(
        Kind.AND,
        tm.mkTerm(Kind.GEQ, v["account_count"], one),
        tm.mkTerm(Kind.GEQ, v["withholding"], zero),
        tm.mkTerm(Kind.LEQ, v["withholding"], one),
        tm.mkTerm(Kind.GEQ, v["dividend_method"], zero),
        tm.mkTerm(Kind.LEQ, v["dividend_method"], two),
        tm.mkTerm(Kind.GEQ, v["dividend_income"], zero),
        tm.mkTerm(Kind.GEQ, v["tax_withheld"], zero),
        tm.mkTerm(Kind.GEQ, v["refund_amount"], zero),
    )

    # 期待還付額 = max(0, tax_withheld - floor(max(0, realized_gain + dividend_income) * 20 / 100))
    total_income = tm.mkTerm(Kind.ADD, v["realized_gain"], v["dividend_income"])
    net_taxable = tm.mkTerm(Kind.ITE, tm.mkTerm(Kind.GT, total_income, zero), total_income, zero)
    expected_tax = tm.mkTerm(
        Kind.INTS_DIVISION,
        tm.mkTerm(Kind.MULT, net_taxable, tm.mkInteger(20)),
        tm.mkInteger(100),
    )
    diff = tm.mkTerm(Kind.SUB, v["tax_withheld"], expected_tax)
    exp_refund = tm.mkTerm(Kind.ITE, tm.mkTerm(Kind.GT, diff, zero), diff, zero)

    st = {name: tm.mkInteger(i) for i, name in enumerate(STATUS_NAMES)}

    s = st["Active"]
    s = tm.mkTerm(Kind.ITE, tm.mkTerm(Kind.NOT, v["report_matched"]), st["ErrorAnnualReportMismatch"], s)
    s = tm.mkTerm(
        Kind.ITE,
        tm.mkTerm(
            Kind.OR,
            tm.mkTerm(Kind.AND, tm.mkTerm(Kind.EQUAL, v["withholding"], one), tm.mkTerm(Kind.GT, v["tax_withheld"], zero)),
            tm.mkTerm(Kind.DISTINCT, v["refund_amount"], exp_refund),
        ),
        st["ErrorTaxRefundInvalid"],
        s,
    )
    s = tm.mkTerm(
        Kind.ITE,
        tm.mkTerm(Kind.AND, v["has_transfer_in"], tm.mkTerm(Kind.NOT, v["transfer_data_matched"])),
        st["ErrorTransferMismatch"],
        s,
    )
    s = tm.mkTerm(
        Kind.ITE,
        tm.mkTerm(
            Kind.AND,
            tm.mkTerm(Kind.EQUAL, v["withholding"], zero),
            v["dividend_in_account"],
            tm.mkTerm(Kind.DISTINCT, v["dividend_method"], zero),
        ),
        st["ErrorDividendMethodMismatch"],
        s,
    )
    s = tm.mkTerm(
        Kind.ITE,
        tm.mkTerm(Kind.AND, tm.mkTerm(Kind.EQUAL, v["withholding"], one), v["dividend_in_account"]),
        st["ErrorDividendWithoutWithholding"],
        s,
    )
    s = tm.mkTerm(
        Kind.ITE,
        tm.mkTerm(Kind.AND, v["change_requested"], v["has_ytd_trade_or_dividend"]),
        st["RejectedChangeLocked"],
        s,
    )
    s = tm.mkTerm(Kind.ITE, tm.mkTerm(Kind.NOT, v["has_my_number"]), st["PendingMyNumber"], s)
    s = tm.mkTerm(Kind.ITE, tm.mkTerm(Kind.GT, v["account_count"], one), st["RejectedDuplicate"], s)

    invariants = tm.mkTerm(
        Kind.AND,
        tm.mkTerm(Kind.EQUAL, v["account_count"], one),
        v["has_my_number"],
        tm.mkTerm(Kind.NOT, tm.mkTerm(Kind.AND, v["change_requested"], v["has_ytd_trade_or_dividend"])),
        tm.mkTerm(
            Kind.OR,
            tm.mkTerm(Kind.NOT, v["dividend_in_account"]),
            tm.mkTerm(
                Kind.AND,
                tm.mkTerm(Kind.EQUAL, v["withholding"], zero),
                tm.mkTerm(Kind.EQUAL, v["dividend_method"], zero),
            ),
        ),
        tm.mkTerm(Kind.OR, tm.mkTerm(Kind.NOT, v["has_transfer_in"]), v["transfer_data_matched"]),
        tm.mkTerm(
            Kind.OR,
            tm.mkTerm(Kind.DISTINCT, v["withholding"], one),
            tm.mkTerm(Kind.EQUAL, v["tax_withheld"], zero),
        ),
        tm.mkTerm(Kind.GEQ, v["refund_amount"], zero),
        tm.mkTerm(Kind.LEQ, v["refund_amount"], v["tax_withheld"]),
        tm.mkTerm(Kind.EQUAL, v["refund_amount"], exp_refund),
        v["report_matched"],
    )

    return tm, slv, v, domain, s, st, invariants


def main():
    tm, slv, v, domain, status, st, invariants = build_context()

    print("=== 1. 矛盾チェック (Active 到達可能性) ===")
    slv.push()
    slv.assertFormula(domain)
    slv.assertFormula(tm.mkTerm(Kind.EQUAL, status, st["Active"]))
    assert slv.checkSat().isSat()
    print("OK: sat")
    slv.pop()

    print("\n=== 2. 抜け穴チェック (Active かつ不変条件違反が存在しないか) ===")
    slv.push()
    slv.assertFormula(domain)
    slv.assertFormula(tm.mkTerm(Kind.EQUAL, status, st["Active"]))
    slv.assertFormula(tm.mkTerm(Kind.NOT, invariants))
    assert slv.checkSat().isUnsat()
    print("OK: unsat (抜け穴なしを証明)")
    slv.pop()

    print("\n=== 3. 死にルールチェック (全9ステータスの到達可能性) ===")
    for name in STATUS_NAMES:
        slv.push()
        slv.assertFormula(domain)
        slv.assertFormula(tm.mkTerm(Kind.EQUAL, status, st[name]))
        assert slv.checkSat().isSat(), f"死にルール検出: {name}"
        print(
            f"  [REACHABLE] {name:<32} | "
            f"cnt={slv.getValue(v['account_count'])}, "
            f"myNum={slv.getValue(v['has_my_number'])}, "
            f"refund={slv.getValue(v['refund_amount'])}"
        )
        slv.pop()


if __name__ == "__main__":
    main()

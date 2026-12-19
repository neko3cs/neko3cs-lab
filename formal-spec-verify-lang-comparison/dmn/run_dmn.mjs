// DMN 1.3 決定表 (tokutei_account.dmn) のローカル評価・テストスクリプト
// 実行方法: node run_dmn.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const xml = readFileSync(new URL("./tokutei_account.dmn", import.meta.url), "utf8");

function parseDecisionTable(dmnXml) {
  const inputs = [...dmnXml.matchAll(/<inputExpression[^>]*>\s*<text>([^<]+)<\/text>/g)].map(
    (m) => m[1].trim()
  );
  const rules = [...dmnXml.matchAll(/<rule id="([^"]+)">([\s\S]*?)<\/rule>/g)].map((m) => {
    const id = m[1];
    const body = m[2];
    const entries = [...body.matchAll(/<inputEntry>\s*<text>([\s\S]*?)<\/text>\s*<\/inputEntry>/g)].map(
      (e) => e[1].replace(/&gt;/g, ">").replace(/&lt;/g, "<").trim()
    );
    const outMatch = body.match(/<outputEntry>\s*<text>"([^"]+)"<\/text>\s*<\/outputEntry>/);
    return { id, entries, output: outMatch[1] };
  });
  return { inputs, rules };
}

function matchFeel(expr, val) {
  if (!expr) return true;
  if (expr === "true") return val === true;
  if (expr === "false") return val === false;
  if (expr.startsWith("> ")) return val > Number(expr.slice(2));
  const notStr = expr.match(/^not\("([^"]+)"\)$/);
  if (notStr) return val !== notStr[1];
  const eqStr = expr.match(/^"([^"]+)"$/);
  if (eqStr) return val === eqStr[1];
  throw new Error(`Unsupported FEEL expression: ${expr}`);
}

function evaluateDmn(table, ctx) {
  for (const rule of table.rules) {
    const ok = table.inputs.every((name, idx) => matchFeel(rule.entries[idx], ctx[name]));
    if (ok) return rule.output;
  }
  throw new Error("No matching DMN rule");
}

const table = parseDecisionTable(xml);
const base = {
  accountCount: 1,
  hasMyNumber: true,
  changeRequested: false,
  hasYtdTradeOrDividend: false,
  withholding: "Withholding",
  dividendInAccount: true,
  dividendMethod: "Proportional",
  hasTransferIn: false,
  transferDataMatched: true,
  refundValid: true,
  reportMatched: true,
};

const testCases = [
  ["正常", base, "Active"],
  ["重複開設", { ...base, accountCount: 2 }, "RejectedDuplicate"],
  ["マイナンバー未告知", { ...base, hasMyNumber: false }, "PendingMyNumber"],
  ["年初取引後の区分変更", { ...base, changeRequested: true, hasYtdTradeOrDividend: true }, "RejectedChangeLocked"],
  ["源泉徴収なし+配当受入", { ...base, withholding: "NoWithholding", dividendInAccount: true }, "ErrorDividendWithoutWithholding"],
  ["配当受取方式不一致", { ...base, dividendMethod: "BankTransfer" }, "ErrorDividendMethodMismatch"],
  ["移管データ不一致", { ...base, hasTransferIn: true, transferDataMatched: false }, "ErrorTransferMismatch"],
  ["還付税額不整合", { ...base, refundValid: false }, "ErrorTaxRefundInvalid"],
  ["年間報告書突合不一致", { ...base, reportMatched: false }, "ErrorAnnualReportMismatch"],
];

for (const [label, input, expected] of testCases) {
  const actual = evaluateDmn(table, input);
  assert.equal(actual, expected, `${label}: expected ${expected}, got ${actual}`);
  console.log(`  [PASS] ${label}: ${actual}`);
}
console.log(`\nOK: DMN 決定表の全 ${testCases.length} ケースが通過しました。`);

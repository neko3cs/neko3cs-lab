import BankTransfer

open BankTransfer

def main : IO Unit := do
  IO.println s!"Initial ledger: {repr initialLedger} (total = {initialLedger.total})"
  match transfer initialLedger .alice .bob 30 with
  | none => IO.println "Transfer 1 failed"
  | some s1 =>
    IO.println s!"After Alice -> Bob (30): {repr s1} (total = {s1.total})"
    match transfer s1 .bob .charlie 50 with
    | none => IO.println "Transfer 2 failed"
    | some s2 =>
      IO.println s!"After Bob -> Charlie (50): {repr s2} (total = {s2.total})"
      match transfer s2 .alice .charlie 999 with
      | none => IO.println "Transfer 3 (overdraft 999) rejected as expected!"
      | some _ => IO.println "Unexpected success!"

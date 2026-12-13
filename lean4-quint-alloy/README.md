# Lean 4 / Quint / Alloy 仕様検証サンプル比較

同じドメイン（**銀行口座間の送金: Bank Transfer**）を **Lean 4**・**Quint**・**Alloy 6** の 3 つのフォーマル仕様 DSL で記述し、アプローチや検証手法の違いを比較するためのサンプル集です。

## ディレクトリ構成

- [`lean4/`](./lean4/) — **Lean 4**（依存型・定理証明支援系）
  - [`BankTransfer.lean`](./lean4/BankTransfer.lean): 送金仕様の定義と、到達可能状態すべてに対する数学的証明
- [`quint/`](./quint/) — **Quint**（TLA+ ベースのモダン仕様記述言語）
  - [`bank_transfer.qnt`](./quint/bank_transfer.qnt): 状態遷移仕様、不変条件、シナリオテスト、バグ入り遷移による反例探索
- [`alloy/`](./alloy/) — **Alloy 6**（関係論理 + 時相論理・有界モデル検査）
  - [`bank_transfer.als`](./alloy/bank_transfer.als): 関係モデル・時相論理による状態遷移、アサーション検査、バグ入り遷移の反例自動発見

## 共通の題材: 銀行口座間の送金（Bank Transfer）

3 つの口座（Alice / Bob / Charlie）間で送金を行うシステムを考えます。

- **送金操作 `transfer(from, to, amount)` の前提条件（ガード）**
  1. `from ≠ to`（自分自身への送金は不可）
  2. `amount > 0`（送金額は正）
  3. `balance(from) ≥ amount`（残高不足でないこと）
- **検証したい不変条件（Invariants）**
  1. **残高非負（No Overdraft）**: すべての口座の残高は常に 0 以上
  2. **総額保存（Conservation of Money）**: 何度送金を行っても、全口座の残高合計は初期状態から変化しない

また、Quint と Alloy のサンプルには**「残高不足チェックを忘れたバグ版（`buggyTransfer`）」**も含めており、ツールが自動的に反例（Counterexample）を発見する挙動も試せます。

## 3 つの DSL の比較

| 観点 | Lean 4 | Quint | Alloy 6 |
| --- | --- | --- | --- |
| **パラダイム** | 定理証明（依存型理論） | 状態遷移仕様（TLA+ 系） | 関係論理 + 時相論理（SAT/SMT ベース） |
| **検証方式** | 数学的証明（帰納法・タクティク） | ランダムシミュレーション / シンボリックモデル検査（Apalache） | 有界モデル検査（Bounded Model Checking） |
| **保証の範囲** | **無界（無限のステップ・任意の金額）** で完全証明 | シミュレーションは有限試行、Apalache は有界（帰納的不変条件も可能） | 指定スコープ内（例: 3 口座、5-bit Int、6 ステップ）を網羅探索 |
| **反例の発見** | 証明が通らないことで気づく（反例自動生成は基本なし） | シミュレータ / モデル検査器が反例トレースを出力 | SAT ソルバが具体的な反例トレースを自動生成（GUI で可視化可能） |
| **得意な領域** | アルゴリズム・プロトコルの厳密な正当性証明、実行可能コードとの統合 | 分散システム・ステートマシン・スマートコントラクトの設計検証 | データモデル・アクセス制御・状態遷移の設計漏れ・エッジケース発見 |
| **学習コスト / 書き心地** | 証明記述（タクティク）の習得が必要だが、`omega` 等の自動化も強力 | TypeScript / Rust に近い構文で読み書きしやすい | 集合・関係演算が簡潔だが、有限ビット幅 `Int` のオーバーフロー等に注意が必要 |

---

## 各ツールの実行方法

### 1. Lean 4

[elan](https://github.com/leanprover/elan)（Lean のバージョンマネージャ）をインストールした状態で実行します。

```bash
cd lean4

# 定理の検証 + C コード生成 (.lake/build/ir/*.c) + ビルド
lake build

# エントリーポイント (Main.lean) の実行
lake env lean --run Main.lean
```

`lake build` がエラーなく完了すれば、すべての定理（`transfer_preserves_nonNeg`、`transfer_preserves_total`、`reachable_preserves_invariants`、`system_safe`）が数学的に証明されたことになります。

#### C 言語へのトランスパイル方法

Lean 4 は内部で C コードを生成してネイティブバイナリをビルドする仕組みになっており、以下のいずれかの方法で C ソースファイルを取得できます。

1. **`lake build` を使う方法（プロジェクト単位）**
   ```bash
   cd lean4

   # 全体をビルド（.lake/build/ir/BankTransfer.c や Main.c が生成される）
   lake build

   # 特定モジュールの C コード生成までを実行する（:c ファセット）
   lake build BankTransfer:c
   ```
2. **`lean -c` を使う方法（ファイルを直接トランスパイル）**
   ```bash
   cd lean4

   # プロジェクト内の依存解決付きで C コードを直接出力
   lake env lean -c generated/BankTransfer.c BankTransfer.lean
   lake env lean -c generated/Main.c Main.lean
   ```
   ※ 依存関係のない単一ファイルであれば `lean -c out.c BankTransfer.lean` だけでも出力できます。

生成結果の例は [`lean4/generated/BankTransfer.c`](./lean4/generated/BankTransfer.c) / [`lean4/generated/Main.c`](./lean4/generated/Main.c) に置いています。`theorem` や `Prop` といった証明コードはコンパイル時に完全に消去され、実行ロジック（`l_BankTransfer_transfer` など）のみが Lean ランタイム（`<lean/lean.h>`）を使う C コードとして出力されます。

### 2. Quint

Node.js 環境で `@informalsystems/quint` を使用します。

```bash
cd quint

# 型チェック
npx -y @informalsystems/quint typecheck bank_transfer.qnt

# シナリオテストの実行
npx -y @informalsystems/quint test bank_transfer.qnt

# 正しい仕様のシミュレーション検証（不変条件が破られないことを確認）
npx -y @informalsystems/quint run bank_transfer.qnt --invariant=allInvariants

# バグ入り仕様のシミュレーション検証（残高が負になる反例トレースを発見）
npx -y @informalsystems/quint run bank_transfer.qnt --step=buggyStep --invariant=allInvariants
```

### 3. Alloy 6

[Alloy 6](https://github.com/AlloyTools/org.alloytools.alloy/releases)（`org.alloytools.alloy.dist.jar`、Java 17+ が必要）を使用します。

- **GUI で実行する場合**
  1. `org.alloytools.alloy.dist.jar` を起動して `alloy/bank_transfer.als` を開く
  2. メニューの `Execute` から以下を実行する
     - `Check NonNegativeBalances` → 反例なし（No counterexample found）
     - `Check TotalSupplyPreserved` → 反例なし（No counterexample found）
     - `Check BuggyNonNegativeBalances` → **反例発見（Counterexample found）**。`Show` で残高が負になる遷移を図示できる
     - `Run ShowExample` → 正常な送金トレースの具体例を表示

- **CLI で実行する場合**
  ```bash
  java -jar org.alloytools.alloy.dist.jar exec -f alloy/bank_transfer.als
  ```

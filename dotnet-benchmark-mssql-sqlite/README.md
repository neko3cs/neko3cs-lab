# SQL Server vs SQLite Performance Benchmark (C# / BenchmarkDotNet)

**BenchmarkDotNet** を用いて、C# (.NET 10) クライアントから **SQL Server (Docker for Linux)** と **SQLite (WAL モード)** の性能を比較するベンチマークプロジェクトです。

## デフォルト条件

- **総データ件数**: 6,000,000 件（書き込み・全件範囲読み取り）
- **同時接続数**: 40 接続（ワーカー 40 並列、一斉スタート）
- **BenchmarkDotNet 設定** (`BenchmarkConfig.cs`):
  - `RunStrategy.Monitoring` / `InProcessEmitToolchain` / `CoreRuntime.Core10_0`
  - `MemoryDiagnoser`
  - GitHub Markdown / HTML / CSV レポート出力 (`BenchmarkDotNet.Artifacts/results/`)
  - `Min` / `Max` / `Mean` / `Median` / `StdDev` / `Rank` カラム出力

## ベンチマーククラス

1. **`WriteBenchmarks`**（各イテレーション前にテーブル初期化）
   - `SQL Server (SqlBulkCopy) - 40 Concurrent Write`
   - `SQL Server (Batched INSERT) - 40 Concurrent Write`
   - `SQLite (WAL) - 40 Concurrent Write`
2. **`ReadAndMixedBenchmarks`**（`[GlobalSetup]` で両 DB にデータ投入後に計測）
   - `SQL Server - 40 Concurrent RangeRead` / `SQLite (WAL) - 40 Concurrent RangeRead`
   - `SQL Server - 40 Concurrent PointLookup` / `SQLite (WAL) - 40 Concurrent PointLookup`
   - `SQL Server - 40 Concurrent Mixed R/W (80R/20W)` / `SQLite (WAL) - 40 Concurrent Mixed R/W (80R/20W)`

## 実行手順

### 1. SQL Server (Docker for Linux) を起動

```bash
docker compose up -d --wait
```

### 2. ベンチマークを実行

デフォルト条件（600 万件・40 同時接続）で全ベンチマークを実行：

```bash
dotnet run --project SqlBenchmark -c Release
```

BenchmarkDotNet の `--filter` で特定クラス・メソッドだけ実行：

```bash
# 書き込みのみ
dotnet run --project SqlBenchmark -c Release -- --filter '*WriteBenchmarks*'

# 読み取り・混在のみ
dotnet run --project SqlBenchmark -c Release -- --filter '*ReadAndMixedBenchmarks*'
```

小規模データで動作確認する場合（環境変数で件数・イテレーション数を上書き）：

```bash
BENCH_ROWS=40000 BENCH_CONCURRENCY=40 BENCH_POINT_READS=4000 BENCH_MIXED_OPS=200 BENCH_WARMUP=1 BENCH_ITERATIONS=2 \
  dotnet run --project SqlBenchmark -c Release
```

### 3. 後片付け

```bash
docker compose down -v
```

## 環境変数オプション

BenchmarkDotNet の CLI 引数（`--filter`, `--list`, `--exporters` 等）と干渉しないよう、ベンチマーク条件は環境変数で変更できます。

| 環境変数 | デフォルト | 説明 |
|---|---|---|
| `BENCH_ROWS` | `6000000` | 書き込み・範囲読み取りの総件数 |
| `BENCH_CONCURRENCY` | `40` | 同時接続数 |
| `BENCH_WRITE_BATCH` | `1000` | 1 トランザクション/バッチあたりの書き込み件数 |
| `BENCH_READ_BATCH` | `1000` | 1 クエリあたりの範囲読み取り件数 |
| `BENCH_POINT_READS` | `200000` | ランダム PK 検索の総回数 |
| `BENCH_MIXED_OPS` | `2000` | 混在ワークロードでのワーカーあたり操作回数 |
| `BENCH_MIXED_WRITER_RATIO` | `20` | 混在ワークロードでの書き込みワーカー比率 (%) |
| `BENCH_WARMUP` | `1` | BenchmarkDotNet ウォームアップ回数 |
| `BENCH_ITERATIONS` | `3` | BenchmarkDotNet 計測イテレーション回数 |
| `MSSQL_HOST` | `localhost` | SQL Server ホスト |
| `MSSQL_PORT` | `1433` | SQL Server ポート |
| `MSSQL_SA_PASSWORD` | `BenchmarkPass!2026` | SQL Server SA パスワード |
| `MSSQL_DB` | `BenchmarkDb` | SQL Server データベース名 |
| `SQLITE_PATH` | `./benchmark.db` | SQLite の DB ファイル出力先 |
| `BENCH_KEEP_DATA` | `false` | `true` で終了後に SQLite DB ファイルを残す |

## 設計上のポイント

- **SQLite**: 40 同時接続でも実運用に近い挙動にするため、`WAL` モード・`synchronous = NORMAL`・`busy_timeout = 60000` を設定し、`SQLITE_BUSY` / `SQLITE_LOCKED` 発生時はリトライします。
- **SQL Server**: 読み取りが書き込みをブロックしないよう `READ_COMMITTED_SNAPSHOT ON` を有効化し、SQLite の WAL モードと公平な並行性条件で比較します。

# SQL Server vs SQLite Performance Benchmark (C# / BenchmarkDotNet)

**BenchmarkDotNet** を用いて、C# (.NET 10) クライアントから **SQL Server (Docker for Linux)** と **SQLite (WAL モード)** の性能を比較するベンチマークプロジェクトです。

## デフォルト条件

- **総データ件数**: 6,000,000 件（書き込み・全件範囲読み取り）
- **同時接続数**: 40 接続（ワーカー 40 並列、一斉スタート）
- **BenchmarkDotNet 設定** (`BenchmarkConfig.cs`):
  - Out-of-process toolchain / `RunStrategy.Monitoring` / `CoreRuntime.Core10_0` / Server GC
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

---

## 本番検証結果（6,000,000 件・40 同時接続）

### 計測環境

- **OS**: Linux Ubuntu 24.04.5 LTS
- **CPU**: Intel Xeon CPU 2.30GHz（4 vCPU / 4 physical cores）
- **Memory**: 15 GiB RAM
- **Runtime**: .NET SDK 10.0.115 / .NET 10.0.15（X64 RyuJIT x86-64-v3, Concurrent Server GC）
- **BenchmarkDotNet**: v0.15.8（`RunStrategy.Monitoring`, `InvocationCount=1`, `UnrollFactor=1`）
- **SQL Server**: `mcr.microsoft.com/mssql/server:2022-latest`（Docker 29.10.0, `READ_COMMITTED_SNAPSHOT ON`）
- **SQLite**: `Microsoft.Data.Sqlite` 10.0.0（`WAL`, `synchronous=NORMAL`, `busy_timeout=120000`）

### 1. WriteBenchmarks（6,000,000 件書き込み・40 同時接続・1,000 件/バッチ）

※ `Warmup=0` にて各方式を個別実行（`SqlBulkCopy` は `N=2`、他は `N=1`）。

| Method | Mean | Throughput (approx.) | StdDev | Min | Max | Allocated |
|---|---:|---:|---:|---:|---:|---:|
| SQLite (WAL) - 40 Concurrent Write | 1.404 m (84.23 s) | ~71,231 rows/s | - | 1.404 m | 1.404 m | 5.15 GB |
| SQL Server (SqlBulkCopy) - 40 Concurrent Write | 1.858 m (111.48 s) | ~53,820 rows/s | 0.022 m | 1.842 m | 1.874 m | 3.23 GB |
| SQL Server (Batched INSERT) - 40 Concurrent Write | 5.917 m (355.02 s) | ~16,900 rows/s | - | 5.917 m | 5.917 m | - |

### 2. ReadAndMixedBenchmarks（6,000,000 件データ上・40 同時接続）

※ 両 DB に 6,000,000 件投入済みの状態で `Warmup=1`, `Iteration=3` にて計測。
- **RangeRead**: 40 並列 × 1,000 件/クエリで全 **6,000,000 件** 読破
- **PointLookup**: 40 並列でランダム PK 検索 **200,000 回**
- **Mixed R/W**: 32 Reader / 8 Writer の計 **80,000 ops**（1 ワーカーあたり 2,000 ops）

| Method | Mean | Throughput (approx.) | StdDev | Median | Min | Max | Rank | Allocated |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| SQLite (WAL) - 40 Concurrent PointLookup | 693.1 ms | ~288,559 ops/s | 40.04 ms | 708.5 ms | 647.6 ms | 723.1 ms | 1 | 133.28 MB |
| SQLite (WAL) - 40 Concurrent RangeRead | 3,629.1 ms | ~1,653,300 rows/s | 190.12 ms | 3,527.2 ms | 3,511.7 ms | 3,848.5 ms | 2 | 965.86 MB |
| SQLite (WAL) - 40 Concurrent Mixed R/W (80R/20W) | 4,986.5 ms | ~16,043 ops/s | 2,236.85 ms | 6,212.9 ms | 2,404.7 ms | 6,342.0 ms | 3 | 47.03 MB |
| SQL Server - 40 Concurrent RangeRead | 5,798.3 ms | ~1,034,786 rows/s | 716.76 ms | 5,410.9 ms | 5,358.6 ms | 6,625.4 ms | 3 | 1,755.07 MB |
| SQL Server - 40 Concurrent Mixed R/W (80R/20W) | 25,936.7 ms | ~3,084 ops/s | 576.10 ms | 26,022.4 ms | 25,322.6 ms | 26,465.2 ms | 4 | 114.83 MB |
| SQL Server - 40 Concurrent PointLookup | 29,241.0 ms | ~6,840 ops/s | 2,100.02 ms | 28,845.9 ms | 27,366.7 ms | 31,510.6 ms | 4 | 2,174.35 MB |

### 考察

1. **インプロセス実行 vs クライアント/サーバー（TCP/TDS 往復）の差**
   - `PointLookup`（20 万回の単一行検索）ではネットワーク往復のない SQLite が約 **42 倍** 高速（0.69 秒 vs 29.24 秒）でした。
   - 一方、`RangeRead`（1,000 件ずつまとめて 600 万件読破）ではクエリ往復回数が 6,000 回に減るため差が大きく縮まり、SQLite 3.63 秒に対し SQL Server 5.80 秒（約 **1.6 倍**）となりました。
2. **600 万件・40 同時書き込みの特性**
   - 1,000 件/トランザクションのバッチ書き込みでは、SQLite (WAL) が 84.23 秒、SQL Server (`SqlBulkCopy`) が 111.48 秒と拮抗しました。
   - SQL Server で通常のマルチバリュー `INSERT` を使う場合（355.02 秒）と比べ、`SqlBulkCopy` は約 **3.2 倍** 高速でした。
3. **読み書き混在時の安定性**
   - `Mixed R/W` ではスループット自体はインプロセスの SQLite が優位（4.99 秒 vs 25.94 秒）でしたが、SQLite は単一ライター制約によりイテレーション間のばらつき（`StdDev = 2,236.85 ms`, Min 2.40 秒〜Max 6.34 秒）が大きくなりました。
   - SQL Server は `StdDev = 576.10 ms`（約 2.2%）と非常に安定したレイテンシを維持しており、複数プロセス・複数ホストからの同時書き込みや高い書き込み並行性が求められる構成では SQL Server が有利です。

### MSIX 配布を想定した SQLite 採用判断

MSIX パッケージで簡単に導入したいデスクトップ／ローカル完結型アプリでは、**単一マシン内で完結する構成であれば SQLite の採用は非常に有力**です。

- **SQLite を採用するメリット**
  - **性能面で見劣りしない**: 600 万件・40 同時接続の計測でも、単一ノード内では Write / RangeRead / PointLookup / Mixed R/W の全シナリオで SQLite (WAL) が SQL Server を上回った。
  - **MSIX との相性が抜群**: Docker や SQL Server Express / LocalDB などの外部サービス・別インストーラが不要で、DLL 同梱だけで 1 クリック導入できる。ポート競合や常駐メモリ（SQL Server は最低 2GB 程度）も発生せず、`VACUUM INTO` や Online Backup API で単一ファイルバックアップも容易。
- **採用前に確認すべき前提条件**
  - **複数 PC からのネットワーク共有（SMB 等）は非推奨**: 40 同時接続が「同一マシン内のスレッド／プロセス」であれば問題ないが、別々の PC から共有フォルダ上の `.db` ファイルへ同時アクセスする構成はファイルロック破損や極端な遅延を招くため、その場合は SQL Server 等のクライアント/サーバー型 DB を選ぶべき。
  - **高頻度な同時書き込みのばらつき**: WAL モードでも書き込みは単一ライターに直列化されるため、40 接続すべてが常時高頻度で書き込むワークロードではテールレイテンシが伸びやすい。
- **MSIX × SQLite で安定稼働させる設計ポイント**
  - **DB 配置先**: MSIX のインストールディレクトリは読み取り専用のため、`ApplicationData.Current.LocalFolder`（または `%LOCALAPPDATA%`）配下に配置する。
  - **推奨 PRAGMA / トランザクション**: `PRAGMA journal_mode = WAL;`、`PRAGMA synchronous = NORMAL;`（1 件の欠損も許さない業務データの場合は `FULL`＋バッチコミット）、`PRAGMA busy_timeout = 30000;` 以上を設定し、書き込み時は `BeginTransaction(deferred: false)`（`BEGIN IMMEDIATE`）を使う。
  - **書き込みの直列化（Single Writer パターン）**: アプリ内で `SemaphoreSlim(1, 1)` や `System.Threading.Channels.Channel<T>` + `BackgroundService` 等の書き込み専用ワーカーを 1 本挟んでバッチコミットすると、`SQLITE_BUSY` やレイテンシのばらつきをほぼ解消できる。
  - **WAL のチェックポイント**: 大量書き込み後の `-wal` ファイル肥大化を防ぐため、アイドル時や終了時に `PRAGMA wal_checkpoint(TRUNCATE);` を実行する。
  - **稼働中のオンラインバックアップ**: WAL 稼働中の単純ファイルコピーは不整合の原因になるため、バックアップは必ず `VACUUM INTO 'backup.db'` または `SqliteConnection.BackupDatabase()` を使用する。
- **想定構成（単一 PC 上の ASP.NET Core を窓口とする LAN 公開構成）での評価**
  - 業務用ノート PC 上で MSIX 配布の ASP.NET Core アプリを複数 PC からのアクセス窓口とし、SQLite へは同一 PC 内の単一 ASP.NET Core プロセスのみからアクセスする構成は、SQLite の弱点（SMB 越しのロック競合）を完全に回避しつつ導入・省メモリの利点を最大化できる最適解となる。
  - LAN 内の他 PC から Kestrel への着信を許可するため、`Package.appxmanifest` の権限（`privateNetworkClientServer` / `runFullTrust`）、Windows ファイアウォールの受信規則、およびサーバー役 PC のスリープ設定をあわせて設計する。

---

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

# SQL Server 側だけ 600 万件シードするヘルパー
dotnet run --project SqlBenchmark -c Release -- --seed-mssql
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
| `BENCH_SKIP_SEED` | `false` | `true` で `ReadAndMixedBenchmarks` の事前データ投入をスキップ |
| `MSSQL_HOST` | `localhost` | SQL Server ホスト |
| `MSSQL_PORT` | `1433` | SQL Server ポート |
| `MSSQL_SA_PASSWORD` | `BenchmarkPass!2026` | SQL Server SA パスワード |
| `MSSQL_DB` | `BenchmarkDb` | SQL Server データベース名 |
| `SQLITE_PATH` | `./benchmark.db` | SQLite の DB ファイル出力先 |
| `BENCH_KEEP_DATA` | `false` | `true` で終了後に SQLite DB ファイルを残す |

## 設計上のポイント

- **SQLite**: 40 同時接続でも実運用に近い挙動にするため、`WAL` モード・`synchronous = NORMAL`・`busy_timeout = 120000`・`BeginTransaction(deferred: false)` を設定し、`SQLITE_BUSY` / `SQLITE_LOCKED` 発生時はリトライします。
- **SQL Server**: 読み取りが書き込みをブロックしないよう `READ_COMMITTED_SNAPSHOT ON` を有効化し、SQLite の WAL モードと公平な並行性条件で比較します。`SqlBulkCopy` もトランザクションでラップしリトライ安全性を確保しています。

# SQL Server vs SQLite Performance Benchmark (C#)

C# (.NET 10) クライアントから **SQL Server (Docker for Linux)** と **SQLite (WAL モード)** の性能を比較するベンチマークプロジェクトです。

## デフォルト条件

- **総データ件数**: 6,000,000 件（書き込み・全件範囲読み取り）
- **同時接続数**: 40 接続（ワーカー 40 並列、一斉スタート）
- **シナリオ**:
  1. **Write (6,000,000 rows)**: 40 同時接続で 1,000 件/バッチの並列書き込み
  2. **RangeRead (6,000,000 rows)**: 40 同時接続で 1,000 件/クエリの並列範囲読み取り（全 600 万件読破）
  3. **PointLookup (200,000 ops)**: 40 同時接続でランダム PK 検索（`--point-reads` で変更可能）
  4. **Mixed R/W (32R / 8W)**: 40 同時接続で読み取り 80% / 更新 20% の同時混在ワークロード

## 実行手順

### 1. SQL Server (Docker for Linux) を起動

```bash
docker compose up -d --wait
```

### 2. ベンチマークを実行

デフォルト条件（600万件・40同時接続）で両方を比較：

```bash
dotnet run --project SqlBenchmark -c Release
```

まずは小規模データで動作確認する場合（例：40,000件・40同時接続）：

```bash
dotnet run --project SqlBenchmark -c Release -- --rows 40000 --concurrency 40 --point-reads 10000 --mixed-ops 500
```

SQL Server の書き込み方式を `SqlBulkCopy` ではなくマルチバリュー `INSERT` にして比較する場合：

```bash
dotnet run --project SqlBenchmark -c Release -- --mssql-write-mode batched-insert
```

### 3. 後片付け

```bash
docker compose down -v
```

## 主なコマンドラインオプション

| オプション | デフォルト | 説明 |
|---|---|---|
| `--target` | `all` | `all` / `sqlserver` / `sqlite` |
| `--rows` | `6000000` | 書き込みおよび範囲読み取りの総件数 |
| `--concurrency` | `40` | 同時接続数 |
| `--write-batch` | `1000` | 1トランザクション/バッチあたりの書き込み件数 |
| `--read-batch` | `1000` | 1クエリあたりの範囲読み取り件数 |
| `--point-reads` | `200000` | ランダム PK 検索の総回数 |
| `--mixed-ops` | `2000` | 混在ワークロードでのワーカーあたり操作回数 |
| `--mixed-writer-ratio` | `20` | 混在ワークロードでの書き込みワーカー比率 (%) |
| `--mssql-write-mode` | `bulkcopy` | `bulkcopy` (`SqlBulkCopy`) または `batched-insert` |
| `--sqlite-path` | `./benchmark.db` | SQLite の DB ファイル出力先 |
| `--keep-data` | `false` | 実行後に SQLite DB ファイルを削除せず残す |

## 設計上のポイント

- **SQLite**: 40 同時接続でも実運用に近い挙動にするため、`WAL` モード・`synchronous = NORMAL`・`busy_timeout = 60000` を設定し、`SQLITE_BUSY` / `SQLITE_LOCKED` 発生時はリトライしつつリトライ回数を計測します。
- **SQL Server**: 読み取りが書き込みをブロックしないよう `READ_COMMITTED_SNAPSHOT ON` を有効化し、SQLite の WAL モードと公平な並行性条件で比較します。

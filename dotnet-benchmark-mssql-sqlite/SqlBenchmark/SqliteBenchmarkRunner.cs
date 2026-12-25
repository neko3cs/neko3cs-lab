using System.Diagnostics;
using Microsoft.Data.Sqlite;

namespace SqlBenchmark;

public sealed class SqliteBenchmarkRunner : IDbBenchmarkRunner
{
    private readonly BenchmarkSettings _config;
    private readonly string _connectionString;

    public SqliteBenchmarkRunner(BenchmarkSettings config)
    {
        _config = config;
        _connectionString = config.GetSqliteConnectionString();
    }

    public string EngineName => "SQLite(WAL)";

    public async Task InitializeAsync(CancellationToken ct = default)
    {
        SqliteConnection.ClearAllPools();
        DeleteSqliteFiles();

        string? dir = Path.GetDirectoryName(_config.SqlitePath);
        if (!string.IsNullOrEmpty(dir))
        {
            Directory.CreateDirectory(dir);
        }

        await using var conn = new SqliteConnection(_connectionString);
        await conn.OpenAsync(ct);

        string initSql = """
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            PRAGMA busy_timeout = 60000;
            PRAGMA cache_size = -64000;
            PRAGMA temp_store = MEMORY;

            CREATE TABLE BenchmarkRecords (
                Id        INTEGER PRIMARY KEY,
                WorkerId  INTEGER NOT NULL,
                Category  INTEGER NOT NULL,
                Amount    INTEGER NOT NULL,
                Payload   TEXT    NOT NULL,
                CreatedAt TEXT    NOT NULL
            );

            CREATE INDEX IX_BenchmarkRecords_Category ON BenchmarkRecords (Category);
            """;
        await using var cmd = new SqliteCommand(initSql, conn);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task<ScenarioResult> RunConcurrentWriteAsync(CancellationToken ct = default)
    {
        int workers = _config.Concurrency;
        long baseRowsPerWorker = _config.TotalRows / workers;
        long remainder = _config.TotalRows % workers;

        var latency = new LatencyRecorder();
        long retryCount = 0;
        long errorCount = 0;
        var readyCount = workers;
        var startGate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var totalSw = new Stopwatch();

        var tasks = new Task[workers];
        for (int w = 0; w < workers; w++)
        {
            int workerId = w;
            long count = baseRowsPerWorker + (workerId < remainder ? 1 : 0);
            long startId = workerId * baseRowsPerWorker + Math.Min(workerId, remainder) + 1;

            tasks[w] = Task.Run(async () =>
            {
                await using var conn = await OpenConfiguredConnectionAsync(ct);

                await using var cmd = new SqliteCommand(
                    """
                    INSERT INTO BenchmarkRecords (Id, WorkerId, Category, Amount, Payload, CreatedAt)
                    VALUES ($id, $workerId, $category, $amount, $payload, $createdAt)
                    """, conn);

                var pId = cmd.Parameters.Add("$id", SqliteType.Integer);
                var pWorker = cmd.Parameters.Add("$workerId", SqliteType.Integer);
                var pCategory = cmd.Parameters.Add("$category", SqliteType.Integer);
                var pAmount = cmd.Parameters.Add("$amount", SqliteType.Integer);
                var pPayload = cmd.Parameters.Add("$payload", SqliteType.Text);
                var pCreatedAt = cmd.Parameters.Add("$createdAt", SqliteType.Text);

                if (Interlocked.Decrement(ref readyCount) == 0)
                {
                    totalSw.Start();
                    startGate.TrySetResult();
                }
                await startGate.Task;

                string nowIso = DateTime.UtcNow.ToString("O");
                int batchSize = _config.WriteBatchSize;
                long written = 0;

                while (written < count)
                {
                    int currentBatch = (int)Math.Min(batchSize, count - written);
                    var sw = Stopwatch.StartNew();
                    int attempts = 0;

                    while (true)
                    {
                        try
                        {
                            await ExecuteNonQueryAsync(conn, "BEGIN IMMEDIATE;", ct);
                            try
                            {
                                pWorker.Value = workerId;
                                pCreatedAt.Value = nowIso;

                                for (int i = 0; i < currentBatch; i++)
                                {
                                    long id = startId + written + i;
                                    pId.Value = id;
                                    pCategory.Value = (int)(id % 100);
                                    pAmount.Value = (id * 17) % 100_000;
                                    pPayload.Value = $"payload-worker-{workerId:D2}-row-{id:D10}";
                                    await cmd.ExecuteNonQueryAsync(ct);
                                }

                                await ExecuteNonQueryAsync(conn, "COMMIT;", ct);
                            }
                            catch
                            {
                                try { await ExecuteNonQueryAsync(conn, "ROLLBACK;", ct); } catch { }
                                throw;
                            }

                            sw.Stop();
                            latency.Record(sw.Elapsed.TotalMilliseconds);
                            break;
                        }
                        catch (SqliteException ex) when (IsBusyOrLocked(ex) && attempts < 20)
                        {
                            attempts++;
                            Interlocked.Increment(ref retryCount);
                            await Task.Delay(Random.Shared.Next(5, 30) * Math.Min(attempts, 10), ct);
                        }
                        catch
                        {
                            Interlocked.Increment(ref errorCount);
                            throw;
                        }
                    }

                    written += currentBatch;
                }
            }, ct);
        }

        await Task.WhenAll(tasks);
        totalSw.Stop();

        var stats = latency.ComputeStats();
        return new ScenarioResult(
            EngineName,
            $"Write ({_config.TotalRows:N0} rows)",
            _config.TotalRows,
            "rows",
            totalSw.Elapsed,
            stats.AvgMs,
            stats.P50Ms,
            stats.P95Ms,
            stats.P99Ms,
            stats.MaxMs,
            retryCount,
            errorCount);
    }

    public async Task<ScenarioResult> RunConcurrentRangeReadAsync(CancellationToken ct = default)
    {
        int workers = _config.Concurrency;
        long baseRowsPerWorker = _config.TotalRows / workers;
        long remainder = _config.TotalRows % workers;

        var latency = new LatencyRecorder();
        long totalRowsRead = 0;
        long errorCount = 0;
        var readyCount = workers;
        var startGate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var totalSw = new Stopwatch();

        var tasks = new Task[workers];
        for (int w = 0; w < workers; w++)
        {
            int workerId = w;
            long count = baseRowsPerWorker + (workerId < remainder ? 1 : 0);
            long startId = workerId * baseRowsPerWorker + Math.Min(workerId, remainder) + 1;

            tasks[w] = Task.Run(async () =>
            {
                await using var conn = await OpenConfiguredConnectionAsync(ct);

                await using var cmd = new SqliteCommand(
                    """
                    SELECT Id, WorkerId, Category, Amount, Payload, CreatedAt
                    FROM BenchmarkRecords
                    WHERE Id >= $startId AND Id <= $endId
                    """, conn);
                var pStart = cmd.Parameters.Add("$startId", SqliteType.Integer);
                var pEnd = cmd.Parameters.Add("$endId", SqliteType.Integer);

                if (Interlocked.Decrement(ref readyCount) == 0)
                {
                    totalSw.Start();
                    startGate.TrySetResult();
                }
                await startGate.Task;

                long localRead = 0;
                long cursor = startId;
                long endInclusive = startId + count - 1;
                while (cursor <= endInclusive)
                {
                    long batchEnd = Math.Min(cursor + _config.ReadBatchSize - 1, endInclusive);
                    pStart.Value = cursor;
                    pEnd.Value = batchEnd;

                    var sw = Stopwatch.StartNew();
                    try
                    {
                        await using var reader = await cmd.ExecuteReaderAsync(ct);
                        while (await reader.ReadAsync(ct))
                        {
                            _ = reader.GetInt64(0);
                            _ = reader.GetInt32(1);
                            _ = reader.GetInt32(2);
                            _ = reader.GetInt64(3);
                            _ = reader.GetString(4);
                            _ = reader.GetString(5);
                            localRead++;
                        }
                    }
                    catch
                    {
                        Interlocked.Increment(ref errorCount);
                        throw;
                    }
                    sw.Stop();
                    latency.Record(sw.Elapsed.TotalMilliseconds);
                    cursor = batchEnd + 1;
                }

                Interlocked.Add(ref totalRowsRead, localRead);
            }, ct);
        }

        await Task.WhenAll(tasks);
        totalSw.Stop();

        var stats = latency.ComputeStats();
        return new ScenarioResult(
            EngineName,
            $"RangeRead ({totalRowsRead:N0} rows)",
            totalRowsRead,
            "rows",
            totalSw.Elapsed,
            stats.AvgMs,
            stats.P50Ms,
            stats.P95Ms,
            stats.P99Ms,
            stats.MaxMs,
            0,
            errorCount);
    }

    public async Task<ScenarioResult> RunConcurrentPointLookupAsync(CancellationToken ct = default)
    {
        int workers = _config.Concurrency;
        long baseOps = _config.PointLookupTotalOps / workers;
        long remainder = _config.PointLookupTotalOps % workers;
        int sampleStride = (int)Math.Max(1, _config.PointLookupTotalOps / 200_000);

        var latency = new LatencyRecorder();
        long totalOps = 0;
        long errorCount = 0;
        var readyCount = workers;
        var startGate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var totalSw = new Stopwatch();

        var tasks = new Task[workers];
        for (int w = 0; w < workers; w++)
        {
            int workerId = w;
            long ops = baseOps + (workerId < remainder ? 1 : 0);

            tasks[w] = Task.Run(async () =>
            {
                var rng = new Random(1000 + workerId);
                await using var conn = await OpenConfiguredConnectionAsync(ct);

                await using var cmd = new SqliteCommand(
                    "SELECT Id, Category, Amount, Payload FROM BenchmarkRecords WHERE Id = $id", conn);
                var pId = cmd.Parameters.Add("$id", SqliteType.Integer);

                if (Interlocked.Decrement(ref readyCount) == 0)
                {
                    totalSw.Start();
                    startGate.TrySetResult();
                }
                await startGate.Task;

                for (long i = 0; i < ops; i++)
                {
                    pId.Value = rng.NextInt64(1, _config.TotalRows + 1);
                    bool shouldSample = (i % sampleStride) == 0;
                    long startTicks = shouldSample ? Stopwatch.GetTimestamp() : 0;

                    try
                    {
                        await using var reader = await cmd.ExecuteReaderAsync(ct);
                        if (await reader.ReadAsync(ct))
                        {
                            _ = reader.GetInt64(0);
                            _ = reader.GetInt32(1);
                            _ = reader.GetInt64(2);
                            _ = reader.GetString(3);
                        }
                    }
                    catch
                    {
                        Interlocked.Increment(ref errorCount);
                        throw;
                    }

                    if (shouldSample)
                    {
                        latency.Record(Stopwatch.GetElapsedTime(startTicks).TotalMilliseconds);
                    }
                }

                Interlocked.Add(ref totalOps, ops);
            }, ct);
        }

        await Task.WhenAll(tasks);
        totalSw.Stop();

        var stats = latency.ComputeStats();
        return new ScenarioResult(
            EngineName,
            $"PointLookup ({totalOps:N0} ops)",
            totalOps,
            "ops",
            totalSw.Elapsed,
            stats.AvgMs,
            stats.P50Ms,
            stats.P95Ms,
            stats.P99Ms,
            stats.MaxMs,
            0,
            errorCount);
    }

    public async Task<ScenarioResult> RunConcurrentMixedAsync(CancellationToken ct = default)
    {
        int workers = _config.Concurrency;
        int writerWorkers = Math.Clamp((int)Math.Round(workers * (_config.MixedWriterRatioPercent / 100.0)), 1, workers);
        int opsPerWorker = _config.MixedOpsPerWorker;

        var latency = new LatencyRecorder();
        long totalOps = 0;
        long retryCount = 0;
        long errorCount = 0;
        var readyCount = workers;
        var startGate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var totalSw = new Stopwatch();

        var tasks = new Task[workers];
        for (int w = 0; w < workers; w++)
        {
            int workerId = w;
            bool isWriter = workerId < writerWorkers;

            tasks[w] = Task.Run(async () =>
            {
                var rng = new Random(5000 + workerId);
                await using var conn = await OpenConfiguredConnectionAsync(ct);

                await using var readCmd = new SqliteCommand(
                    "SELECT Id, Category, Amount, Payload FROM BenchmarkRecords WHERE Id = $id", conn);
                var pReadId = readCmd.Parameters.Add("$id", SqliteType.Integer);

                await using var writeCmd = new SqliteCommand(
                    "UPDATE BenchmarkRecords SET Amount = Amount + 1, CreatedAt = $now WHERE Id = $id", conn);
                var pWriteId = writeCmd.Parameters.Add("$id", SqliteType.Integer);
                var pNow = writeCmd.Parameters.Add("$now", SqliteType.Text);

                if (Interlocked.Decrement(ref readyCount) == 0)
                {
                    totalSw.Start();
                    startGate.TrySetResult();
                }
                await startGate.Task;

                for (int i = 0; i < opsPerWorker; i++)
                {
                    long targetId = rng.NextInt64(1, _config.TotalRows + 1);
                    var sw = Stopwatch.StartNew();

                    if (!isWriter)
                    {
                        pReadId.Value = targetId;
                        await using var reader = await readCmd.ExecuteReaderAsync(ct);
                        if (await reader.ReadAsync(ct))
                        {
                            _ = reader.GetInt64(0);
                        }
                    }
                    else
                    {
                        pWriteId.Value = targetId;
                        pNow.Value = DateTime.UtcNow.ToString("O");
                        int attempts = 0;
                        while (true)
                        {
                            try
                            {
                                await writeCmd.ExecuteNonQueryAsync(ct);
                                break;
                            }
                            catch (SqliteException ex) when (IsBusyOrLocked(ex) && attempts < 20)
                            {
                                attempts++;
                                Interlocked.Increment(ref retryCount);
                                await Task.Delay(Random.Shared.Next(2, 20) * Math.Min(attempts, 10), ct);
                            }
                            catch
                            {
                                Interlocked.Increment(ref errorCount);
                                throw;
                            }
                        }
                    }

                    sw.Stop();
                    latency.Record(sw.Elapsed.TotalMilliseconds);
                }

                Interlocked.Add(ref totalOps, opsPerWorker);
            }, ct);
        }

        await Task.WhenAll(tasks);
        totalSw.Stop();

        var stats = latency.ComputeStats();
        return new ScenarioResult(
            EngineName,
            $"Mixed R/W ({workers - writerWorkers}R/{writerWorkers}W)",
            totalOps,
            "ops",
            totalSw.Elapsed,
            stats.AvgMs,
            stats.P50Ms,
            stats.P95Ms,
            stats.P99Ms,
            stats.MaxMs,
            retryCount,
            errorCount);
    }

    public Task CleanupAsync(CancellationToken ct = default)
    {
        SqliteConnection.ClearAllPools();
        if (!_config.KeepData)
        {
            DeleteSqliteFiles();
        }
        return Task.CompletedTask;
    }

    private async Task<SqliteConnection> OpenConfiguredConnectionAsync(CancellationToken ct)
    {
        var conn = new SqliteConnection(_connectionString);
        await conn.OpenAsync(ct);
        await ExecuteNonQueryAsync(conn,
            "PRAGMA busy_timeout = 60000; PRAGMA synchronous = NORMAL; PRAGMA cache_size = -16000; PRAGMA temp_store = MEMORY;",
            ct);
        return conn;
    }

    private static async Task ExecuteNonQueryAsync(SqliteConnection conn, string sql, CancellationToken ct)
    {
        await using var cmd = new SqliteCommand(sql, conn);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private void DeleteSqliteFiles()
    {
        foreach (string suffix in new[] { "", "-wal", "-shm", "-journal" })
        {
            string path = _config.SqlitePath + suffix;
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
    }

    private static bool IsBusyOrLocked(SqliteException ex) =>
        ex.SqliteErrorCode is 5 or 6; // SQLITE_BUSY or SQLITE_LOCKED
}

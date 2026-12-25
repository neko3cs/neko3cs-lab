using System.Data;
using System.Diagnostics;
using System.Text;
using Microsoft.Data.SqlClient;

namespace SqlBenchmark;

public sealed class SqlServerBenchmarkRunner : IDbBenchmarkRunner
{
    private readonly BenchmarkSettings _config;
    private readonly string _connectionString;

    public SqlServerBenchmarkRunner(BenchmarkSettings config)
    {
        _config = config;
        _connectionString = config.GetSqlServerConnectionString();
    }

    public string EngineName => _config.SqlServerWriteMode == SqlServerWriteMode.BulkCopy
        ? "SQLServer(BC)"
        : "SQLServer";

    public async Task InitializeAsync(CancellationToken ct = default)
    {
        await using (var masterConn = new SqlConnection(_config.GetSqlServerMasterConnectionString()))
        {
            await masterConn.OpenAsync(ct);

            string createDbSql = $"""
                IF DB_ID(N'{_config.SqlServerDatabase}') IS NULL
                BEGIN
                    CREATE DATABASE [{_config.SqlServerDatabase}];
                END
                """;
            await using var createDbCmd = new SqlCommand(createDbSql, masterConn) { CommandTimeout = 120 };
            await createDbCmd.ExecuteNonQueryAsync(ct);

            // Enable RCSI so readers do not block writers (comparable to SQLite WAL mode)
            string rcsiSql = $"""
                ALTER DATABASE [{_config.SqlServerDatabase}] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
                """;
            await using var rcsiCmd = new SqlCommand(rcsiSql, masterConn) { CommandTimeout = 120 };
            await rcsiCmd.ExecuteNonQueryAsync(ct);
        }

        await using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync(ct);

        string initTableSql = """
            IF OBJECT_ID(N'dbo.BenchmarkRecords', N'U') IS NOT NULL
                DROP TABLE dbo.BenchmarkRecords;

            CREATE TABLE dbo.BenchmarkRecords (
                Id        BIGINT        NOT NULL PRIMARY KEY,
                WorkerId  INT           NOT NULL,
                Category  INT           NOT NULL,
                Amount    BIGINT        NOT NULL,
                Payload   NVARCHAR(100) NOT NULL,
                CreatedAt DATETIME2(3)  NOT NULL
            );

            CREATE INDEX IX_BenchmarkRecords_Category ON dbo.BenchmarkRecords (Category);
            """;
        await using var cmd = new SqlCommand(initTableSql, conn) { CommandTimeout = 120 };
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
                await using var conn = new SqlConnection(_connectionString);
                await conn.OpenAsync(ct);

                if (Interlocked.Decrement(ref readyCount) == 0)
                {
                    totalSw.Start();
                    startGate.TrySetResult();
                }
                await startGate.Task;

                if (_config.SqlServerWriteMode == SqlServerWriteMode.BulkCopy)
                {
                    await WriteWithBulkCopyAsync(conn, workerId, startId, count, latency,
                        () => Interlocked.Increment(ref retryCount),
                        () => Interlocked.Increment(ref errorCount), ct);
                }
                else
                {
                    await WriteWithBatchedInsertAsync(conn, workerId, startId, count, latency,
                        () => Interlocked.Increment(ref retryCount),
                        () => Interlocked.Increment(ref errorCount), ct);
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

    private async Task WriteWithBulkCopyAsync(
        SqlConnection conn,
        int workerId,
        long startId,
        long rowCount,
        LatencyRecorder latency,
        Action onRetry,
        Action onError,
        CancellationToken ct)
    {
        int batchSize = _config.WriteBatchSize;
        var table = CreateBatchDataTable(batchSize);
        var now = DateTime.UtcNow;

        long written = 0;
        while (written < rowCount)
        {
            int currentBatch = (int)Math.Min(batchSize, rowCount - written);
            table.Clear();
            for (int i = 0; i < currentBatch; i++)
            {
                long id = startId + written + i;
                table.Rows.Add(
                    id,
                    workerId,
                    (int)(id % 100),
                    (id * 17) % 100_000,
                    $"payload-worker-{workerId:D2}-row-{id:D10}",
                    now);
            }

            var sw = Stopwatch.StartNew();
            int attempts = 0;
            while (true)
            {
                try
                {
                    await using var tx = (SqlTransaction)await conn.BeginTransactionAsync(ct);
                    using var bulkCopy = new SqlBulkCopy(conn, SqlBulkCopyOptions.Default, tx)
                    {
                        DestinationTableName = "dbo.BenchmarkRecords",
                        BatchSize = currentBatch,
                        BulkCopyTimeout = 180
                    };
                    await bulkCopy.WriteToServerAsync(table, ct);
                    await tx.CommitAsync(ct);
                    sw.Stop();
                    latency.Record(sw.Elapsed.TotalMilliseconds);
                    break;
                }
                catch (SqlException ex) when (IsTransientOrDeadlock(ex) && attempts < 10)
                {
                    attempts++;
                    onRetry();
                    await Task.Delay(Random.Shared.Next(10, 50) * attempts, ct);
                }
                catch
                {
                    onError();
                    throw;
                }
            }

            written += currentBatch;
        }
    }

    private async Task WriteWithBatchedInsertAsync(
        SqlConnection conn,
        int workerId,
        long startId,
        long rowCount,
        LatencyRecorder latency,
        Action onRetry,
        Action onError,
        CancellationToken ct)
    {
        // SQL Server allows at most 2,100 parameters per RPC; 6 params/row -> max 200 rows per statement.
        const int maxRowsPerStatement = 200;
        int batchSize = _config.WriteBatchSize;
        var now = DateTime.UtcNow;

        long written = 0;
        while (written < rowCount)
        {
            int currentBatch = (int)Math.Min(batchSize, rowCount - written);
            var sw = Stopwatch.StartNew();
            int attempts = 0;

            while (true)
            {
                try
                {
                    await using var tx = (SqlTransaction)await conn.BeginTransactionAsync(ct);
                    int offset = 0;
                    while (offset < currentBatch)
                    {
                        int chunk = Math.Min(maxRowsPerStatement, currentBatch - offset);
                        await using var cmd = BuildMultiRowInsertCommand(conn, tx, workerId, startId + written + offset, chunk, now);
                        await cmd.ExecuteNonQueryAsync(ct);
                        offset += chunk;
                    }
                    await tx.CommitAsync(ct);
                    sw.Stop();
                    latency.Record(sw.Elapsed.TotalMilliseconds);
                    break;
                }
                catch (SqlException ex) when (IsTransientOrDeadlock(ex) && attempts < 10)
                {
                    attempts++;
                    onRetry();
                    await Task.Delay(Random.Shared.Next(10, 50) * attempts, ct);
                }
                catch
                {
                    onError();
                    throw;
                }
            }

            written += currentBatch;
        }
    }

    private static SqlCommand BuildMultiRowInsertCommand(
        SqlConnection conn,
        SqlTransaction tx,
        int workerId,
        long startId,
        int count,
        DateTime now)
    {
        var sb = new StringBuilder(count * 48 + 128);
        sb.Append("INSERT INTO dbo.BenchmarkRecords (Id, WorkerId, Category, Amount, Payload, CreatedAt) VALUES ");

        var cmd = new SqlCommand { Connection = conn, Transaction = tx, CommandTimeout = 120 };
        for (int i = 0; i < count; i++)
        {
            if (i > 0) sb.Append(',');
            long id = startId + i;
            sb.Append($"(@p{i}_0,@p{i}_1,@p{i}_2,@p{i}_3,@p{i}_4,@p{i}_5)");
            cmd.Parameters.Add($"@p{i}_0", SqlDbType.BigInt).Value = id;
            cmd.Parameters.Add($"@p{i}_1", SqlDbType.Int).Value = workerId;
            cmd.Parameters.Add($"@p{i}_2", SqlDbType.Int).Value = (int)(id % 100);
            cmd.Parameters.Add($"@p{i}_3", SqlDbType.BigInt).Value = (id * 17) % 100_000;
            cmd.Parameters.Add($"@p{i}_4", SqlDbType.NVarChar, 100).Value = $"payload-worker-{workerId:D2}-row-{id:D10}";
            cmd.Parameters.Add($"@p{i}_5", SqlDbType.DateTime2).Value = now;
        }

        cmd.CommandText = sb.ToString();
        return cmd;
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
                await using var conn = new SqlConnection(_connectionString);
                await conn.OpenAsync(ct);

                await using var cmd = new SqlCommand(
                    """
                    SELECT Id, WorkerId, Category, Amount, Payload, CreatedAt
                    FROM dbo.BenchmarkRecords
                    WHERE Id >= @startId AND Id <= @endId
                    """, conn)
                {
                    CommandTimeout = 120
                };
                var pStart = cmd.Parameters.Add("@startId", SqlDbType.BigInt);
                var pEnd = cmd.Parameters.Add("@endId", SqlDbType.BigInt);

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
                            _ = reader.GetDateTime(5);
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
                await using var conn = new SqlConnection(_connectionString);
                await conn.OpenAsync(ct);

                await using var cmd = new SqlCommand(
                    "SELECT Id, Category, Amount, Payload FROM dbo.BenchmarkRecords WHERE Id = @id", conn)
                {
                    CommandTimeout = 60
                };
                var pId = cmd.Parameters.Add("@id", SqlDbType.BigInt);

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
                        await using var reader = await cmd.ExecuteReaderAsync(CommandBehavior.SingleRow, ct);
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
                await using var conn = new SqlConnection(_connectionString);
                await conn.OpenAsync(ct);

                await using var readCmd = new SqlCommand(
                    "SELECT Id, Category, Amount, Payload FROM dbo.BenchmarkRecords WHERE Id = @id", conn)
                { CommandTimeout = 60 };
                var pReadId = readCmd.Parameters.Add("@id", SqlDbType.BigInt);

                await using var writeCmd = new SqlCommand(
                    "UPDATE dbo.BenchmarkRecords SET Amount = Amount + 1, CreatedAt = @now WHERE Id = @id", conn)
                { CommandTimeout = 60 };
                var pWriteId = writeCmd.Parameters.Add("@id", SqlDbType.BigInt);
                var pNow = writeCmd.Parameters.Add("@now", SqlDbType.DateTime2);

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
                        await using var reader = await readCmd.ExecuteReaderAsync(CommandBehavior.SingleRow, ct);
                        if (await reader.ReadAsync(ct))
                        {
                            _ = reader.GetInt64(0);
                        }
                    }
                    else
                    {
                        pWriteId.Value = targetId;
                        pNow.Value = DateTime.UtcNow;
                        int attempts = 0;
                        while (true)
                        {
                            try
                            {
                                await writeCmd.ExecuteNonQueryAsync(ct);
                                break;
                            }
                            catch (SqlException ex) when (IsTransientOrDeadlock(ex) && attempts < 10)
                            {
                                attempts++;
                                Interlocked.Increment(ref retryCount);
                                await Task.Delay(Random.Shared.Next(5, 30) * attempts, ct);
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

    public Task CleanupAsync(CancellationToken ct = default) => Task.CompletedTask;

    private static DataTable CreateBatchDataTable(int capacity)
    {
        var table = new DataTable();
        table.Columns.Add("Id", typeof(long));
        table.Columns.Add("WorkerId", typeof(int));
        table.Columns.Add("Category", typeof(int));
        table.Columns.Add("Amount", typeof(long));
        table.Columns.Add("Payload", typeof(string));
        table.Columns.Add("CreatedAt", typeof(DateTime));
        table.MinimumCapacity = capacity;
        return table;
    }

    private static bool IsTransientOrDeadlock(SqlException ex) =>
        ex.Number is 1205 or 1222 or -2;
}

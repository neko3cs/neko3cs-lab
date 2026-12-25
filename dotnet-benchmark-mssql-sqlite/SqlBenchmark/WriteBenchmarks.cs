using BenchmarkDotNet.Attributes;

namespace SqlBenchmark;

[Config(typeof(BenchmarkConfig))]
public class WriteBenchmarks
{
    private BenchmarkSettings _settings = null!;
    private SqlServerBenchmarkRunner _sqlServerBulkCopyRunner = null!;
    private SqlServerBenchmarkRunner _sqlServerBatchedInsertRunner = null!;
    private SqliteBenchmarkRunner _sqliteRunner = null!;

    [GlobalSetup]
    public void GlobalSetup()
    {
        _settings = BenchmarkSettings.FromEnvironment();
        int minThreads = Math.Max(100, _settings.Concurrency * 2);
        ThreadPool.SetMinThreads(minThreads, minThreads);

        _sqlServerBulkCopyRunner = new SqlServerBenchmarkRunner(
            _settings with { SqlServerWriteMode = SqlServerWriteMode.BulkCopy });
        _sqlServerBatchedInsertRunner = new SqlServerBenchmarkRunner(
            _settings with { SqlServerWriteMode = SqlServerWriteMode.BatchedInsert });
        _sqliteRunner = new SqliteBenchmarkRunner(_settings);
    }

    [IterationSetup(Targets = [nameof(SqlServerBulkCopyWrite), nameof(SqlServerBatchedInsertWrite)])]
    public void SetupSqlServerTable()
    {
        _sqlServerBulkCopyRunner.InitializeAsync().GetAwaiter().GetResult();
    }

    [IterationSetup(Target = nameof(SqliteWalWrite))]
    public void SetupSqliteTable()
    {
        _sqliteRunner.InitializeAsync().GetAwaiter().GetResult();
    }

    [GlobalCleanup]
    public void GlobalCleanup()
    {
        _sqliteRunner.CleanupAsync().GetAwaiter().GetResult();
    }

    [Benchmark(Description = "SQL Server (SqlBulkCopy) - 40 Concurrent Write")]
    public Task<ScenarioResult> SqlServerBulkCopyWrite() =>
        _sqlServerBulkCopyRunner.RunConcurrentWriteAsync();

    [Benchmark(Description = "SQL Server (Batched INSERT) - 40 Concurrent Write")]
    public Task<ScenarioResult> SqlServerBatchedInsertWrite() =>
        _sqlServerBatchedInsertRunner.RunConcurrentWriteAsync();

    [Benchmark(Description = "SQLite (WAL) - 40 Concurrent Write")]
    public Task<ScenarioResult> SqliteWalWrite() =>
        _sqliteRunner.RunConcurrentWriteAsync();
}

using BenchmarkDotNet.Attributes;

namespace SqlBenchmark;

[Config(typeof(BenchmarkConfig))]
public class ReadAndMixedBenchmarks
{
    private BenchmarkSettings _settings = null!;
    private SqlServerBenchmarkRunner _sqlServerRunner = null!;
    private SqliteBenchmarkRunner _sqliteRunner = null!;

    [GlobalSetup]
    public void GlobalSetup()
    {
        _settings = BenchmarkSettings.FromEnvironment();
        int minThreads = Math.Max(100, _settings.Concurrency * 2);
        ThreadPool.SetMinThreads(minThreads, minThreads);

        _sqlServerRunner = new SqlServerBenchmarkRunner(
            _settings with { SqlServerWriteMode = SqlServerWriteMode.BulkCopy });
        _sqliteRunner = new SqliteBenchmarkRunner(_settings);

        bool skipSeed = bool.TryParse(Environment.GetEnvironmentVariable("BENCH_SKIP_SEED"), out bool s) && s;
        if (!skipSeed)
        {
            // Seed both databases once before running Read / PointLookup / Mixed benchmarks
            _sqlServerRunner.InitializeAsync().GetAwaiter().GetResult();
            _sqlServerRunner.RunConcurrentWriteAsync().GetAwaiter().GetResult();

            _sqliteRunner.InitializeAsync().GetAwaiter().GetResult();
            _sqliteRunner.RunConcurrentWriteAsync().GetAwaiter().GetResult();
        }
    }

    [GlobalCleanup]
    public void GlobalCleanup()
    {
        _sqliteRunner.CleanupAsync().GetAwaiter().GetResult();
    }

    [Benchmark(Description = "SQL Server - 40 Concurrent RangeRead")]
    public Task<ScenarioResult> SqlServerRangeRead() =>
        _sqlServerRunner.RunConcurrentRangeReadAsync();

    [Benchmark(Description = "SQLite (WAL) - 40 Concurrent RangeRead")]
    public Task<ScenarioResult> SqliteWalRangeRead() =>
        _sqliteRunner.RunConcurrentRangeReadAsync();

    [Benchmark(Description = "SQL Server - 40 Concurrent PointLookup")]
    public Task<ScenarioResult> SqlServerPointLookup() =>
        _sqlServerRunner.RunConcurrentPointLookupAsync();

    [Benchmark(Description = "SQLite (WAL) - 40 Concurrent PointLookup")]
    public Task<ScenarioResult> SqliteWalPointLookup() =>
        _sqliteRunner.RunConcurrentPointLookupAsync();

    [Benchmark(Description = "SQL Server - 40 Concurrent Mixed R/W (80R/20W)")]
    public Task<ScenarioResult> SqlServerMixedReadWrite() =>
        _sqlServerRunner.RunConcurrentMixedAsync();

    [Benchmark(Description = "SQLite (WAL) - 40 Concurrent Mixed R/W (80R/20W)")]
    public Task<ScenarioResult> SqliteWalMixedReadWrite() =>
        _sqliteRunner.RunConcurrentMixedAsync();
}

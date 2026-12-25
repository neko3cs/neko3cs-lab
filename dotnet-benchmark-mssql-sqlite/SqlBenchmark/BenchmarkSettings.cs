namespace SqlBenchmark;

public enum SqlServerWriteMode
{
    BulkCopy,
    BatchedInsert
}

public sealed record BenchmarkSettings
{
    public long TotalRows { get; init; } = 6_000_000;
    public int Concurrency { get; init; } = 40;
    public int WriteBatchSize { get; init; } = 1_000;
    public int ReadBatchSize { get; init; } = 1_000;
    public long PointLookupTotalOps { get; init; } = 200_000;
    public int MixedOpsPerWorker { get; init; } = 2_000;
    public int MixedWriterRatioPercent { get; init; } = 20;
    public SqlServerWriteMode SqlServerWriteMode { get; init; } = SqlServerWriteMode.BulkCopy;
    public string SqlServerHost { get; init; } = "localhost";
    public int SqlServerPort { get; init; } = 1433;
    public string SqlServerPassword { get; init; } = "BenchmarkPass!2026";
    public string SqlServerDatabase { get; init; } = "BenchmarkDb";
    public string SqlitePath { get; init; } = Path.Combine(Directory.GetCurrentDirectory(), "benchmark.db");
    public bool KeepData { get; init; } = false;

    public string GetSqlServerMasterConnectionString() =>
        $"Server={SqlServerHost},{SqlServerPort};Database=master;User Id=sa;Password={SqlServerPassword};" +
        $"TrustServerCertificate=True;Encrypt=False;Max Pool Size={Math.Max(100, Concurrency * 2)};Connect Timeout=30;";

    public string GetSqlServerConnectionString() =>
        $"Server={SqlServerHost},{SqlServerPort};Database={SqlServerDatabase};User Id=sa;Password={SqlServerPassword};" +
        $"TrustServerCertificate=True;Encrypt=False;Min Pool Size={Concurrency};Max Pool Size={Math.Max(100, Concurrency * 2)};Connect Timeout=30;";

    public string GetSqliteConnectionString() =>
        $"Data Source={SqlitePath};Mode=ReadWriteCreate;Cache=Default;Pooling=True;Default Timeout=120;";

    public static BenchmarkSettings FromEnvironment() => new()
    {
        TotalRows = GetEnvLong("BENCH_ROWS", 6_000_000),
        Concurrency = GetEnvInt("BENCH_CONCURRENCY", 40),
        WriteBatchSize = GetEnvInt("BENCH_WRITE_BATCH", 1_000),
        ReadBatchSize = GetEnvInt("BENCH_READ_BATCH", 1_000),
        PointLookupTotalOps = GetEnvLong("BENCH_POINT_READS", 200_000),
        MixedOpsPerWorker = GetEnvInt("BENCH_MIXED_OPS", 2_000),
        MixedWriterRatioPercent = GetEnvInt("BENCH_MIXED_WRITER_RATIO", 20),
        SqlServerHost = Environment.GetEnvironmentVariable("MSSQL_HOST") ?? "localhost",
        SqlServerPort = GetEnvInt("MSSQL_PORT", 1433),
        SqlServerPassword = Environment.GetEnvironmentVariable("MSSQL_SA_PASSWORD") ?? "BenchmarkPass!2026",
        SqlServerDatabase = Environment.GetEnvironmentVariable("MSSQL_DB") ?? "BenchmarkDb",
        SqlitePath = Environment.GetEnvironmentVariable("SQLITE_PATH")
            ?? Path.Combine(Directory.GetCurrentDirectory(), "benchmark.db"),
        KeepData = GetEnvBool("BENCH_KEEP_DATA", false)
    };

    private static int GetEnvInt(string name, int defaultValue) =>
        int.TryParse(Environment.GetEnvironmentVariable(name), out int v) && v > 0 ? v : defaultValue;

    private static long GetEnvLong(string name, long defaultValue) =>
        long.TryParse(Environment.GetEnvironmentVariable(name), out long v) && v > 0 ? v : defaultValue;

    private static bool GetEnvBool(string name, bool defaultValue) =>
        bool.TryParse(Environment.GetEnvironmentVariable(name), out bool v) ? v : defaultValue;
}

namespace SqlBenchmark;

public enum BenchmarkTarget
{
    All,
    SqlServer,
    Sqlite
}

public enum SqlServerWriteMode
{
    BulkCopy,
    BatchedInsert
}

public sealed class BenchmarkConfig
{
    public BenchmarkTarget Target { get; init; } = BenchmarkTarget.All;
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
    public string SqlitePath { get; init; } = Path.Combine(AppContext.BaseDirectory, "benchmark.db");
    public bool KeepData { get; init; } = false;

    public string GetSqlServerMasterConnectionString() =>
        $"Server={SqlServerHost},{SqlServerPort};Database=master;User Id=sa;Password={SqlServerPassword};" +
        $"TrustServerCertificate=True;Encrypt=False;Max Pool Size={Math.Max(100, Concurrency * 2)};Connect Timeout=30;";

    public string GetSqlServerConnectionString() =>
        $"Server={SqlServerHost},{SqlServerPort};Database={SqlServerDatabase};User Id=sa;Password={SqlServerPassword};" +
        $"TrustServerCertificate=True;Encrypt=False;Min Pool Size={Concurrency};Max Pool Size={Math.Max(100, Concurrency * 2)};Connect Timeout=30;";

    public string GetSqliteConnectionString() =>
        $"Data Source={SqlitePath};Mode=ReadWriteCreate;Cache=Default;Pooling=True;Default Timeout=60;";

    public static BenchmarkConfig Parse(string[] args)
    {
        var target = BenchmarkTarget.All;
        long totalRows = 6_000_000;
        int concurrency = 40;
        int writeBatchSize = 1_000;
        int readBatchSize = 1_000;
        long pointLookupTotalOps = 200_000;
        int mixedOpsPerWorker = 2_000;
        int mixedWriterRatioPercent = 20;
        var sqlServerWriteMode = SqlServerWriteMode.BulkCopy;
        string sqlServerHost = Environment.GetEnvironmentVariable("MSSQL_HOST") ?? "localhost";
        int sqlServerPort = int.TryParse(Environment.GetEnvironmentVariable("MSSQL_PORT"), out var envPort) ? envPort : 1433;
        string sqlServerPassword = Environment.GetEnvironmentVariable("MSSQL_SA_PASSWORD") ?? "BenchmarkPass!2026";
        string sqlServerDatabase = "BenchmarkDb";
        string sqlitePath = Path.Combine(Directory.GetCurrentDirectory(), "benchmark.db");
        bool keepData = false;

        for (int i = 0; i < args.Length; i++)
        {
            string arg = args[i];
            string NextValue() => i + 1 < args.Length
                ? args[++i]
                : throw new ArgumentException($"Missing value for option {arg}");

            switch (arg)
            {
                case "--target":
                    target = NextValue().ToLowerInvariant() switch
                    {
                        "all" => BenchmarkTarget.All,
                        "sqlserver" or "mssql" => BenchmarkTarget.SqlServer,
                        "sqlite" => BenchmarkTarget.Sqlite,
                        var v => throw new ArgumentException($"Invalid --target value: {v}")
                    };
                    break;
                case "--rows":
                    totalRows = long.Parse(NextValue());
                    break;
                case "--concurrency":
                    concurrency = int.Parse(NextValue());
                    break;
                case "--write-batch":
                    writeBatchSize = int.Parse(NextValue());
                    break;
                case "--read-batch":
                    readBatchSize = int.Parse(NextValue());
                    break;
                case "--point-reads":
                    pointLookupTotalOps = long.Parse(NextValue());
                    break;
                case "--mixed-ops":
                    mixedOpsPerWorker = int.Parse(NextValue());
                    break;
                case "--mixed-writer-ratio":
                    mixedWriterRatioPercent = int.Parse(NextValue());
                    break;
                case "--mssql-write-mode":
                    sqlServerWriteMode = NextValue().ToLowerInvariant() switch
                    {
                        "bulkcopy" => SqlServerWriteMode.BulkCopy,
                        "batched-insert" => SqlServerWriteMode.BatchedInsert,
                        var v => throw new ArgumentException($"Invalid --mssql-write-mode value: {v}")
                    };
                    break;
                case "--mssql-host":
                    sqlServerHost = NextValue();
                    break;
                case "--mssql-port":
                    sqlServerPort = int.Parse(NextValue());
                    break;
                case "--mssql-password":
                    sqlServerPassword = NextValue();
                    break;
                case "--mssql-db":
                    sqlServerDatabase = NextValue();
                    break;
                case "--sqlite-path":
                    sqlitePath = NextValue();
                    break;
                case "--keep-data":
                    keepData = true;
                    break;
                case "--help":
                case "-h":
                    PrintUsage();
                    Environment.Exit(0);
                    break;
                default:
                    throw new ArgumentException($"Unknown option: {arg}");
            }
        }

        if (totalRows <= 0) throw new ArgumentException("--rows must be > 0");
        if (concurrency <= 0) throw new ArgumentException("--concurrency must be > 0");
        if (writeBatchSize <= 0) throw new ArgumentException("--write-batch must be > 0");
        if (readBatchSize <= 0) throw new ArgumentException("--read-batch must be > 0");
        if (mixedWriterRatioPercent < 0 || mixedWriterRatioPercent > 100)
            throw new ArgumentException("--mixed-writer-ratio must be between 0 and 100");

        return new BenchmarkConfig
        {
            Target = target,
            TotalRows = totalRows,
            Concurrency = concurrency,
            WriteBatchSize = writeBatchSize,
            ReadBatchSize = readBatchSize,
            PointLookupTotalOps = pointLookupTotalOps,
            MixedOpsPerWorker = mixedOpsPerWorker,
            MixedWriterRatioPercent = mixedWriterRatioPercent,
            SqlServerWriteMode = sqlServerWriteMode,
            SqlServerHost = sqlServerHost,
            SqlServerPort = sqlServerPort,
            SqlServerPassword = sqlServerPassword,
            SqlServerDatabase = sqlServerDatabase,
            SqlitePath = sqlitePath,
            KeepData = keepData
        };
    }

    public static void PrintUsage()
    {
        Console.WriteLine("""
            SQL Server vs SQLite Performance Benchmark

            Usage:
              dotnet run -c Release -- [options]

            Options:
              --target <all|sqlserver|sqlite>        Benchmark target (default: all)
              --rows <number>                        Total rows for write/range-read (default: 6000000)
              --concurrency <number>                 Concurrent connections/workers (default: 40)
              --write-batch <number>                 Rows per write transaction/batch (default: 1000)
              --read-batch <number>                  Rows per range-read query (default: 1000)
              --point-reads <number>                 Total random PK point lookups (default: 200000)
              --mixed-ops <number>                   Operations per worker in mixed scenario (default: 2000)
              --mixed-writer-ratio <0-100>           Writer worker percentage in mixed scenario (default: 20)
              --mssql-write-mode <bulkcopy|batched-insert>
                                                     SQL Server write method (default: bulkcopy)
              --mssql-host <host>                    SQL Server host (default: localhost)
              --mssql-port <port>                    SQL Server port (default: 1433)
              --mssql-password <password>            SQL Server SA password (default: BenchmarkPass!2026)
              --mssql-db <name>                      SQL Server database name (default: BenchmarkDb)
              --sqlite-path <path>                   SQLite DB file path (default: ./benchmark.db)
              --keep-data                            Keep SQLite DB file after completion
              -h, --help                             Show this help
            """);
    }
}

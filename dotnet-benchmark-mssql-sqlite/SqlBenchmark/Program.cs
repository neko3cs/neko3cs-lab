using SqlBenchmark;

var config = BenchmarkConfig.Parse(args);

int minThreads = Math.Max(100, config.Concurrency * 2);
ThreadPool.SetMinThreads(minThreads, minThreads);

Console.WriteLine("=== SQL Server vs SQLite Performance Benchmark ===");
Console.WriteLine($"Target           : {config.Target}");
Console.WriteLine($"Total Rows       : {config.TotalRows:N0}");
Console.WriteLine($"Concurrency      : {config.Concurrency} connections");
Console.WriteLine($"Write Batch Size : {config.WriteBatchSize:N0} rows/tx");
Console.WriteLine($"Read Batch Size  : {config.ReadBatchSize:N0} rows/query");
Console.WriteLine($"Point Lookups    : {config.PointLookupTotalOps:N0} ops");
Console.WriteLine($"Mixed Workload   : {config.MixedOpsPerWorker:N0} ops/worker ({100 - config.MixedWriterRatioPercent}%R / {config.MixedWriterRatioPercent}%W)");
Console.WriteLine($"MSSQL Write Mode : {config.SqlServerWriteMode}");
Console.WriteLine();

var runners = new List<IDbBenchmarkRunner>();
if (config.Target is BenchmarkTarget.All or BenchmarkTarget.SqlServer)
{
    runners.Add(new SqlServerBenchmarkRunner(config));
}
if (config.Target is BenchmarkTarget.All or BenchmarkTarget.Sqlite)
{
    runners.Add(new SqliteBenchmarkRunner(config));
}

var allResults = new List<ScenarioResult>();

foreach (var runner in runners)
{
    Console.WriteLine($"--- Running {runner.EngineName} ---");
    Console.WriteLine($"  Initializing {runner.EngineName}...");
    await runner.InitializeAsync();

    var writeResult = await runner.RunConcurrentWriteAsync();
    ResultPrinter.PrintScenario(writeResult);
    allResults.Add(writeResult);

    var rangeReadResult = await runner.RunConcurrentRangeReadAsync();
    ResultPrinter.PrintScenario(rangeReadResult);
    allResults.Add(rangeReadResult);

    var pointLookupResult = await runner.RunConcurrentPointLookupAsync();
    ResultPrinter.PrintScenario(pointLookupResult);
    allResults.Add(pointLookupResult);

    var mixedResult = await runner.RunConcurrentMixedAsync();
    ResultPrinter.PrintScenario(mixedResult);
    allResults.Add(mixedResult);

    await runner.CleanupAsync();
    Console.WriteLine();
}

ResultPrinter.PrintComparisonTable(allResults);

using BenchmarkDotNet.Running;
using SqlBenchmark;

var settings = BenchmarkSettings.FromEnvironment();
Console.WriteLine($"Benchmark Settings: Rows={settings.TotalRows:N0}, Concurrency={settings.Concurrency}, WriteBatch={settings.WriteBatchSize:N0}, ReadBatch={settings.ReadBatchSize:N0}, PointReads={settings.PointLookupTotalOps:N0}, MixedOps/Worker={settings.MixedOpsPerWorker:N0}");

if (args.Contains("--seed-mssql", StringComparer.OrdinalIgnoreCase))
{
    int minThreads = Math.Max(100, settings.Concurrency * 2);
    ThreadPool.SetMinThreads(minThreads, minThreads);
    var runner = new SqlServerBenchmarkRunner(settings with { SqlServerWriteMode = SqlServerWriteMode.BulkCopy });
    await runner.InitializeAsync();
    var result = await runner.RunConcurrentWriteAsync();
    ResultPrinter.PrintScenario(result);
    return;
}

string[] effectiveArgs = args.Length == 0 ? ["--filter", "*"] : args;
BenchmarkSwitcher.FromAssembly(typeof(Program).Assembly).Run(effectiveArgs);

using BenchmarkDotNet.Columns;
using BenchmarkDotNet.Configs;
using BenchmarkDotNet.Diagnosers;
using BenchmarkDotNet.Engines;
using BenchmarkDotNet.Environments;
using BenchmarkDotNet.Exporters;
using BenchmarkDotNet.Exporters.Csv;
using BenchmarkDotNet.Jobs;
using BenchmarkDotNet.Order;
using BenchmarkDotNet.Toolchains.InProcess.Emit;

namespace SqlBenchmark;

public sealed class BenchmarkConfig : ManualConfig
{
    public BenchmarkConfig()
    {
        int warmupCount = int.TryParse(Environment.GetEnvironmentVariable("BENCH_WARMUP"), out int w) && w >= 0 ? w : 1;
        int iterationCount = int.TryParse(Environment.GetEnvironmentVariable("BENCH_ITERATIONS"), out int it) && it > 0 ? it : 3;

        // RunStrategy.Monitoring is recommended for long-running macro-benchmarks (6M rows / 40 concurrent connections)
        AddJob(Job.Default
            .WithStrategy(RunStrategy.Monitoring)
            .WithRuntime(CoreRuntime.Core10_0)
            .WithToolchain(InProcessEmitToolchain.Instance)
            .WithGcServer(true)
            .WithGcConcurrent(true)
            .WithWarmupCount(warmupCount)
            .WithIterationCount(iterationCount)
            .WithInvocationCount(1)
            .WithUnrollFactor(1));

        AddDiagnoser(MemoryDiagnoser.Default);

        AddExporter(MarkdownExporter.GitHub);
        AddExporter(HtmlExporter.Default);
        AddExporter(CsvExporter.Default);

        AddColumnProvider(DefaultColumnProviders.Instance);
        AddColumn(StatisticColumn.Min);
        AddColumn(StatisticColumn.Max);
        AddColumn(StatisticColumn.Mean);
        AddColumn(StatisticColumn.Median);
        AddColumn(StatisticColumn.StdDev);
        AddColumn(RankColumn.Arabic);

        WithOrderer(new DefaultOrderer(SummaryOrderPolicy.FastestToSlowest));
    }
}
